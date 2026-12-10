#!/usr/bin/env python3
"""
Descarga un pack compacto de tiles reales de Lima Metropolitana desde OpenStreetMap
(modo claro real y modo oscuro derivado con Pillow) y genera shared/tiles/manifest.json
para uso offline/online en la APK Android y en la plataforma Web de LogiTrack.
"""
import concurrent.futures
import io
import json
import math
import os
import time
import urllib.request
from PIL import Image, ImageEnhance, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TILES_DIR = os.path.join(ROOT, "shared", "tiles")

OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
USER_AGENT = "LogiTrack/2.0 (https://github.com/fernandomezav0-dev/LogiTrack)"

# Coberturas exactas: (min_lat, max_lat, min_lng, max_lng, zooms)
ZONES = [
    # Toda Lima Metropolitana (SJL, Centro, Lince, San Isidro, Surquillo, Miraflores)
    (-12.145, -11.955, -77.085, -76.960, [11, 12, 13]),
    # San Juan de Lurigancho (detalle nitido offline)
    (-12.035, -11.965, -77.022, -76.978, [14]),
    # Lima Moderna: San Isidro, Surquillo, Miraflores, Lince (detalle nitido offline)
    (-12.130, -12.082, -77.046, -77.002, [14]),
]


def deg2num(lat_deg: float, lon_deg: float, zoom: int) -> tuple[int, int]:
    lat_rad = math.radians(lat_deg)
    n = 2.0 ** zoom
    xtile = int((lon_deg + 180.0) / 360.0 * n)
    ytile = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return xtile, ytile


def collect_tile_coords() -> list[tuple[int, int, int]]:
    coords = set()
    for min_lat, max_lat, min_lng, max_lng, zooms in ZONES:
        for z in zooms:
            x0, y1 = deg2num(min_lat, min_lng, z)
            x1, y0 = deg2num(max_lat, max_lng, z)
            for x in range(min(x0, x1), max(x0, x1) + 1):
                for y in range(min(y0, y1), max(y0, y1) + 1):
                    coords.add((z, x, y))
    return sorted(coords)


def to_dark_tile(light_bytes: bytes) -> bytes:
    """Convierte un tile claro de OSM en un tile oscuro legible sobre #09131A."""
    img = Image.open(io.BytesIO(light_bytes)).convert("RGB")
    inv = ImageOps.invert(img)
    inv = ImageEnhance.Color(inv).enhance(0.45)
    inv = ImageEnhance.Contrast(inv).enhance(1.12)
    inv = ImageEnhance.Brightness(inv).enhance(0.84)
    r, g, b = inv.split()
    r = r.point(lambda v: int(v * 0.78))
    g = g.point(lambda v: int(v * 0.94))
    b = b.point(lambda v: min(255, int(v * 1.06)))
    dark_img = Image.merge("RGB", (r, g, b)).quantize(colors=128, method=Image.Quantize.FASTOCTREE)
    out = io.BytesIO()
    dark_img.save(out, format="PNG", optimize=True)
    return out.getvalue()


def compress_light_tile(light_bytes: bytes) -> bytes:
    img = Image.open(io.BytesIO(light_bytes)).convert("RGB").quantize(colors=128, method=Image.Quantize.FASTOCTREE)
    out = io.BytesIO()
    img.save(out, format="PNG", optimize=True)
    return out.getvalue()


def download_pair(coord: tuple[int, int, int]) -> tuple[str, bool]:
    z, x, y = coord
    key = f"{z}/{x}/{y}"
    light_dst = os.path.join(TILES_DIR, "light", str(z), str(x), f"{y}.png")
    dark_dst = os.path.join(TILES_DIR, "dark", str(z), str(x), f"{y}.png")
    os.makedirs(os.path.dirname(light_dst), exist_ok=True)
    os.makedirs(os.path.dirname(dark_dst), exist_ok=True)

    url = OSM_URL.format(z=z, x=x, y=y)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()
            if len(data) < 150:
                time.sleep(0.4)
                continue
            with open(light_dst, "wb") as f:
                f.write(compress_light_tile(data))
            dark_bytes = to_dark_tile(data)
            with open(dark_dst, "wb") as f:
                f.write(dark_bytes)
            return key, True
        except Exception:
            time.sleep(0.5 * (attempt + 1))
    return key, False


def main() -> None:
    os.makedirs(TILES_DIR, exist_ok=True)
    coords = collect_tile_coords()
    print(f"Downloading {len(coords)} Lima OSM tiles (light + dark)...")

    manifest = {"light": [], "dark": []}
    failed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for key, ok in pool.map(download_pair, coords):
            if ok:
                manifest["light"].append(key)
                manifest["dark"].append(key)
            else:
                failed += 1

    manifest["light"].sort()
    manifest["dark"].sort()

    manifest_path = os.path.join(TILES_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"))

    total_bytes = sum(
        os.path.getsize(os.path.join(dp, fn))
        for dp, _, fns in os.walk(TILES_DIR)
        for fn in fns
        if fn.endswith(".png")
    )
    print(
        f"Done. light={len(manifest['light'])}, dark={len(manifest['dark'])}, "
        f"failed={failed}, size={total_bytes / 1024:.1f} KB"
    )
    if failed > len(coords) * 0.15:
        raise SystemExit(f"Too many failed tiles: {failed}")


if __name__ == "__main__":
    main()
