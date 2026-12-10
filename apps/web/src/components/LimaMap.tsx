import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import {
  DEPOT,
  DRIVER_SPECS,
  ZONE_VIEWS,
  type ZoneKey
} from '@shared/core/limaData.mjs';
import { ACTIVE, type OrderItem, type DriverItem, type VehicleItem } from '@shared/core/model.mjs';

function createBaseTileGroup(theme: 'light' | 'dark'): L.LayerGroup {
  const group = L.layerGroup();

  if (theme === 'dark') {
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        minZoom: 11,
        attribution: '&copy; Esri, OpenStreetMap'
      }
    ).addTo(group);
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        minZoom: 11,
        opacity: 0.92
      }
    ).addTo(group);
  } else {
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 18,
        minZoom: 11,
        attribution: '&copy; Esri, OpenStreetMap'
      }
    ).addTo(group);
  }

  return group;
}

export interface LimaMapProps {
  theme?: 'light' | 'dark';
  zone?: ZoneKey;
  orders: OrderItem[];
  drivers: DriverItem[];
  vehicles: VehicleItem[];
  focusedDriverId?: number | null;
  focusedOrderId?: number | null;
  cwsApplied?: boolean;
  consolidatedRoutes?: OrderItem[][];
  trafficDriverIds?: number[];
  onSelectOrder?: (orderId: number) => void;
  onSelectDriver?: (driverId: number) => void;
  heightClass?: string;
  compactControls?: boolean;
  interactive?: boolean;
}

const ROUTE_COLORS_LIGHT = ['#0071E3', '#34C759', '#5856D6', '#FF9500', '#00A3A3'];
const ROUTE_COLORS_DARK = ['#0A84FF', '#30D158', '#64D2FF', '#FF9F0A', '#BF5AF2'];

function createPinHtml(bg: string, border: string, label: string, pulse = false): string {
  return `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
    ${
      pulse
        ? `<span style="position:absolute;width:30px;height:30px;border-radius:9999px;background:${bg};opacity:0.25;"></span>`
        : ''
    }
    <span style="position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;padding:0 6px;border-radius:9999px;background:${bg};border:2px solid ${border};color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'SF Mono',ui-monospace,monospace;font-size:10px;font-weight:600;box-shadow:0 3px 10px rgba(0,0,0,0.24);">${label}</span>
  </div>`;
}

export const LimaMap: React.FC<LimaMapProps> = ({
  theme = 'light',
  zone = 'Toda Lima',
  orders,
  drivers,
  vehicles,
  focusedDriverId = null,
  focusedOrderId = null,
  cwsApplied = false,
  consolidatedRoutes = [],
  trafficDriverIds = [],
  onSelectOrder,
  onSelectDriver,
  heightClass = 'h-[420px]',
  compactControls = false,
  interactive = true
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.LayerGroup | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialView = ZONE_VIEWS[zone] || ZONE_VIEWS['Toda Lima'];
    const map = L.map(containerRef.current, {
      center: initialView.center,
      zoom: initialView.zoom,
      zoomControl: !compactControls,
      scrollWheelZoom: false,
      dragging: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive
    });

    if (compactControls && interactive) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);
    }

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    overlayGroupRef.current = group;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, [compactControls, interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextLayer = createBaseTileGroup(theme);
    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (focusedOrderId) {
      const ord = orders.find((o) => o.id === focusedOrderId);
      if (ord) {
        map.setView([ord.lat, ord.lng], 13, { animate: true, duration: 0.4 });
        return;
      }
    }

    if (focusedDriverId) {
      const driverOrders = orders.filter(
        (o) => o.driver === focusedDriverId && ACTIVE.includes(o.status)
      );
      if (driverOrders.length > 0) {
        const bounds = L.latLngBounds([
          [DEPOT.lat, DEPOT.lng],
          ...driverOrders.map((o) => [o.lat, o.lng] as [number, number])
        ]);
        map.fitBounds(bounds.pad(0.28), { maxZoom: 13, animate: true });
        return;
      }
    }

    const target = ZONE_VIEWS[zone] || ZONE_VIEWS['Toda Lima'];
    map.setView(target.center, target.zoom, { animate: true, duration: 0.45 });
  }, [zone, focusedDriverId, focusedOrderId]);

  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const palette = theme === 'dark' ? ROUTE_COLORS_DARK : ROUTE_COLORS_LIGHT;
    const trafficSet = new Set(trafficDriverIds);

    const depotIcon = L.divIcon({
      className: 'lt-pin-icon',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      html: createPinHtml('#1D1D1F', '#FFFFFF', 'SJL')
    });
    L.marker([DEPOT.lat, DEPOT.lng], { icon: depotIcon, zIndexOffset: 600 })
      .bindPopup(
        `<div style="font-size:12px;line-height:1.4;">
          <strong style="display:block;margin-bottom:2px;">${DEPOT.name}</strong>
          <span>${DEPOT.address}</span>
        </div>`
      )
      .addTo(group);

    if (cwsApplied && consolidatedRoutes.length > 0 && !focusedDriverId) {
      consolidatedRoutes.forEach((routeStops, idx) => {
        if (!routeStops.length) return;
        const points: [number, number][] = [
          [DEPOT.lat, DEPOT.lng],
          ...routeStops.map((s) => [s.lat, s.lng] as [number, number]),
          [DEPOT.lat, DEPOT.lng]
        ];
        L.polyline(points, {
          color: palette[idx % palette.length],
          weight: 4,
          opacity: 0.9
        }).addTo(group);
      });
    } else {
      DRIVER_SPECS.forEach((spec, idx) => {
        if (focusedDriverId && spec.id !== focusedDriverId) return;
        const drv = drivers.find((d) => d.id === spec.id);
        const hasTraffic = trafficSet.has(spec.id);
        const coords = drv?.alternative ? spec.altCorridor : spec.corridor;
        const routeColor =
          hasTraffic && !drv?.alternative
            ? theme === 'dark'
              ? '#FF9F0A'
              : '#FF9500'
            : palette[idx % palette.length];

        L.polyline(coords, {
          color: routeColor,
          weight: focusedDriverId === spec.id ? 4.5 : 3.2,
          opacity: focusedDriverId && spec.id !== focusedDriverId ? 0.25 : 0.88,
          dashArray: drv?.alternative ? '7 6' : undefined
        }).addTo(group);

        if (focusedDriverId === spec.id) {
          const activeStops = orders.filter(
            (o) => o.driver === spec.id && ACTIVE.includes(o.status)
          );
          if (activeStops.length > 0) {
            const chain: [number, number][] = [
              [DEPOT.lat, DEPOT.lng],
              ...activeStops.map((s) => [s.lat, s.lng] as [number, number])
            ];
            L.polyline(chain, {
              color: theme === 'dark' ? '#30D158' : '#0071E3',
              weight: 3,
              opacity: 0.92,
              dashArray: '4 6'
            }).addTo(group);
          }
        }
      });
    }

    drivers.forEach((drv, idx) => {
      if (focusedDriverId && drv.id !== focusedDriverId) return;
      const spec = DRIVER_SPECS.find((s) => s.id === drv.id);
      if (!spec) return;
      const vehicle = vehicles.find((v) => v.id === drv.vehicle);
      const pathCoords = drv.alternative ? spec.altCorridor : spec.corridor;
      const pos: [number, number] =
        Array.isArray(drv.livePos) && drv.livePos.length === 2
          ? drv.livePos
          : pathCoords[Math.min(2, pathCoords.length - 1)];
      const hasTraffic = trafficSet.has(drv.id);

      const bg =
        hasTraffic && !drv.alternative
          ? '#FF9500'
          : theme === 'dark'
            ? '#0A84FF'
            : '#0071E3';
      const initials = drv.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2);

      const icon = L.divIcon({
        className: 'lt-pin-icon',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: createPinHtml(bg, '#FFFFFF', initials, true)
      });

      const marker = L.marker(pos, { icon, zIndexOffset: 500 + idx })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45;">
            <strong style="display:block;">${drv.name}</strong>
            <span>${vehicle?.plate || 'Sin placa'} · ${drv.zone}</span><br/>
            <span>${hasTraffic && !drv.alternative ? 'Alerta tráfico activo' : drv.alternative ? 'Ruta alterna DVRP activa' : 'En ruta normal'}</span>
          </div>`
        )
        .addTo(group);

      if (onSelectDriver) {
        marker.on('click', () => onSelectDriver(drv.id));
      }
    });

    const visibleOrders = orders.filter((o) => {
      if (focusedOrderId && o.id === focusedOrderId) return true;
      if (focusedDriverId) return o.driver === focusedDriverId && ACTIVE.includes(o.status);
      return ACTIVE.includes(o.status) || o.status === 'Pendiente de asignación';
    });

    visibleOrders.forEach((ord) => {
      const isFocused = focusedOrderId === ord.id;
      const isUnverified = ord.addressVerified === false;
      const bg = isFocused
        ? '#FF3B30'
        : isUnverified
          ? '#FF9500'
          : ord.status === 'En camino' || ord.status === 'En destino'
            ? '#34C759'
            : '#6E6E73';

      const icon = L.divIcon({
        className: 'lt-pin-icon',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: createPinHtml(bg, '#FFFFFF', String(ord.id).slice(-2), isFocused)
      });

      const marker = L.marker([ord.lat, ord.lng], {
        icon,
        zIndexOffset: isFocused ? 700 : 300
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45;">
            <strong style="display:block;">#${ord.id} · ${ord.client}</strong>
            <span>${ord.address}</span><br/>
            <span>${ord.status}${ord.codAmount > 0 ? ` · S/ ${ord.codAmount.toFixed(2)}` : ''}</span>
            ${isUnverified ? '<br/><span style="color:#C95B00;font-weight:600;">Dirección SJL sin pin GPS</span>' : ''}
          </div>`
        )
        .addTo(group);

      if (onSelectOrder) {
        marker.on('click', () => onSelectOrder(ord.id));
      }
    });
  }, [
    theme,
    orders,
    drivers,
    vehicles,
    focusedDriverId,
    focusedOrderId,
    cwsApplied,
    consolidatedRoutes,
    trafficDriverIds,
    onSelectOrder,
    onSelectDriver
  ]);

  return (
    <div
      ref={containerRef}
      className={`w-full relative overflow-hidden isolate ${heightClass} ${theme === 'dark' ? 'lt-map-dark' : ''}`}
      role="region"
      aria-label="Mapa operativo de rutas en Lima Metropolitana y San Juan de Lurigancho"
    />
  );
};
