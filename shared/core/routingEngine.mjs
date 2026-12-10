import { DEPOT } from './limaData.mjs';

const EARTH_RADIUS_KM = 6371;
const LIMA_ROAD_SINUOSITY = 1.28;
const AVG_SPEED_KMH = 21.5;
const CO2_KG_PER_KM = 0.192;

export function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function roadCostKm(a, b, trafficFactor = 1.0) {
  return haversineKm(a, b) * LIMA_ROAD_SINUOSITY * trafficFactor;
}

export function routeDistanceKm(stops, depot = DEPOT, trafficFactor = 1.0) {
  if (!stops.length) return 0;
  let total = roadCostKm(depot, stops[0], trafficFactor);
  for (let i = 0; i < stops.length - 1; i++) {
    total += roadCostKm(stops[i], stops[i + 1], trafficFactor);
  }
  total += roadCostKm(stops[stops.length - 1], depot, trafficFactor);
  return total;
}

/**
 * Heuristica de Ahorros de Clarke y Wright (1964) adaptada con distancias viales de Lima.
 * S_ij = c_0i + c_0j - c_ij respetando la capacidad maxima de carga por unidad.
 */
export function solveClarkeWright(stops, capacity = 20, depot = DEPOT, trafficFactor = 1.0) {
  if (stops.length <= 1) {
    const km = routeDistanceKm(stops, depot, trafficFactor);
    return {
      routes: stops.length ? [stops] : [],
      orderedStops: [...stops],
      naiveKm: Number(km.toFixed(2)),
      optimizedKm: Number(km.toFixed(2)),
      savedKm: 0,
      savedPct: 0,
      savedMinutes: 0,
      co2SavedKg: 0,
      topSavings: []
    };
  }

  const naiveKm = routeDistanceKm(stops, depot, trafficFactor);
  const c0 = new Map();
  for (const s of stops) {
    c0.set(s.id, roadCostKm(depot, s, trafficFactor));
  }

  const savings = [];
  for (let i = 0; i < stops.length; i++) {
    for (let j = i + 1; j < stops.length; j++) {
      const a = stops[i];
      const b = stops[j];
      const cij = roadCostKm(a, b, trafficFactor);
      const sVal = c0.get(a.id) + c0.get(b.id) - cij;
      savings.push({ i: a.id, j: b.id, savingKm: sVal });
    }
  }
  savings.sort((a, b) => b.savingKm - a.savingKm);

  const byId = new Map(stops.map((s) => [s.id, s]));
  const routes = new Map();
  const nodeRoute = new Map();

  for (const s of stops) {
    const rId = `r-${s.id}`;
    routes.set(rId, { id: rId, nodes: [s], load: Number(s.packages || 1) });
    nodeRoute.set(s.id, rId);
  }

  for (const pair of savings) {
    if (pair.savingKm <= 0) break;
    const rAId = nodeRoute.get(pair.i);
    const rBId = nodeRoute.get(pair.j);
    if (!rAId || !rBId || rAId === rBId) continue;

    const rA = routes.get(rAId);
    const rB = routes.get(rBId);
    if (rA.load + rB.load > capacity) continue;

    const aFirst = rA.nodes[0].id === pair.i;
    const aLast = rA.nodes[rA.nodes.length - 1].id === pair.i;
    const bFirst = rB.nodes[0].id === pair.j;
    const bLast = rB.nodes[rB.nodes.length - 1].id === pair.j;

    let merged = null;
    if (aLast && bFirst) {
      merged = [...rA.nodes, ...rB.nodes];
    } else if (bLast && aFirst) {
      merged = [...rB.nodes, ...rA.nodes];
    } else if (aFirst && bFirst) {
      merged = [...rA.nodes.slice().reverse(), ...rB.nodes];
    } else if (aLast && bLast) {
      merged = [...rA.nodes, ...rB.nodes.slice().reverse()];
    }

    if (!merged) continue;
    rA.nodes = merged;
    rA.load += rB.load;
    for (const node of rB.nodes) {
      nodeRoute.set(node.id, rAId);
    }
    routes.delete(rBId);
  }

  const finalRoutes = [...routes.values()].map((r) => r.nodes);
  const orderedStops = finalRoutes.flat();
  const optimizedKm = finalRoutes.reduce(
    (sum, r) => sum + routeDistanceKm(r, depot, trafficFactor),
    0
  );
  const savedKm = Math.max(0, naiveKm - optimizedKm);
  const savedPct = naiveKm > 0 ? Math.round((savedKm / naiveKm) * 1000) / 10 : 0;
  const savedMinutes = Math.round((savedKm / AVG_SPEED_KMH) * 60);
  const co2SavedKg = Number((savedKm * CO2_KG_PER_KM).toFixed(2));

  return {
    routes: finalRoutes,
    orderedStops,
    naiveKm: Number(naiveKm.toFixed(2)),
    optimizedKm: Number(optimizedKm.toFixed(2)),
    savedKm: Number(savedKm.toFixed(2)),
    savedPct,
    savedMinutes,
    co2SavedKg,
    topSavings: savings.slice(0, 5).map((x) => ({
      ...x,
      savingKm: Number(x.savingKm.toFixed(2)),
      fromClient: byId.get(x.i)?.client || `#${x.i}`,
      toClient: byId.get(x.j)?.client || `#${x.j}`
    }))
  };
}

/**
 * Calcula metricas CWS globales para toda la flota activa:
 * compara la asignacion empirica inicial (hojas de calculo) frente a rutas
 * consolidadas por Clarke y Wright en todo Lima, considerando capacidad y trafico.
 */
export function computeFleetOptimization(state) {
  const activeStatuses = new Set(['Asignado', 'En camino', 'En destino']);
  const openTrafficDrivers = new Set(
    (state.incidents || [])
      .filter((inc) => inc.status !== 'Resuelta' && ['Tráfico intenso', 'Accidente o bloqueo vial'].includes(inc.type))
      .map((inc) => inc.driver)
  );

  const activeDrivers = (state.drivers || []).filter((d) => d.active && d.vehicle);
  const maxCap = Math.max(
    12,
    ...activeDrivers.map((d) => (state.vehicles || []).find((v) => v.id === d.vehicle)?.capacity || 20)
  );

  let empiricalKm = 0;
  const allActiveStops = [];
  const perDriver = [];

  for (const d of activeDrivers) {
    const v = (state.vehicles || []).find((x) => x.id === d.vehicle);
    const cap = v?.capacity || 20;
    const stops = (state.orders || []).filter(
      (o) => o.driver === d.id && activeStatuses.has(o.status) && typeof o.lat === 'number' && typeof o.lng === 'number'
    );
    const hasTraffic = openTrafficDrivers.has(d.id);
    const factor = hasTraffic && !d.alternative ? 1.34 : 1.0;
    const dKm = routeDistanceKm(stops, DEPOT, factor);
    empiricalKm += dKm;
    allActiveStops.push(...stops);
    const intra = solveClarkeWright(stops, cap, DEPOT, factor);
    perDriver.push({
      driverId: d.id,
      name: d.name,
      hasTraffic,
      ...intra
    });
  }

  // Optimizacion global CWS consolidando los pedidos activos en rutas compactas por zona
  const fleetCws = solveClarkeWright(allActiveStops, Math.min(maxCap, 8), DEPOT, 1.0);
  const optimizedKm = fleetCws.optimizedKm;
  const naiveKm = Math.max(empiricalKm, fleetCws.naiveKm);
  const savedKm = Math.max(0, naiveKm - optimizedKm);
  const savedPct = naiveKm > 0 ? Math.round((savedKm / naiveKm) * 1000) / 10 : 0;
  const savedMinutes = Math.round((savedKm / AVG_SPEED_KMH) * 60);
  const co2SavedKg = Number((savedKm * CO2_KG_PER_KM).toFixed(2));

  return {
    naiveKm: Number(naiveKm.toFixed(2)),
    optimizedKm: Number(optimizedKm.toFixed(2)),
    savedKm: Number(savedKm.toFixed(2)),
    savedPct,
    savedMinutes,
    co2SavedKg,
    consolidatedRoutes: fleetCws.routes,
    topSavings: fleetCws.topSavings,
    perDriver
  };
}
