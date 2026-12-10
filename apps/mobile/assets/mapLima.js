import { DEPOT, DRIVER_SPECS, ZONE_VIEWS } from './core/limaData.mjs';
import { ACTIVE, driverHasDelayOrTraffic } from './core/model.mjs';
import { computeFleetOptimization, solveClarkeWright } from './core/routingEngine.mjs';

const SUBDOMAINS = ['a', 'b', 'c', 'd'];

let manifestSets = null;
const manifestPromise = fetch('./tiles/manifest.json')
  .then((res) => (res.ok ? res.json() : { light: [], dark: [] }))
  .then((data) => {
    manifestSets = {
      light: new Set(data.light || []),
      dark: new Set(data.dark || [])
    };
    return manifestSets;
  })
  .catch(() => {
    manifestSets = { light: new Set(), dark: new Set() };
    return manifestSets;
  });

function offlineFallbackTile(theme) {
  const bg = theme === 'dark' ? '#000000' : '#F2F2F7';
  const line = theme === 'dark' ? '#1C1C1E' : '#E5E5EA';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${bg}"/><path d="M0 128H256M128 0V256" stroke="${line}" stroke-width="1"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function createHybridLimaTileLayer(theme = 'light') {
  const HybridLimaTileLayer = L.GridLayer.extend({
    createTile(coords, done) {
      const img = document.createElement('img');
      img.alt = '';
      img.setAttribute('role', 'presentation');
      img.className = 'leaflet-tile';
      img.style.width = '256px';
      img.style.height = '256px';

      let finished = false;
      const finish = () => {
        if (!finished) {
          finished = true;
          done(null, img);
        }
      };

      const loadTile = (sets) => {
        const key = `${coords.z}/${coords.x}/${coords.y}`;
        const localSet = sets[theme] || sets.light;
        if (localSet && localSet.has(key)) {
          img.onload = finish;
          img.onerror = () => {
            img.onerror = null;
            img.src = offlineFallbackTile(theme);
            finish();
          };
          img.src = `./tiles/${theme}/${key}.png`;
          return;
        }

        const remoteUrl = `https://tile.openstreetmap.org/${coords.z}/${coords.x}/${coords.y}.png`;
        if (theme === 'dark') {
          img.classList.add('remote-dark-tile');
        }

        img.onload = finish;
        img.onerror = () => {
          img.onerror = null;
          img.classList.remove('remote-dark-tile');
          img.src = offlineFallbackTile(theme);
          finish();
        };
        img.src = remoteUrl;
      };

      if (manifestSets) {
        loadTile(manifestSets);
      } else {
        manifestPromise.then(loadTile);
      }
      return img;
    }
  });

  return new HybridLimaTileLayer({
    tileSize: 256,
    minZoom: 11,
    maxZoom: 17,
    updateWhenIdle: true,
    keepBuffer: 2
  });
}

export function interpolateCorridor(points, t) {
  if (!points || !points.length) return [DEPOT.lat, DEPOT.lng];
  if (points.length === 1) return points[0];

  const clamped = Math.max(0, Math.min(1, t));
  const segLengths = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dLat = points[i + 1][0] - points[i][0];
    const dLng = points[i + 1][1] - points[i][1];
    const len = Math.hypot(dLat, dLng);
    segLengths.push(len);
    total += len;
  }
  if (total === 0) return points[0];

  let target = clamped * total;
  for (let i = 0; i < segLengths.length; i++) {
    if (target <= segLengths[i] || i === segLengths.length - 1) {
      const frac = segLengths[i] ? target / segLengths[i] : 0;
      return [
        points[i][0] + (points[i + 1][0] - points[i][0]) * frac,
        points[i][1] + (points[i + 1][1] - points[i][1]) * frac
      ];
    }
    target -= segLengths[i];
  }
  return points[points.length - 1];
}

function getDriverCorridor(driverObj) {
  const spec = DRIVER_SPECS.find((s) => s.id === Number(driverObj?.id));
  if (!spec) return [[DEPOT.lat, DEPOT.lng]];
  return driverObj.alternative && spec.altCorridor ? spec.altCorridor : spec.corridor;
}

function getDriverProgress(driverId, globalProgress) {
  const raw = (globalProgress + ((driverId - 1) * 0.19)) % 1;
  // Ping-pong suave entre 0.12 y 0.92 para no saltar abruptamente
  return raw <= 0.5 ? 0.12 + (raw / 0.5) * 0.8 : 0.92 - ((raw - 0.5) / 0.5) * 0.8;
}

function makeDepotIcon(dark) {
  const bg = dark ? '#1C1C1E' : '#1C1C1E';
  const stroke = dark ? '#0A84FF' : '#FFFFFF';
  return L.divIcon({
    className: 'lm-marker-wrap',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div class="lm-depot" title="${DEPOT.name}" style="background:${bg};border-color:${stroke}">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 10l9-6 9 6v10H3z M8 20v-6h8v6"/>
      </svg>
    </div>`
  });
}

function makeDriverIcon(driverObj, isSelected, hasAlert, dark) {
  const firstName = String(driverObj.name || '').split(' ')[0];
  const color = hasAlert
    ? (dark ? '#FF9F0A' : '#FF9500')
    : (dark ? '#0A84FF' : '#007AFF');
  const ink = '#FFFFFF';
  const ring = isSelected ? ' selected' : '';
  const alertCls = hasAlert ? ' alert' : '';

  return L.divIcon({
    className: 'lm-marker-wrap',
    iconSize: [44, 48],
    iconAnchor: [22, 22],
    html: `<div class="lm-driver${ring}${alertCls}">
      <span class="lm-driver-dot" style="background:${color};color:${ink}">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 6h11v11H3z M14 10h4l3 3v4h-7 M7 18a1.5 1.5 0 1 0 0 .1 M18 18a1.5 1.5 0 1 0 0 .1"/>
        </svg>
      </span>
      <span class="lm-driver-label">${firstName}</span>
    </div>`
  });
}

function makeStopIcon(index, order, dark) {
  const unverified = order.addressVerified === false;
  const bg = unverified
    ? (dark ? '#FF9F0A' : '#FF9500')
    : (dark ? '#1C1C1E' : '#FFFFFF');
  const text = unverified
    ? '#FFFFFF'
    : (dark ? '#0A84FF' : '#007AFF');
  const border = unverified
    ? '#FFFFFF'
    : (dark ? '#0A84FF' : '#007AFF');

  return L.divIcon({
    className: 'lm-marker-wrap',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div class="lm-stop${unverified ? ' unverified' : ''}" style="background:${bg};color:${text};border-color:${border}">
      ${index}
    </div>`
  });
}

function makeClientHomeIcon(unverified) {
  const bg = unverified ? '#FF9500' : '#FF3B30';
  return L.divIcon({
    className: 'lm-marker-wrap',
    iconSize: [38, 38],
    iconAnchor: [19, 34],
    html: `<div class="lm-home-pin" style="background:${bg}">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 10l9-7 9 7v11h-6v-7H9v7H3z"/>
      </svg>
    </div>`
  });
}

let activeInstance = null;

export function destroyLimaMap() {
  if (activeInstance?.map) {
    activeInstance.map.remove();
  }
  activeInstance = null;
}

export function mountLimaMap(containerEl, options) {
  if (!containerEl || typeof L === 'undefined') return null;

  destroyLimaMap();

  const {
    state,
    mode = 'boss', // 'boss' | 'driver' | 'client'
    theme = 'light', // 'light' | 'dark'
    selectedDriverId = 1,
    clientOrderId = null,
    zone = 'Toda Lima',
    previewCws = false,
    progress = 0,
    onSelectDriver = null,
    onSelectOrder = null
  } = options;

  const dark = theme === 'dark';
  const initialView = ZONE_VIEWS[zone] || ZONE_VIEWS['Toda Lima'];

  const map = L.map(containerEl, {
    center: initialView.center,
    zoom: initialView.zoom,
    minZoom: 11,
    maxZoom: 17,
    zoomControl: false,
    attributionControl: false
  });

  createHybridLimaTileLayer(theme).addTo(map);

  const driverMarkers = new Map();
  const overlayGroup = L.layerGroup().addTo(map);

  // Almacen Central MYPE SJL
  if (mode !== 'client') {
    L.marker([DEPOT.lat, DEPOT.lng], {
      icon: makeDepotIcon(dark),
      zIndexOffset: 200
    })
      .bindTooltip(`${DEPOT.name}`, { direction: 'top', offset: [0, -14] })
      .addTo(overlayGroup);
  }

  if (mode === 'client') {
    const targetOrder =
      state.orders.find((o) => o.id === Number(clientOrderId)) ||
      state.orders.find((o) => o.status === 'En camino') ||
      state.orders[0];
    const assignedDriver =
      state.drivers.find((d) => d.id === targetOrder?.driver) || state.drivers[0];

    if (targetOrder && assignedDriver) {
      const corridor = getDriverCorridor(assignedDriver);
      const clientPos = [targetOrder.lat, targetOrder.lng];
      const approachPath = [...corridor.slice(0, 3), clientPos];
      const liveFrac = targetOrder.status === 'En destino' ? 0.94 : 0.48 + (progress % 0.42);
      const driverPos = interpolateCorridor(approachPath, liveFrac);

      L.polyline(approachPath, {
        color: '#34C759',
        weight: 4,
        opacity: 0.88,
        dashArray: '8 7'
      }).addTo(overlayGroup);

      L.polyline([driverPos, clientPos], {
        color: '#007AFF',
        weight: 4.5,
        opacity: 0.95
      }).addTo(overlayGroup);

      L.marker(clientPos, {
        icon: makeClientHomeIcon(targetOrder.addressVerified === false),
        zIndexOffset: 300
      }).addTo(overlayGroup);

      const dMarker = L.marker(driverPos, {
        icon: makeDriverIcon(assignedDriver, true, driverHasDelayOrTraffic(state, assignedDriver.id), false),
        zIndexOffset: 500
      }).addTo(overlayGroup);

      driverMarkers.set(assignedDriver.id, {
        marker: dMarker,
        path: approachPath,
        isClient: true,
        atDest: targetOrder.status === 'En destino'
      });

      const bounds = L.latLngBounds([driverPos, clientPos]);
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 14 });
    }
  } else {
    const visibleDrivers =
      mode === 'driver'
        ? state.drivers.filter((d) => d.id === Number(selectedDriverId))
        : state.drivers.filter((d) => d.active && d.vehicle);

    const showCwsRoutes = mode === 'boss' && (state.cwsApplied || previewCws);

    // Polilineas de ruta empirica vs optimizada CWS
    if (showCwsRoutes) {
      const fleetOpt = computeFleetOptimization(state);
      // Dibujar rutas empiricas en linea discontinua sutil
      for (const d of visibleDrivers) {
        const stops = state.orders.filter(
          (o) => o.driver === d.id && ACTIVE.includes(o.status) && typeof o.lat === 'number'
        );
        if (stops.length) {
          const empCoords = [[DEPOT.lat, DEPOT.lng], ...stops.map((s) => [s.lat, s.lng])];
          L.polyline(empCoords, {
            color: '#FF9500',
            weight: 2.5,
            opacity: 0.55,
            dashArray: '6 7'
          }).addTo(overlayGroup);
        }
      }
      // Dibujar rutas consolidadas CWS en verde Apple
      for (const routeStops of fleetOpt.consolidatedRoutes || []) {
        if (!routeStops.length) continue;
        const cwsCoords = [[DEPOT.lat, DEPOT.lng], ...routeStops.map((s) => [s.lat, s.lng])];
        L.polyline(cwsCoords, {
          color: '#34C759',
          weight: 4,
          opacity: 0.92
        }).addTo(overlayGroup);
      }
    }

    // Corredor y paradas del conductor seleccionado
    const focusDriver = visibleDrivers.find((d) => d.id === Number(selectedDriverId)) || visibleDrivers[0];
    if (focusDriver) {
      const spec = DRIVER_SPECS.find((s) => s.id === focusDriver.id);
      const hasAlert = driverHasDelayOrTraffic(state, focusDriver.id);
      const stops = state.orders.filter(
        (o) => o.driver === focusDriver.id && ACTIVE.includes(o.status) && typeof o.lat === 'number'
      );

      if (spec) {
        if (focusDriver.alternative && spec.altCorridor) {
          // Ruta original con trafico en naranja discontinuo
          L.polyline(spec.corridor, {
            color: dark ? '#FF9F0A' : '#FF9500',
            weight: 3,
            opacity: 0.55,
            dashArray: '6 6'
          }).addTo(overlayGroup);
          // Ruta alternativa DVRP activa en verde brillante
          L.polyline(spec.altCorridor, {
            color: dark ? '#30D158' : '#34C759',
            weight: 4.5,
            opacity: 0.95
          }).addTo(overlayGroup);
        } else if (!showCwsRoutes) {
          L.polyline(spec.corridor, {
            color: hasAlert ? (dark ? '#FF9F0A' : '#FF9500') : (dark ? '#0A84FF' : '#007AFF'),
            weight: 4,
            opacity: 0.9
          }).addTo(overlayGroup);
        }
      }

      // Orden de paradas (CWS si aplicado o en driver mode)
      const orderedStops =
        stops.length > 1
          ? solveClarkeWright(stops, 20, DEPOT, 1.0).orderedStops
          : stops;

      orderedStops.forEach((o, idx) => {
        const stopMarker = L.marker([o.lat, o.lng], {
          icon: makeStopIcon(idx + 1, o, dark),
          zIndexOffset: 260
        }).addTo(overlayGroup);
        if (onSelectOrder) {
          stopMarker.on('click', () => onSelectOrder(o.id));
        }
      });

      if (mode === 'driver') {
        const pts = [
          ...(spec ? (focusDriver.alternative ? spec.altCorridor : spec.corridor) : [[DEPOT.lat, DEPOT.lng]]),
          ...orderedStops.map((o) => [o.lat, o.lng])
        ];
        if (pts.length > 1) {
          map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 14 });
        }
      }
    }

    // Marcadores de conductores activos
    for (const d of visibleDrivers) {
      const path = getDriverCorridor(d);
      const frac = getDriverProgress(d.id, progress);
      const pos = interpolateCorridor(path, frac);
      const hasAlert = driverHasDelayOrTraffic(state, d.id);
      const isSelected = d.id === Number(selectedDriverId);

      const m = L.marker(pos, {
        icon: makeDriverIcon(d, isSelected, hasAlert, dark),
        zIndexOffset: isSelected ? 520 : 400
      }).addTo(overlayGroup);

      if (onSelectDriver && mode === 'boss') {
        m.on('click', () => onSelectDriver(d.id));
      }

      driverMarkers.set(d.id, { marker: m, path, isClient: false });
    }
  }

  activeInstance = { map, driverMarkers, mode, theme };

  // Asegurar tamano correcto tras render en flex/grid
  setTimeout(() => {
    if (activeInstance?.map === map) {
      map.invalidateSize({ animate: false });
    }
  }, 60);

  return activeInstance;
}

export function updateLimaProgress(progress) {
  if (!activeInstance) return;
  for (const [driverId, item] of activeInstance.driverMarkers.entries()) {
    const frac = item.isClient
      ? (item.atDest ? 0.94 : 0.48 + (progress % 0.42))
      : getDriverProgress(driverId, progress);
    const pos = interpolateCorridor(item.path, frac);
    item.marker.setLatLng(pos);
  }
}

export function setLimaZone(zone) {
  if (!activeInstance?.map) return;
  const target = ZONE_VIEWS[zone] || ZONE_VIEWS['Toda Lima'];
  activeInstance.map.setView(target.center, target.zoom, { animate: true });
}

export function zoomLimaMap(delta) {
  if (!activeInstance?.map) return;
  if (delta > 0) activeInstance.map.zoomIn();
  else activeInstance.map.zoomOut();
}
