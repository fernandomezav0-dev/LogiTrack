import { DEPOT, DRIVER_SPECS, LIMA_LOCATIONS } from './limaData.mjs';
import { computeFleetOptimization, solveClarkeWright } from './routingEngine.mjs';

export const ACTIVE = ['Asignado', 'En camino', 'En destino'];
export const terminal = (p) => ['Entregado', 'Cancelado', 'Entrega fallida'].includes(p.status);
export const clock = (s) => `${String(Math.floor(s.minute / 60)).padStart(2, '0')}:${String(s.minute % 60).padStart(2, '0')}`;

export function seed() {
  const clients = [
    'María Torres', 'Bodega El Sol', 'Lucía Pérez', 'Mercado Central', 'Pedro Vargas',
    'Tienda Aurora', 'Carla López', 'Comercial Norte', 'José Ramos', 'Farmacia Vida',
    'Ana Rojas', 'Librería Azul', 'Café Olivo', 'Luis Díaz', 'Tienda Lima',
    'Rosa Peña', 'Bodega Unión', 'Óscar Vega', 'Casa Verde', 'Elena Soto',
    'Felipe Cruz', 'Tienda Centro', 'Diego Paz', 'Taller Sur', 'Pilar León',
    'Bodega Los Pinos', 'Nora Luna'
  ];

  // Mezcla realista de SJL (mayoria de la operacion MYPE) y Lima Moderna
  // Primeros 10 pedidos activos (#1048-#1057) muestran desbalance empirico corregible por CWS (~22-25% ahorro)
  const locOrder = [0, 1, 2, 8, 4, 13, 7, 12, 6, 9, 11, 5, 3, 5, 6, 7, 8, 9, 11, 0, 1, 2, 3, 12, 5, 8, 10];
  const paymentCycle = ['Efectivo COD', 'Yape / Plin COD', 'Pagado online'];
  const codAmounts = [84.5, 135.0, 0, 62.0, 95.0, 148.0, 0, 74.0, 110.0, 52.5];

  const orders = clients.map((client, i) => {
    const loc = LIMA_LOCATIONS[locOrder[i % locOrder.length]];
    const status =
      i < 5
        ? 'En camino'
        : i < 10
          ? 'Asignado'
          : i < 24
            ? 'Entregado'
            : i === 24
              ? 'Entrega fallida'
              : i === 25
                ? 'Cancelado'
                : 'Pendiente de asignación';
    const paymentMethod = paymentCycle[i % paymentCycle.length];
    const codAmount = paymentMethod === 'Pagado online' ? 0 : codAmounts[i % codAmounts.length] || 65.0;
    const jitterLat = ((i % 3) - 1) * 0.0022;
    const jitterLng = (((i + 1) % 3) - 1) * 0.0022;
    const id = 1048 + i;

    return {
      id,
      trackingCode: `LT-${id}`,
      client,
      address: loc.address,
      zone: loc.zone,
      lat: Number((loc.lat + jitterLat).toFixed(5)),
      lng: Number((loc.lng + jitterLng).toFixed(5)),
      addressVerified: loc.verified,
      informalHint: loc.informalHint || '',
      phone: `987 654 ${String(100 + i).padStart(3, '0')}`,
      reference: loc.verified ? 'Recepción principal' : 'Confirmar referencia con pin de WhatsApp',
      packages: 1 + (i % 4),
      start: '09:00',
      end: i === 0 ? '09:45' : '12:30',
      priority: i === 0 ? 'Alta' : 'Normal',
      paymentMethod,
      codAmount,
      codCollected: status === 'Entregado' && codAmount > 0,
      notes: loc.verified ? 'Pedido programado en zona de cobertura' : 'Dirección sin numeración oficial en SJL',
      driver: i === 26 ? null : (i % 5) + 1,
      vehicle: i === 26 ? null : (i % 5) + 1,
      status,
      delivered: i >= 10 && i < 24 ? '09:30' : null,
      recipient: i >= 10 && i < 24 ? 'Recepción' : null,
      attempts: i === 24 ? [{ time: '09:40', reason: 'Cliente ausente' }] : [],
      point: i % 5
    };
  });

  return {
    version: 2,
    dateLabel: '12 dic. 2026',
    minute: 600,
    cwsApplied: false,
    events: [
      {
        id: 'e0',
        time: '09:00',
        actor: 'Sistema',
        text: 'Jornada operativa iniciada desde Almacén Central SJL',
        kind: 'Sistema',
        driver: null,
        vehicle: null,
        order: null
      }
    ],
    drivers: DRIVER_SPECS.map((d, i) => ({
      id: d.id,
      name: d.name,
      phone: d.phone,
      vehicle: i + 1,
      zone: d.zone,
      rating: d.rating,
      shift: 'En curso',
      active: true,
      alternative: false
    })),
    vehicles: DRIVER_SPECS.map((d, i) => ({
      id: i + 1,
      plate: d.plate,
      type: d.vehicleType,
      capacity: 20,
      operational: true,
      archived: false,
      signal: true,
      stopped: false
    })),
    orders,
    incidents: [
      {
        id: 1,
        type: 'Tráfico intenso',
        description: 'Congestión en Av. Angamos con Av. Tomás Marsano, Surquillo. Avance lento.',
        driver: 3,
        vehicle: 3,
        order: 1050,
        status: 'Abierta',
        time: '09:52',
        notes: []
      },
      {
        id: 2,
        type: 'Cliente ausente',
        description: 'Sin respuesta en primera visita. Se requiere reprogramar franja horaria.',
        driver: 5,
        vehicle: 5,
        order: 1072,
        status: 'En revisión',
        time: '09:40',
        notes: [{ time: '09:45', actor: 'Jefe', text: 'Contactar por WhatsApp para confirmar nuevo horario.' }]
      }
    ]
  };
}

export const delayed = (s, p) => {
  if (terminal(p)) return false;
  const [h, m] = p.end.split(':').map(Number);
  return s.minute > h * 60 + m;
};

export const driverHasDelayOrTraffic = (s, driverId) => {
  const openTraffic = (s.incidents || []).some(
    (i) => i.driver === Number(driverId) && i.status !== 'Resuelta' && ['Tráfico intenso', 'Accidente o bloqueo vial'].includes(i.type)
  );
  const lateOrder = (s.orders || []).some((p) => p.driver === Number(driverId) && delayed(s, p));
  return openTraffic || lateOrder;
};

export function event(s, text, refs = {}) {
  s.events.unshift({
    id: `e${Date.now()}-${s.events.length}`,
    time: clock(s),
    actor: refs.actor || 'Jefe',
    text,
    kind: refs.kind || 'Pedido',
    driver: refs.driver ?? null,
    vehicle: refs.vehicle ?? null,
    order: refs.order ?? null
  });
}

export function assign(s, orderId, driverId) {
  const p = s.orders.find((x) => x.id === Number(orderId));
  const d = s.drivers.find((x) => x.id === Number(driverId));
  if (!p || !d || !d.active) throw Error('Selecciona un conductor activo.');
  if (!['Pendiente de asignación', 'Asignado'].includes(p.status)) {
    throw Error('Solo se pueden asignar pedidos que aún no iniciaron.');
  }
  const v = s.vehicles.find((x) => x.id === d.vehicle);
  if (!v || !v.operational || v.archived) throw Error('El conductor necesita un vehículo operativo.');
  const load = s.orders
    .filter((x) => x.driver === d.id && ACTIVE.includes(x.status) && x.id !== p.id)
    .reduce((a, x) => a + x.packages, 0);
  if (load + p.packages > v.capacity) throw Error('La carga supera la capacidad del vehículo.');
  p.driver = d.id;
  p.vehicle = v.id;
  p.status = 'Asignado';
  event(s, `Pedido #${p.id} asignado a ${d.name}`, { order: p.id, driver: d.id, vehicle: v.id });
}

export function transition(s, id, next, extra = {}) {
  const p = s.orders.find((x) => x.id === Number(id));
  if (!p) throw Error('Pedido no encontrado.');
  const d = s.drivers.find((x) => x.id === p.driver);
  const v = s.vehicles.find((x) => x.id === p.vehicle);
  const edges = {
    'Asignado': ['En camino', 'Cancelado'],
    'Pendiente de asignación': ['Cancelado'],
    'En camino': ['En destino', 'Entrega fallida'],
    'En destino': ['Entregado', 'Entrega fallida'],
    'Entrega fallida': ['Asignado']
  };
  if (!edges[p.status]?.includes(next)) throw Error('Este cambio de estado no está permitido.');
  if (next === 'En camino') {
    if (d?.shift !== 'En curso') throw Error('Inicia tu jornada antes de comenzar la entrega.');
    if (!v?.operational || v.archived) throw Error('El vehículo está fuera de servicio.');
    if (s.orders.some((x) => x.driver === p.driver && x.id !== p.id && ['En camino', 'En destino'].includes(x.status))) {
      throw Error('Finaliza primero tu entrega actual.');
    }
  }
  if (next === 'Entregado' && !extra.recipient?.trim()) throw Error('Escribe el nombre de quien recibe.');
  if (['Entrega fallida', 'Cancelado'].includes(next) && !extra.reason?.trim()) throw Error('Indica el motivo.');
  if (next === 'Asignado' && (!d?.active || !v?.operational || v.archived)) {
    throw Error('Se necesita una asignación operativa para reprogramar.');
  }
  if (next === 'Entregado') {
    p.delivered = clock(s);
    p.recipient = extra.recipient.trim();
    p.evidence = !!extra.evidence;
    if (p.codAmount > 0) {
      p.codCollected = extra.codCollected !== false;
      if (extra.paymentMethod) p.paymentMethod = extra.paymentMethod;
    }
  }
  if (next === 'Entrega fallida') {
    p.attempts.push({ time: clock(s), reason: extra.reason });
  }
  if (next === 'Cancelado') {
    p.cancelReason = extra.reason;
  }
  p.status = next;
  event(s, `Pedido #${p.id}: ${next}${extra.reason ? ' · ' + extra.reason : ''}`, {
    order: p.id,
    driver: p.driver,
    vehicle: p.vehicle,
    actor: next === 'Cancelado' || next === 'Asignado' ? 'Jefe' : d?.name
  });
}

export function createOrder(s, data) {
  if (!data.client?.trim() || !data.address?.trim()) throw Error('Cliente y dirección son obligatorios.');
  const qty = Number(data.packages);
  if (!Number.isInteger(qty) || qty < 1) throw Error('La cantidad de paquetes debe ser un entero mayor que cero.');
  if (!data.start || !data.end || data.end <= data.start) throw Error('El horario final debe ser posterior al inicial.');

  const locIndex = Number(data.point) || 0;
  const loc = LIMA_LOCATIONS[locIndex % LIMA_LOCATIONS.length] || LIMA_LOCATIONS[5];
  const id = Math.max(1047, ...s.orders.map((o) => o.id)) + 1;
  const paymentMethod = data.paymentMethod || 'Efectivo COD';
  const codAmount = paymentMethod === 'Pagado online' ? 0 : Number(data.codAmount || 0);

  const p = {
    ...data,
    id,
    trackingCode: `LT-${id}`,
    packages: qty,
    zone: data.zone || loc.zone,
    lat: Number(data.lat ?? loc.lat),
    lng: Number(data.lng ?? loc.lng),
    addressVerified: data.addressVerified !== undefined ? Boolean(data.addressVerified) : loc.verified,
    informalHint: data.informalHint || loc.informalHint || '',
    paymentMethod,
    codAmount,
    codCollected: false,
    driver: null,
    vehicle: null,
    status: 'Pendiente de asignación',
    delivered: null,
    recipient: null,
    attempts: [],
    point: locIndex
  };
  s.orders.unshift(p);
  event(s, `Pedido #${p.id} creado (${p.zone})`, { order: p.id });
  return p;
}

export function verifyAddressViaWhatsApp(s, orderId, coords = null) {
  const p = s.orders.find((x) => x.id === Number(orderId));
  if (!p) throw Error('Pedido no encontrado.');
  if (coords && typeof coords.lat === 'number' && typeof coords.lng === 'number') {
    p.lat = Number(coords.lat.toFixed(5));
    p.lng = Number(coords.lng.toFixed(5));
  }
  p.addressVerified = true;
  p.reference = 'Pin GPS confirmado vía WhatsApp Bot';
  event(s, `Ubicación GPS confirmada por WhatsApp para #${p.id}`, {
    actor: 'WhatsApp Bot',
    kind: 'Ruta',
    order: p.id,
    driver: p.driver,
    vehicle: p.vehicle
  });
  return p;
}

export function optimizeFleetCWS(s) {
  const summary = computeFleetOptimization(s);
  s.cwsApplied = true;

  // Reasignar pedidos solo en estado 'Asignado' hacia los corredores consolidados por zona
  // manteniendo sin tocar los pedidos que ya van 'En camino' o 'En destino'
  const zoneByDriver = new Map(s.drivers.map((d) => [d.id, d.zone]));
  const sJLDrivers = s.drivers.filter((d) => d.active && d.zone === 'SJL');
  const modDrivers = s.drivers.filter((d) => d.active && d.zone === 'Lima Moderna');

  for (const o of s.orders) {
    if (o.status !== 'Asignado') continue;
    const currentZone = zoneByDriver.get(o.driver);
    if (currentZone && currentZone !== o.zone) {
      const candidates = o.zone === 'SJL' ? sJLDrivers : modDrivers;
      if (candidates.length) {
        const chosen = candidates[o.id % candidates.length];
        o.driver = chosen.id;
        o.vehicle = chosen.vehicle;
      }
    }
  }

  // Reordenar los pedidos activos segun el orden calculado por CWS
  const activeOrderedIds = new Set();
  const orderedActive = [];
  for (const route of summary.consolidatedRoutes || []) {
    for (const stop of route) {
      if (!activeOrderedIds.has(stop.id)) {
        activeOrderedIds.add(stop.id);
        orderedActive.push(stop);
      }
    }
  }
  const rest = s.orders.filter((o) => !activeOrderedIds.has(o.id));
  s.orders = [...orderedActive, ...rest];

  event(
    s,
    `Optimización CWS aplicada: ahorro de ${summary.savedKm} km (${summary.savedPct}%) y ${summary.co2SavedKg} kg CO2`,
    { actor: 'Motor CWS', kind: 'Ruta' }
  );
  return summary;
}

export function addIncident(s, data) {
  if (!data.description?.trim()) throw Error('Describe lo que ocurrió.');
  const d = s.drivers.find((x) => x.id === Number(data.driver));
  if (!d) throw Error('Selecciona un conductor.');
  const p = data.order ? s.orders.find((x) => x.id === Number(data.order)) : null;
  if (data.order && (!p || p.driver !== d.id)) throw Error('El pedido no pertenece al conductor.');
  const n = {
    id: Math.max(0, ...s.incidents.map((x) => x.id)) + 1,
    type: data.type,
    description: data.description,
    driver: d.id,
    vehicle: d.vehicle,
    order: p?.id || null,
    status: 'Abierta',
    time: clock(s),
    notes: []
  };
  s.incidents.unshift(n);
  event(s, `Incidencia: ${n.type}`, {
    actor: d.name,
    kind: 'Incidencia',
    driver: d.id,
    vehicle: d.vehicle,
    order: n.order
  });
  return n;
}

export function shift(s, id, end = false) {
  const d = s.drivers.find((x) => x.id === Number(id));
  if (!d) throw Error('Conductor no encontrado.');
  if (end && s.orders.some((x) => x.driver === d.id && ACTIVE.includes(x.status))) {
    throw Error('Resuelve tus pedidos pendientes antes de cerrar la jornada.');
  }
  const v = s.vehicles.find((x) => x.id === d.vehicle);
  if (!end && (!v?.operational || v.archived || !d.active)) {
    throw Error('Necesitas un vehículo operativo y un perfil activo.');
  }
  d.shift = end ? 'Finalizada' : 'En curso';
  event(s, `Jornada ${end ? 'finalizada' : 'iniciada'}`, {
    actor: d.name,
    kind: 'Jornada',
    driver: d.id,
    vehicle: d.vehicle
  });
}

export function metrics(s, orders = s.orders) {
  const done = orders.filter((p) => p.status === 'Entregado');
  const eligible = orders.filter((p) => p.driver && p.status !== 'Cancelado');
  const codTotal = orders.filter((p) => p.status !== 'Cancelado').reduce((acc, p) => acc + (Number(p.codAmount) || 0), 0);
  const codCollected = orders.filter((p) => p.codCollected).reduce((acc, p) => acc + (Number(p.codAmount) || 0), 0);
  const codPending = orders
    .filter((p) => !terminal(p) && Number(p.codAmount) > 0 && !p.codCollected)
    .reduce((acc, p) => acc + Number(p.codAmount), 0);
  const unverifiedAddresses = orders.filter((p) => !terminal(p) && p.addressVerified === false).length;

  return {
    delivered: done.length,
    pending: orders.filter((p) => !terminal(p)).length,
    failed: orders.filter((p) => p.status === 'Entrega fallida').length,
    cancelled: orders.filter((p) => p.status === 'Cancelado').length,
    late: orders.filter((p) => delayed(s, p)).length,
    onTime: done.filter((p) => p.delivered <= p.end).length,
    percent: eligible.length ? Math.round((done.length / eligible.length) * 100) : null,
    codTotal: Number(codTotal.toFixed(2)),
    codCollected: Number(codCollected.toFixed(2)),
    codPending: Number(codPending.toFixed(2)),
    unverifiedAddresses
  };
}

export function buildDriverRoutePlan(s, driverId) {
  const d = s.drivers.find((x) => x.id === Number(driverId));
  const v = s.vehicles.find((x) => x.id === d?.vehicle);
  const stops = s.orders.filter((o) => o.driver === Number(driverId) && ACTIVE.includes(o.status));
  const hasTraffic = driverHasDelayOrTraffic(s, driverId);
  const factor = hasTraffic && !d?.alternative ? 1.34 : 1.0;
  return {
    depot: DEPOT,
    hasTraffic,
    ...solveClarkeWright(stops, v?.capacity || 20, DEPOT, factor)
  };
}

export function buildWhatsAppNotification(order, driverObj, vehicleObj) {
  const plate = vehicleObj?.plate || 'Por asignar';
  const driverName = driverObj?.name || 'Repartidor asignado';
  const eta = order.status === 'En destino' ? '2 min' : '14 min';
  return {
    title: `LogiTrack · Pedido #${order.id}`,
    message: `Hola ${order.client}, tu pedido está en ruta con ${driverName} (Placa ${plate}). Llegada estimada: ${eta}. Sigue el recorrido en vivo sin descargar nada: https://track.logitrack.pe/${order.trackingCode || 'LT-' + order.id}`,
    eta
  };
}
