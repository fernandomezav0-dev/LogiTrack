import {
  seed,
  ACTIVE,
  terminal,
  clock,
  delayed,
  driverHasDelayOrTraffic,
  assign,
  transition,
  createOrder,
  verifyAddressViaWhatsApp,
  optimizeFleetCWS,
  addIncident,
  shift,
  event,
  metrics,
  buildWhatsAppNotification
} from './core/model.mjs';
import { LIMA_LOCATIONS } from './core/limaData.mjs';
import { computeFleetOptimization } from './core/routingEngine.mjs';
import { icon } from './icons.js';
import {
  mountLimaMap,
  destroyLimaMap,
  updateLimaProgress,
  setLimaZone,
  zoomLimaMap
} from './mapLima.js';

const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`;

const DEFAULT_RATINGS = { 1: '4.9', 2: '4.8', 3: '4.9', 4: '5.0', 5: '4.8' };

let state;
try {
  state = JSON.parse(localStorage.getItem('logitrack-v2'));
  if (state?.version !== 2) state = seed();
} catch {
  state = seed();
}

let role = 'boss'; // 'boss' | 'driver' | 'client'
let driverId = 1;
let clientOrderId = 1048;
let page = 'home';
let detail = null;
let selected = 1;
let mapZone = 'Toda Lima';
let previewCws = false;
let query = '';
let filter = 'Todos';
let driverFilter = '';
let vehicleFilter = '';
let period = 'Hoy';
let historyType = 'Todos';
let running = true;
let progress = 0.24;
let modal = null;
let toastTimer = null;
let darkPref = null;
try {
  const savedTheme = localStorage.getItem('logitrack-theme');
  if (savedTheme === 'dark' || savedTheme === 'light') darkPref = savedTheme;
} catch {
  // Sin bloqueo si no hay acceso a almacenamiento
}

function isDarkTheme() {
  return darkPref ? darkPref === 'dark' : role === 'driver';
}

const app = $('#app');

const driver = (id) => state.drivers.find((d) => d.id === Number(id));
const vehicle = (id) => state.vehicles.find((v) => v.id === Number(id));
const order = (id) => state.orders.find((p) => p.id === Number(id));
const myOrders = () => state.orders.filter((p) => p.driver === driverId);
const own = () => driver(driverId) || state.drivers[0];
const initials = (n) =>
  String(n || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();
const dateLabel = () => state.dateLabel || '12 dic. 2026';
const driverRating = (d) => d?.rating || DEFAULT_RATINGS[d?.id] || '4.9';
const CLOUD_API_BASE = 'https://logitrack-lima.vercel.app';
const cloudEnabled = !new URLSearchParams(window.location.search).has('offline');
let cloudPushTimer = null;

function pushCloudState() {
  if (!cloudEnabled) return;
  clearTimeout(cloudPushTimer);
  cloudPushTimer = setTimeout(() => {
    fetch(`${CLOUD_API_BASE}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state })
    }).catch(() => {});
  }, 350);
}

function resetCloudState() {
  if (!cloudEnabled) return;
  clearTimeout(cloudPushTimer);
  fetch(`${CLOUD_API_BASE}/api/state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'reset' })
  }).catch(() => {});
}

async function pullCloudState() {
  if (!cloudEnabled || typeof AbortController === 'undefined') return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(`${CLOUD_API_BASE}/api/state`, {
      method: 'GET',
      cache: 'no-store',
      signal: ctrl.signal
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.state?.version === 2) {
      state = data.state;
      try {
        localStorage.setItem('logitrack-v2', JSON.stringify(state));
      } catch {
        // Sin bloqueo si almacenamiento local no permite escritura
      }
      if (!modal) render();
    }
  } catch {
    // Offline-first: continua con datos locales si no hay conexion
  } finally {
    clearTimeout(timer);
  }
}

function save() {
  try {
    localStorage.setItem('logitrack-v2', JSON.stringify(state));
  } catch {
    toast('No se pudo guardar en este dispositivo.');
  }
  pushCloudState();
}

function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
}

function applyTheme() {
  const isDark = isDarkTheme();
  document.body.classList.toggle('theme-dark', isDark);
  const meta = $('#meta-theme-color');
  if (meta) meta.setAttribute('content', isDark ? '#000000' : '#F2F2F7');
}

function pill(s) {
  const color = ['Entrega fallida', 'Fuera de servicio'].includes(s)
    ? 'red'
    : ['Pendiente de asignación', 'Abierta', 'Retrasado', 'No iniciada', 'Pin SJL pendiente'].includes(s)
      ? 'amber'
      : ['En camino', 'En revisión', 'En destino'].includes(s)
        ? 'blue'
        : ['Cancelado', 'Finalizada', 'Sin señal', 'Inactivo'].includes(s)
          ? 'gray'
          : '';
  return `<span class="pill ${color}">${esc(s)}</span>`;
}

const btn = (label, actionName, id = '', cls = '', ic = '') =>
  `<button type="button" class="btn ${cls}" data-action="${actionName}" data-id="${id}">${ic ? icon(ic) : ''}${label}</button>`;

const empty = (heading, text) =>
  `<div class="empty"><div class="avatar">${icon('box')}</div><h3>${heading}</h3><div class="muted">${text}</div></div>`;

const heading = (eyebrow, name, sub = '', extra = '') =>
  `<div class="eyebrow">${eyebrow}</div><div class="title-row"><h1>${name}</h1>${extra}</div>${sub ? `<p class="subtitle">${sub}</p>` : ''}`;

const back = () => `<button type="button" class="back" data-action="back">${icon('back')} Volver</button>`;

function roleBadgeLabel() {
  if (role === 'boss') return 'Jefe';
  if (role === 'driver') return `Repartidor: ${own().name.split(' ')[0]}`;
  return 'Cliente';
}

function nav() {
  if (role === 'client') {
    return `<nav class="bottom-nav" aria-label="Cambiar vista">
      <button type="button" class="nav-item active" data-action="nav" data-id="client">${icon('pin')}Rastreo</button>
      <button type="button" class="nav-item" data-action="choose-boss">${icon('shield')}Jefe</button>
      <button type="button" class="nav-item" data-action="choose-driver" data-id="${driverId}">${icon('truck')}Repartidor</button>
      <button type="button" class="nav-item" data-action="switch-view">${icon('user')}Perfiles</button>
    </nav>`;
  }
  const items =
    role === 'boss'
      ? [
          ['home', 'home', 'Inicio'],
          ['map', 'map', 'Mapa'],
          ['orders', 'box', 'Pedidos'],
          ['manage', 'grid', 'Gestión']
        ]
      : [
          ['route', 'route', 'Mi ruta'],
          ['orders', 'box', 'Mis pedidos'],
          ['incidents', 'alert', 'Incidencias'],
          ['shift', 'clock', 'Mi jornada']
        ];
  return `<nav class="bottom-nav" aria-label="Navegación principal">${items
    .map(
      ([id, ic, label]) =>
        `<button type="button" class="nav-item ${
          page === id || (id === 'manage' && ['vehicles', 'drivers', 'incidents', 'history', 'reports'].includes(page))
            ? 'active'
            : ''
        }" data-action="nav" data-id="${id}">${icon(ic)}${label}</button>`
    )
    .join('')}</nav>`;
}

function render() {
  applyTheme();
  destroyLimaMap();

  app.innerHTML = `<header class="app-header">
    <div class="brand"><span class="logo">${icon('truck')}</span><span>Logi<em>Track</em></span></div>
    <div class="head-actions">
      <button type="button" class="role-pill" data-action="switch-view" aria-label="Cambiar perfil de vista">
        ${icon(role === 'driver' ? 'truck' : role === 'client' ? 'eye' : 'shield')}
        <span>${esc(roleBadgeLabel())}</span>
      </button>
      <button type="button" class="icon-btn" aria-label="Ajustes" data-action="menu">${icon('settings')}</button>
    </div>
  </header>
  <main class="content">${detail ? renderDetail() : renderPage()}</main>
  ${nav()}`;

  mountMapIfPresent();
  initSwipeControls();
}

function mountMapIfPresent() {
  const mapEl = $('#lima-map');
  if (!mapEl) return;

  mountLimaMap(mapEl, {
    state,
    mode: role,
    theme: isDarkTheme() ? 'dark' : 'light',
    selectedDriverId: role === 'driver' ? driverId : selected,
    clientOrderId,
    zone: mapZone,
    previewCws,
    progress,
    onSelectDriver: (id) => {
      if (role === 'boss') {
        selected = Number(id);
        render();
      }
    },
    onSelectOrder: (id) => {
      if (role !== 'client') {
        openDetail('order', id);
      }
    }
  });
}

function navigate(p) {
  page = p;
  detail = null;
  query = '';
  filter = 'Todos';
  driverFilter = '';
  vehicleFilter = '';
  render();
  window.scrollTo(0, 0);
}

function openDetail(type, id) {
  detail = { type, id: Number(id) };
  render();
  window.scrollTo(0, 0);
}

function stats(ordersList = state.orders) {
  const m = metrics(state, ordersList);
  return `<div class="stats">
    <button type="button" class="stat" data-action="stat" data-id="Entregado">
      <div class="mini">${icon('check')}</div><b>${m.delivered}</b><span>Entregados</span>
    </button>
    <button type="button" class="stat" data-action="stat" data-id="Pendientes">
      <div class="mini">${icon('box')}</div><b>${m.pending}</b><span>Pendientes</span>
    </button>
    <button type="button" class="stat warning" data-action="stat" data-id="Retrasados">
      <div class="mini">${icon('clock')}</div><b>${m.late}</b><span>Con retraso</span>
    </button>
  </div>`;
}

function cwsBanner(compact = false) {
  const opt = computeFleetOptimization(state);
  const applied = Boolean(state.cwsApplied);
  return `<div class="cws-banner ${applied ? 'applied' : ''}">
    <div class="cws-banner-top">
      <div class="grow">
        <div class="eyebrow" style="margin:0">${applied ? 'MOTOR CWS ACTIVO' : 'OPTIMIZACIÓN CLARKE Y WRIGHT'}</div>
        <h3 style="margin-top:3px">${applied ? 'Rutas consolidadas en Lima' : `Ahorra ${opt.savedKm} km (${opt.savedPct}%) hoy`}</h3>
        <div class="hint" style="margin-top:2px">${opt.naiveKm} km empíricos a ${opt.optimizedKm} km optimizados</div>
      </div>
      ${
        applied
          ? `<button type="button" class="btn sm outline" data-action="toggle-cws-preview">${previewCws ? 'Ocultar' : 'Ver rutas'}</button>`
          : `<button type="button" class="btn sm" data-action="apply-cws">${icon('spark')}Aplicar CWS</button>`
      }
    </div>
    <div class="cws-metrics">
      <span class="metric-chip">-${opt.savedKm} km</span>
      <span class="metric-chip">-${opt.savedPct}%</span>
      <span class="metric-chip">-${opt.savedMinutes} min</span>
      <span class="metric-chip">-${opt.co2SavedKg} kg CO2</span>
    </div>
    ${!compact && !applied ? `<div class="actions" style="margin-top:10px"><button type="button" class="btn sm outline" data-action="toggle-cws-preview">${previewCws ? 'Ocultar comparativa en mapa' : 'Previsualizar rutas CWS en mapa'}</button></div>` : ''}
  </div>`;
}

function sjlAddressAlert() {
  const m = metrics(state);
  if (!m.unverifiedAddresses) return '';
  return `<div class="alert-banner">
    <div>${icon('pin')}</div>
    <div class="grow">
      <b>${m.unverifiedAddresses} ${m.unverifiedAddresses === 1 ? 'dirección informal' : 'direcciones informales'} en SJL sin validar</b>
      Confirma el pin GPS manualmente antes de despachar (bot WhatsApp en construcción).
    </div>
    <button type="button" class="btn sm amber" data-action="filter-unverified">Revisar</button>
  </div>`;
}

function mapBlock(mode = 'boss', large = false) {
  const showZones = mode === 'boss';
  const liveText =
    mode === 'client'
      ? 'Conductor acercándose'
      : mode === 'driver'
        ? (own().alternative ? 'Desvío DVRP activo' : 'Mapa oscuro Lima')
        : state.cwsApplied || previewCws
          ? 'Comparativa CWS en Lima'
          : 'Mapa híbrido de Lima';

  return `<div class="map-shell">
    ${
      showZones
        ? `<div class="zone-bar" role="group" aria-label="Zona de Lima">
            ${['Toda Lima', 'SJL', 'Lima Moderna']
              .map(
                (z) =>
                  `<button type="button" class="zone-btn ${mapZone === z ? 'active' : ''}" data-action="set-zone" data-id="${z}">${z}</button>`
              )
              .join('')}
          </div>`
        : ''
    }
    <div class="map-wrap ${large ? 'large' : ''} ${mode === 'client' ? 'client' : ''}">
      <div id="lima-map" class="lima-map" aria-label="Mapa de entregas en Lima"></div>
      <div class="map-top">
        <span class="map-label"><i class="live-dot"></i>${liveText}</span>
      </div>
      <div class="map-controls">
        <button type="button" aria-label="Acercar mapa" data-action="zoom-in">${icon('plus')}</button>
        <button type="button" aria-label="Alejar mapa" data-action="zoom-out">${icon('minus')}</button>
        <button type="button" aria-label="Centrar zona" data-action="zoom-reset">${icon('target')}</button>
      </div>
      <div class="map-legend">
        <span><i class="legend-dot" style="background:${isDarkTheme() ? '#0A84FF' : '#007AFF'}"></i>En ruta</span>
        <span><i class="legend-dot" style="background:${isDarkTheme() ? '#FF9F0A' : '#FF9500'}"></i>Tráfico / Retraso</span>
      </div>
    </div>
    ${
      mode !== 'client'
        ? `<div class="map-sim">
            <span class="mono">${dateLabel()} · ${clock(state)}</span>
            <div class="row" style="gap:4px">
              <button type="button" class="text-btn" data-action="toggle-sim">${running ? 'Pausar' : 'Reproducir'}</button>
              <button type="button" class="icon-btn" aria-label="Restablecer posiciones" data-action="reset-positions">${icon('reset')}</button>
            </div>
          </div>`
        : ''
    }
  </div>`;
}

function selectedDriverCard() {
  const d = driver(selected);
  if (!d) return '';
  const ps = state.orders.filter((p) => p.driver === d.id);
  const m = metrics(state, ps);
  const current =
    ps.find((p) => ['En camino', 'En destino'].includes(p.status)) ||
    ps.find((p) => p.status === 'Asignado');
  const v = vehicle(d.vehicle);
  const alert = driverHasDelayOrTraffic(state, d.id);

  return `<div class="card clickable" data-action="driver-detail" data-id="${d.id}" role="button" tabindex="0">
    <div class="row">
      <div class="avatar ${alert ? 'amber' : ''}">${initials(d.name)}</div>
      <div class="grow">
        <div class="row between" style="gap:6px">
          <h3>${esc(d.name)}</h3>
          ${alert ? pill('Retrasado') : `<span class="zone-tag ${d.zone === 'SJL' ? 'sjl' : ''}">${esc(d.zone || 'Lima')}</span>`}
        </div>
        <div class="muted mono" style="margin-top:2px">${v?.plate || 'Sin vehículo'} · ${current ? `Pedido #${current.id}` : 'Disponible'}</div>
      </div>
      ${icon('arrow')}
    </div>
    <div class="divider"></div>
    <div class="row between">
      <span class="small">${current ? esc(current.address) : 'Sin entrega en curso'}</span>
      <span class="muted tabular">${m.delivered}/${ps.filter((p) => p.status !== 'Cancelado').length}</span>
    </div>
    <div class="progress"><i style="width:${m.percent || 0}%"></i></div>
  </div>`;
}

function home() {
  const open = state.incidents.filter((x) => x.status !== 'Resuelta');
  return (
    heading(
      'Operación diaria en Lima',
      'Panel del jefe',
      'Controla flota, rutas CWS y cobros contra entrega desde un solo lugar.',
      `<span class="date-pill mono">${dateLabel()}</span>`
    ) +
    stats() +
    cwsBanner(true) +
    sjlAddressAlert() +
    `<div class="section-title"><h2>Flota activa en Lima</h2><span class="mini-counter">${state.drivers.filter((d) => d.active && d.vehicle).length} unidades</span></div>` +
    mapBlock('boss', false) +
    selectedDriverCard() +
    `<div class="actions">
      ${btn('Nuevo pedido', 'new-order', '', '', 'plus')}
      ${btn('Reportes COD', 'nav', 'reports', 'secondary', 'chart')}
    </div>` +
    `<div class="section-title"><h2>Requieren atención</h2><button type="button" class="text-btn" data-action="nav" data-id="incidents">Ver todas</button></div>` +
    (open.slice(0, 2).map(incidentCard).join('') || empty('Todo en orden', 'No hay incidencias abiertas.'))
  );
}

function mapPage() {
  const activeDrivers = state.drivers.filter((d) => d.active && d.vehicle);
  return (
    heading(
      'Seguimiento en Lima',
      'Mapa de flota',
      'Explora SJL y Lima Moderna o compara rutas empíricas con el motor CWS.'
    ) +
    `<div class="chips" style="margin-top:10px">
      ${activeDrivers
        .map((d) => {
          const hasAlert = driverHasDelayOrTraffic(state, d.id);
          return `<button type="button" class="chip ${selected === d.id ? 'active' : ''}" data-action="select-driver" data-id="${d.id}">${esc(d.name.split(' ')[0])}${hasAlert ? ' !' : ''}</button>`;
        })
        .join('')}
    </div>` +
    cwsBanner(false) +
    mapBlock('boss', true) +
    selectedDriverCard()
  );
}

function management() {
  const m = metrics(state);
  const items = [
    ['orders', 'box', 'Pedidos', `${state.orders.length} registrados`],
    ['vehicles', 'truck', 'Vehículos', `${state.vehicles.filter((v) => !v.archived).length} en flota`],
    ['drivers', 'user', 'Conductores', `${state.drivers.filter((d) => d.active).length} activos`],
    ['incidents', 'alert', 'Incidencias', `${state.incidents.filter((i) => i.status !== 'Resuelta').length} abiertas`],
    ['history', 'clock', 'Historial', `${state.events.length} eventos`],
    ['reports', 'chart', 'Reportes', `COD ${soles(m.codCollected)}`]
  ];
  return (
    heading('Administración', 'Gestión', 'Administra pedidos, unidades, reportes COD y vista del cliente.') +
    `<div class="grid" style="margin-top:18px">
      ${items
        .map(
          ([id, ic, n, t]) =>
            `<button type="button" class="module" data-action="nav" data-id="${id}"><div class="avatar">${icon(ic)}</div><b>${n}</b><span>${t}</span></button>`
        )
        .join('')}
    </div>
    <div class="section-title"><h2>Experiencia del comprador</h2></div>
    <div class="card">
      <div class="row">
        <div class="avatar">${icon('eye')}</div>
        <div class="grow">
          <h3>WebTracker Cliente Final</h3>
          <div class="muted">Previsualiza el enlace público de seguimiento, el mapa en vivo y la ficha de seguridad del conductor (WhatsApp automático próximamente).</div>
        </div>
      </div>
      <div class="actions">
        ${btn('Abrir WebTracker Cliente', 'open-client', String(clientOrderId), 'secondary', 'eye')}
      </div>
    </div>`
  );
}

function searchBox(placeholder) {
  return `<div class="search">${icon('search')}<input id="search" type="search" aria-label="Buscar" enterkeyhint="search" placeholder="${placeholder}" value="${esc(query)}"></div>`;
}

function chips(items) {
  return `<div class="chips">${items
    .map((x) => `<button type="button" class="chip ${filter === x ? 'active' : ''}" data-action="filter" data-id="${x}">${x}</button>`)
    .join('')}</div>`;
}

function codTagHtml(p) {
  if (!p.codAmount || p.paymentMethod === 'Pagado online') {
    return `<span class="cod-tag paid">Pagado online</span>`;
  }
  const cls = p.codCollected ? 'collected' : '';
  const suffix = p.codCollected ? ' · Cobrado' : '';
  return `<span class="cod-tag ${cls}">${soles(p.codAmount)} · ${esc(p.paymentMethod)}${suffix}</span>`;
}

function orderCard(p) {
  const unverified = p.addressVerified === false && !terminal(p);
  return `<div class="card clickable" data-action="order-detail" data-id="${p.id}" role="button" tabindex="0">
    <div class="row between">
      <span class="eyebrow mono" style="margin:0">PEDIDO #${p.id}</span>
      ${pill(p.status)}
    </div>
    <h3 style="margin-top:8px">${esc(p.client)}</h3>
    <div class="muted" style="margin-top:3px">${esc(p.address)}</div>
    <div class="tag-row">
      <span class="zone-tag ${p.zone === 'SJL' ? 'sjl' : ''}">${esc(p.zone || 'Lima')}</span>
      ${codTagHtml(p)}
      ${unverified ? pill('Pin SJL pendiente') : ''}
    </div>
    <div class="divider"></div>
    <div class="row between">
      <span class="small mono">${p.packages} pq · ${p.start} a ${p.end}</span>
      ${delayed(state, p) ? pill('Retrasado') : p.priority === 'Alta' ? '<span class="priority">PRIORIDAD ALTA</span>' : icon('arrow')}
    </div>
    <div class="hint" style="margin-top:6px">${p.driver ? esc(driver(p.driver)?.name || 'Conductor archivado') : 'Sin conductor asignado'}</div>
    ${
      role === 'boss' && (unverified || ACTIVE.includes(p.status))
        ? `<div class="actions" style="margin-top:10px">
            ${unverified ? btn('Confirmar pin GPS', 'verify-whatsapp', p.id, 'sm whatsapp', 'pin') : ''}
            ${ACTIVE.includes(p.status) ? btn('WebTracker Cliente', 'open-client', p.id, 'sm outline', 'eye') : ''}
          </div>`
        : ''
    }
  </div>`;
}

function filteredOrders() {
  let ps = role === 'boss' ? state.orders : myOrders();
  if (query) {
    const q = query.toLowerCase();
    ps = ps.filter((p) => `${p.id} ${p.client} ${p.address} ${p.zone}`.toLowerCase().includes(q));
  }
  if (filter === 'Sin validar') ps = ps.filter((p) => !terminal(p) && p.addressVerified === false);
  else if (filter === 'Por asignar') ps = ps.filter((p) => !p.driver && p.status !== 'Cancelado');
  else if (filter === 'Pendientes') ps = ps.filter((p) => !terminal(p));
  else if (filter === 'Finalizados') ps = ps.filter(terminal);
  else if (filter === 'Retrasados') ps = ps.filter((p) => delayed(state, p));
  else if (filter !== 'Todos') ps = ps.filter((p) => p.status === filter);
  if (driverFilter) ps = ps.filter((p) => p.driver === Number(driverFilter));
  if (vehicleFilter) ps = ps.filter((p) => p.vehicle === Number(vehicleFilter));
  return ps;
}

function orders() {
  const list = filteredOrders();
  return (
    heading(
      role === 'boss' ? 'Control de entregas' : 'Tus entregas asignadas',
      role === 'boss' ? 'Pedidos' : 'Mis pedidos',
      '',
      role === 'boss' ? btn('Nuevo', 'new-order', '', 'sm', 'plus') : ''
    ) +
    searchBox('Código, cliente, dirección o zona') +
    chips(
      role === 'boss'
        ? ['Todos', 'Sin validar', 'Por asignar', 'Pendientes', 'Entregado', 'Retrasados', 'Finalizados']
        : ['Todos', 'Pendientes', 'Finalizados']
    ) +
    (role === 'boss'
      ? `<div class="filters">
          <select id="driver-filter" aria-label="Filtrar por conductor">${driverOptions(driverFilter, 'Todos los conductores')}</select>
          <select id="vehicle-filter" aria-label="Filtrar por vehículo">${vehicleOptions(vehicleFilter, 'Todos los vehículos')}</select>
        </div>`
      : '') +
    `<div class="muted small" style="margin-bottom:10px">${list.length} pedidos encontrados</div>` +
    `<div id="order-list">${list.map(orderCard).join('') || empty('No hay pedidos', 'Prueba con otro filtro o crea un nuevo pedido.')}</div>`
  );
}

function driverOptions(value = '', placeholder = 'Seleccionar conductor') {
  return (
    `<option value="">${placeholder}</option>` +
    state.drivers
      .map(
        (d) =>
          `<option value="${d.id}" ${String(d.id) === String(value) ? 'selected' : ''}>${esc(d.name)}${d.active ? '' : ' (inactivo)'}</option>`
      )
      .join('')
  );
}

function vehicleOptions(value = '', placeholder = 'Seleccionar vehículo') {
  return (
    `<option value="">${placeholder}</option>` +
    state.vehicles
      .filter((v) => !v.archived)
      .map(
        (v) =>
          `<option value="${v.id}" ${String(v.id) === String(value) ? 'selected' : ''}>${v.plate}${v.operational ? '' : ' · Fuera de servicio'}</option>`
      )
      .join('')
  );
}

function renderPage() {
  if (role === 'client') return clientWebTracker();
  switch (page) {
    case 'home':
      return home();
    case 'manage':
      return management();
    case 'map':
      return mapPage();
    case 'orders':
      return orders();
    case 'vehicles':
      return vehicles();
    case 'drivers':
      return drivers();
    case 'incidents':
      return incidents();
    case 'history':
      return history();
    case 'reports':
      return reports();
    case 'route':
      return route();
    case 'shift':
      return shiftPage();
    default:
      return role === 'boss' ? home() : route();
  }
}

function renderDetail() {
  switch (detail.type) {
    case 'order':
      return orderDetail(order(detail.id));
    case 'driver':
      return driverDetail(driver(detail.id));
    case 'vehicle':
      return vehicleDetail(vehicle(detail.id));
    case 'incident':
      return incidentDetail(state.incidents.find((i) => i.id === detail.id));
    default:
      return home();
  }
}

function orderDetail(p) {
  if (!p) return back() + empty('Pedido no encontrado', 'Vuelve a la lista de pedidos.');
  const unverified = p.addressVerified === false && !terminal(p);
  let actions = '';
  if (role === 'boss') {
    if (['Pendiente de asignación', 'Asignado'].includes(p.status)) {
      actions =
        btn('Editar', 'edit-order', p.id, 'outline', 'edit') +
        btn(p.driver ? 'Reasignar' : 'Asignar conductor', 'assign', p.id, '', 'user') +
        btn('Cancelar', 'cancel-order', p.id, 'danger');
    }
    if (p.status === 'Entrega fallida') {
      actions = btn('Reprogramar entrega', 'reprogram', p.id, '', 'calendar');
    }
  } else {
    if (p.status === 'Asignado') actions = btn('Iniciar entrega', 'start-order', p.id, '', 'play');
    if (p.status === 'En camino') actions = btn('Marcar llegada', 'arrive', p.id, '', 'pin');
    if (p.status === 'En destino') actions = btn('Confirmar entrega', 'deliver', p.id, '', 'check');
    if (['En camino', 'En destino'].includes(p.status)) {
      actions +=
        btn('No se pudo entregar', 'fail-order', p.id, 'outline') +
        btn('Reportar incidencia', 'new-incident', p.id, 'secondary', 'alert');
    }
  }

  const events = state.events.filter((e) => e.order === p.id);
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  const wazeUrl = `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;

  return (
    back() +
    heading('Detalle del pedido', `#${p.id}`, '', pill(p.status)) +
    `<div class="card" style="margin-top:14px">
      <div class="row">
        <div class="avatar">${icon('box')}</div>
        <div class="grow">
          <h2>${esc(p.client)}</h2>
          <div class="muted">${esc(p.address)}</div>
        </div>
      </div>
      <div class="tag-row">
        <span class="zone-tag ${p.zone === 'SJL' ? 'sjl' : ''}">${esc(p.zone || 'Lima')}</span>
        ${codTagHtml(p)}
        ${p.addressVerified === false ? pill('Pin SJL pendiente') : '<span class="pill">Pin GPS validado</span>'}
      </div>
      <div class="detail-grid">
        <div><span>PAQUETES</span><strong>${p.packages} ${p.packages === 1 ? 'unidad' : 'unidades'}</strong></div>
        <div><span>VENTANA HORARIA</span><strong class="mono">${p.start} a ${p.end}</strong></div>
        <div><span>COBRO CONTRA ENTREGA</span><strong class="mono">${p.codAmount > 0 ? `${soles(p.codAmount)} (${esc(p.paymentMethod)})` : 'Pagado online'}</strong></div>
        <div><span>TELÉFONO</span><strong class="mono">${esc(p.phone || 'No indicado')}</strong></div>
        <div><span>CONDUCTOR</span><strong>${esc(driver(p.driver)?.name || 'Sin asignar')}</strong></div>
        <div><span>VEHÍCULO</span><strong class="mono">${vehicle(p.vehicle)?.plate || 'Sin asignar'}</strong></div>
      </div>
      <div class="divider"></div>
      <div class="small"><b>Referencia:</b> ${esc(p.reference || 'Sin referencia')}</div>
      ${p.informalHint ? `<div class="hint" style="margin-top:4px"><b>Indicación informal SJL:</b> ${esc(p.informalHint)}</div>` : ''}
      <div class="hint mono" style="margin-top:4px">GPS: ${p.lat}, ${p.lng} · Código ${esc(p.trackingCode || 'LT-' + p.id)}</div>
      ${p.delivered ? `<div class="notice teal">Entregado a las ${p.delivered}. Recibió: <b>${esc(p.recipient)}</b>${p.codAmount > 0 ? `<br>Cobro COD: ${p.codCollected ? `Recibido (${soles(p.codAmount)})` : 'Pendiente'}` : ''}</div>` : ''}
      ${p.cancelReason ? `<div class="notice">Cancelación: ${esc(p.cancelReason)}</div>` : ''}
    </div>` +
    (unverified
      ? `<div class="alert-banner">
          <div>${icon('message')}</div>
          <div class="grow">
            <b>Dirección sin numeración oficial en SJL</b>
            Confirma manualmente el pin GPS de este cliente. La validación automática por WhatsApp Bot está en construcción.
          </div>
          <button type="button" class="btn sm whatsapp" data-action="verify-whatsapp" data-id="${p.id}">Confirmar pin</button>
        </div>`
      : '') +
    (delayed(state, p) ? '<div class="notice">Este pedido superó su horario previsto y continúa activo hasta registrar resultado.</div>' : '') +
    `<div class="nav-links">
      <a class="ext-btn" href="${gmapsUrl}" target="_blank" rel="noopener noreferrer">${icon('navigation')}Google Maps</a>
      <a class="ext-btn" href="${wazeUrl}" target="_blank" rel="noopener noreferrer">${icon('external')}Waze</a>
    </div>` +
    (role === 'boss'
      ? `<div class="actions">${btn('Ver WebTracker Cliente', 'open-client', p.id, 'secondary', 'eye')}</div>`
      : '') +
    (actions ? `<div class="actions">${actions}</div>` : '') +
    (p.attempts.length
      ? `<div class="section-title"><h2>Intentos anteriores</h2></div>${p.attempts
          .map((a) => `<div class="card small">${a.time} · ${esc(a.reason)}</div>`)
          .join('')}`
      : '') +
    `<div class="section-title"><h2>Actividad del pedido</h2></div>` +
    (events.length ? timeline(events) : '<p class="muted">Sin movimientos adicionales registrados.</p>')
  );
}

function vehicles() {
  let vs = state.vehicles.filter((v) => !v.archived && `${v.plate} ${v.type}`.toLowerCase().includes(query.toLowerCase()));
  if (filter === 'Fuera de servicio') vs = vs.filter((v) => !v.operational);
  if (filter === 'Operativos') vs = vs.filter((v) => v.operational);

  return (
    heading('Tu flota', 'Vehículos', '', btn('Registrar', 'new-vehicle', '', 'sm', 'plus')) +
    searchBox('Buscar por placa o tipo') +
    chips(['Todos', 'Operativos', 'Fuera de servicio']) +
    vs
      .map((v) => {
        const d = state.drivers.find((x) => x.vehicle === v.id && x.active);
        return `<div class="card clickable" role="button" tabindex="0" data-action="vehicle-detail" data-id="${v.id}">
          <div class="row">
            <div class="avatar">${icon('truck')}</div>
            <div class="grow">
              <h3 class="mono">${v.plate}</h3>
              <div class="muted">${esc(v.type)} · ${v.capacity} paquetes</div>
            </div>
            ${icon('arrow')}
          </div>
          <div class="row between" style="margin-top:12px">
            <span class="small">${esc(d?.name || 'Sin conductor')}</span>
            ${pill(v.operational ? 'Operativo' : 'Fuera de servicio')}
          </div>
        </div>`;
      })
      .join('') +
    (vs.length ? '' : empty('Sin vehículos', 'No hay resultados para este filtro.'))
  );
}

function drivers() {
  let ds = state.drivers.filter((d) => d.name.toLowerCase().includes(query.toLowerCase()));
  if (filter === 'Activos') ds = ds.filter((d) => d.active);
  if (filter === 'Fuera de jornada') ds = ds.filter((d) => d.shift !== 'En curso');

  return (
    heading('Tu equipo', 'Conductores', '', btn('Registrar', 'new-driver', '', 'sm', 'plus')) +
    searchBox('Buscar por nombre') +
    chips(['Todos', 'Activos', 'Fuera de jornada']) +
    ds
      .map((d) => {
        const hasAlert = driverHasDelayOrTraffic(state, d.id);
        return `<div class="card clickable" role="button" tabindex="0" data-action="driver-detail" data-id="${d.id}">
          <div class="row">
            <div class="avatar ${hasAlert ? 'amber' : ''}">${initials(d.name)}</div>
            <div class="grow">
              <h3>${esc(d.name)}</h3>
              <div class="muted mono">${vehicle(d.vehicle)?.plate || 'Sin vehículo'} · ${esc(d.zone || 'Lima')}</div>
            </div>
            ${icon('arrow')}
          </div>
          <div class="row between" style="margin-top:12px">
            ${pill(d.active ? d.shift : 'Inactivo')}
            <span class="muted tabular">${state.orders.filter((p) => p.driver === d.id && p.status === 'Entregado').length} entregados</span>
          </div>
        </div>`;
      })
      .join('') +
    (ds.length ? '' : empty('Sin conductores', 'Prueba con otra búsqueda.'))
  );
}

function vehicleDetail(v) {
  if (!v) return back() + empty('Vehículo no encontrado', 'Vuelve a la lista.');
  const d = state.drivers.find((x) => x.vehicle === v.id && x.active);
  const ps = state.orders.filter((p) => p.vehicle === v.id);
  return (
    back() +
    heading('Ficha del vehículo', v.plate, '', pill(v.operational ? 'Operativo' : 'Fuera de servicio')) +
    `<div class="card" style="margin-top:14px">
      <div class="detail-grid">
        <div><span>TIPO</span><strong>${esc(v.type)}</strong></div>
        <div><span>CAPACIDAD</span><strong>${v.capacity} paquetes</strong></div>
        <div><span>CONDUCTOR</span><strong>${esc(d?.name || 'Sin asignar')}</strong></div>
        <div><span>SEGUIMIENTO</span><strong>${v.signal ? 'Señal activa' : 'Última señal: 09:55'}</strong></div>
      </div>
    </div>
    <div class="actions">
      ${btn('Editar', 'edit-vehicle', v.id, 'outline', 'edit')}
      ${btn('Asignar conductor', 'link-vehicle', v.id, 'secondary', 'user')}
    </div>
    <div class="actions">
      ${btn(v.operational ? 'Fuera de servicio' : 'Habilitar unidad', 'toggle-vehicle', v.id, v.operational ? 'danger' : 'outline')}
      ${btn('Archivar', 'archive-vehicle', v.id, 'secondary')}
    </div>
    <div class="section-title"><h2>Pedidos del vehículo</h2><span class="mini-counter">${ps.length}</span></div>` +
    (ps.map(orderCard).join('') || empty('Sin pedidos', 'El vehículo todavía no tiene entregas asignadas.'))
  );
}

function driverDetail(d) {
  if (!d) return back() + empty('Conductor no encontrado', 'Vuelve a la lista.');
  const ps = state.orders.filter((p) => p.driver === d.id);
  return (
    back() +
    heading('Perfil del conductor', esc(d.name), '', pill(d.active ? d.shift : 'Inactivo')) +
    `<div class="card" style="margin-top:14px">
      <div class="row">
        <div class="avatar">${initials(d.name)}</div>
        <div>
          <h3>${esc(d.name)}</h3>
          <div class="muted mono">${esc(d.phone)} · Zona ${esc(d.zone || 'Lima')}</div>
        </div>
      </div>
      <div class="detail-grid">
        <div><span>VEHÍCULO</span><strong class="mono">${vehicle(d.vehicle)?.plate || 'Sin asignar'}</strong></div>
        <div><span>PENDIENTES</span><strong>${ps.filter((p) => !terminal(p)).length}</strong></div>
      </div>
    </div>
    <div class="actions">
      ${btn('Editar perfil', 'edit-driver', d.id, 'outline', 'edit')}
      ${btn(d.active ? 'Desactivar' : 'Activar', 'toggle-driver', d.id, d.active ? 'danger' : 'secondary')}
    </div>
    ${stats(ps)}
    <div class="section-title"><h2>Entregas asignadas</h2></div>` +
    (ps.map(orderCard).join('') || empty('Sin asignaciones', 'Este conductor todavía no tiene pedidos.'))
  );
}

function incidentCard(i) {
  return `<div class="card clickable" role="button" tabindex="0" data-action="incident-detail" data-id="${i.id}">
    <div class="row">
      <div class="avatar amber">${icon('alert')}</div>
      <div class="grow">
        <h3>${esc(i.type)}</h3>
        <div class="muted">${esc(driver(i.driver)?.name || 'Conductor')} · ${i.time}</div>
      </div>
      ${icon('arrow')}
    </div>
    <p class="muted" style="margin:9px 0">${esc(i.description)}</p>
    <div class="row between">${pill(i.status)}<span class="hint">${i.order ? `Pedido #${i.order}` : 'Incidencia de ruta'}</span></div>
  </div>`;
}

function incidents() {
  let list = state.incidents.filter((i) => role === 'boss' || i.driver === driverId);
  if (filter !== 'Todos') list = list.filter((i) => i.status === filter);
  if (driverFilter) list = list.filter((i) => i.driver === Number(driverFilter));
  if (query) list = list.filter((i) => `${i.type} ${i.description}`.toLowerCase().includes(query.toLowerCase()));

  return (
    heading('Atención y seguimiento', 'Incidencias', '', btn('Reportar', 'new-incident', '', 'sm', 'plus')) +
    searchBox('Buscar tipo o descripción') +
    chips(['Todos', 'Abierta', 'En revisión', 'Resuelta']) +
    (role === 'boss'
      ? `<div class="filters"><select id="driver-filter" aria-label="Conductor">${driverOptions(driverFilter, 'Todos los conductores')}</select></div>`
      : '') +
    list.map(incidentCard).join('') +
    (list.length ? '' : empty('Sin incidencias', 'No hay incidencias para estos filtros.'))
  );
}

function incidentDetail(i) {
  if (!i) return back() + empty('Incidencia no encontrada', 'Vuelve a la lista.');
  return (
    back() +
    heading(`Incidencia #${i.id}`, esc(i.type), '', pill(i.status)) +
    `<div class="card" style="margin-top:14px">
      <p style="line-height:1.6;margin:0">${esc(i.description)}</p>
      <div class="detail-grid">
        <div><span>CONDUCTOR</span><strong>${esc(driver(i.driver)?.name || 'No indicado')}</strong></div>
        <div><span>HORA</span><strong class="mono">${i.time}</strong></div>
        <div><span>VEHÍCULO</span><strong class="mono">${vehicle(i.vehicle)?.plate || 'No indicado'}</strong></div>
        <div><span>PEDIDO</span><strong class="mono">${i.order ? '#' + i.order : 'Ruta general'}</strong></div>
      </div>
    </div>` +
    (role === 'boss' && i.status !== 'Resuelta'
      ? `<div class="actions">
          ${i.status === 'Abierta' ? btn('Tomar incidencia', 'take-incident', i.id, '', 'shield') : ''}
          ${btn('Añadir indicación', 'note-incident', i.id, 'outline')}
          ${btn('Resolver', 'resolve-incident', i.id, 'secondary', 'check')}
        </div>`
      : '') +
    (i.order ? `<div class="actions">${btn('Consultar pedido', 'order-detail', i.order, 'outline')}</div>` : '') +
    `<div class="section-title"><h2>Seguimiento</h2></div>` +
    (i.notes.length
      ? i.notes
          .map((n) => `<div class="card"><div class="muted small">${n.time} · ${esc(n.actor)}</div><p class="small" style="margin:6px 0 0">${esc(n.text)}</p></div>`)
          .join('')
      : '<div class="muted">Todavía no hay indicaciones registradas.</div>')
  );
}

function timeline(es) {
  return `<div class="timeline">${es
    .map(
      (e) =>
        `<div class="event">${
          e.order ? `<button type="button" class="text-btn" style="min-height:32px;padding:0" data-action="order-detail" data-id="${e.order}">Pedido #${e.order}</button>` : ''
        }<time class="mono">${dateLabel()} · ${e.time} · ${esc(e.actor)}</time><p>${esc(e.text)}</p></div>`
    )
    .join('')}</div>`;
}

function history() {
  let es = state.events;
  if (driverFilter) es = es.filter((e) => e.driver === Number(driverFilter));
  if (vehicleFilter) es = es.filter((e) => e.vehicle === Number(vehicleFilter));
  if (historyType !== 'Todos') es = es.filter((e) => e.kind === historyType);
  if (query) es = es.filter((e) => `${e.text} ${e.order || ''} ${e.actor}`.toLowerCase().includes(query.toLowerCase()));

  return (
    heading('Registro operativo', 'Historial', `${dateLabel()} · Bitácora de eventos`) +
    searchBox('Buscar pedido, acción o actor') +
    `<div class="filters">
      <select id="driver-filter" aria-label="Conductor">${driverOptions(driverFilter, 'Todos los conductores')}</select>
      <select id="vehicle-filter" aria-label="Vehículo">${vehicleOptions(vehicleFilter, 'Todos los vehículos')}</select>
      <select id="history-type" aria-label="Tipo de evento">${['Todos', 'Pedido', 'Incidencia', 'Ruta', 'Jornada', 'Vehículo', 'Conductor', 'Sistema']
        .map((t) => `<option ${historyType === t ? 'selected' : ''}>${t}</option>`)
        .join('')}</select>
    </div>` +
    (es.length ? timeline(es) : empty('Sin actividad', 'No hay eventos que coincidan con el filtro.'))
  );
}

function reportOrders() {
  if (period === 'Ayer') return [];
  return state.orders.filter(
    (p) => (!driverFilter || p.driver === Number(driverFilter)) && (!vehicleFilter || p.vehicle === Number(vehicleFilter))
  );
}

function reports() {
  const ps = reportOrders();
  const m = metrics(state, ps);
  const opt = computeFleetOptimization(state);
  const ds = state.drivers.filter((d) => !driverFilter || d.id === Number(driverFilter));

  const cashCollected = ps
    .filter((p) => p.codCollected && p.paymentMethod === 'Efectivo COD')
    .reduce((acc, p) => acc + Number(p.codAmount || 0), 0);
  const digitalCollected = ps
    .filter((p) => p.codCollected && p.paymentMethod === 'Yape / Plin COD')
    .reduce((acc, p) => acc + Number(p.codAmount || 0), 0);

  return (
    heading('Resultados diarios', 'Reportes', `${dateLabel()} · Cumplimiento, cuadre COD y CO2`) +
    `<div class="filters" style="margin-top:14px">
      <select id="period" aria-label="Periodo">${['Hoy', 'Ayer', 'Esta semana'].map((p) => `<option ${period === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <select id="driver-filter" aria-label="Conductor">${driverOptions(driverFilter, 'Todos los conductores')}</select>
      <select id="vehicle-filter" aria-label="Vehículo">${vehicleOptions(vehicleFilter, 'Todos los vehículos')}</select>
    </div>` +
    (period === 'Esta semana' ? `<p class="hint">Mostrando registros acumulados al ${dateLabel()}.</p>` : '') +
    stats(ps) +
    // Seccion Cuadre Contra Entrega COD
    `<div class="section-title"><h2>Cuadre contra entrega (COD)</h2><span class="mini-counter">${icon('wallet')} Soles</span></div>
    <div class="card">
      <div class="kpi-grid" style="margin-top:0">
        <div class="kpi-box accent"><span>RECAUDADO HOY</span><strong>${soles(m.codCollected)}</strong></div>
        <div class="kpi-box amber"><span>PENDIENTE DE COBRO</span><strong>${soles(m.codPending)}</strong></div>
        <div class="kpi-box"><span>EFECTIVO COD</span><strong>${soles(cashCollected)}</strong></div>
        <div class="kpi-box"><span>YAPE / PLIN COD</span><strong>${soles(digitalCollected)}</strong></div>
      </div>
      <div class="divider"></div>
      <div class="row between small">
        <span class="muted">Total COD asignado (sin cancelados)</span>
        <strong class="mono">${soles(m.codTotal)}</strong>
      </div>
    </div>` +
    // Seccion Sostenibilidad CO2 y CWS
    `<div class="section-title"><h2>Sostenibilidad y motor CWS</h2><span class="mini-counter">${icon('leaf')} CO2</span></div>
    <div class="card">
      <div class="row between">
        <h3>Impacto de optimización</h3>
        ${state.cwsApplied ? '<span class="pill">CWS aplicado</span>' : '<span class="pill amber">Listo para aplicar</span>'}
      </div>
      <div class="kpi-grid">
        <div class="kpi-box"><span>RUTA EMPÍRICA</span><strong>${opt.naiveKm} km</strong></div>
        <div class="kpi-box accent"><span>RUTA CWS</span><strong>${opt.optimizedKm} km</strong></div>
        <div class="kpi-box accent"><span>AHORRO DE DISTANCIA</span><strong>${opt.savedKm} km (${opt.savedPct}%)</strong></div>
        <div class="kpi-box accent"><span>CO2 EVITADO</span><strong>${opt.co2SavedKg} kg</strong></div>
      </div>
      <p class="hint" style="margin:10px 0 0">Ahorro estimado de ${opt.savedMinutes} minutos en recorrido urbano usando el factor 0.192 kg CO2/km.</p>
      ${!state.cwsApplied ? `<div class="actions">${btn('Aplicar optimización CWS', 'apply-cws', '', '', 'spark')}</div>` : ''}
    </div>` +
    // Progreso de entregas
    `<div class="section-title"><h2>Rendimiento de flota</h2></div>
    <div class="card">
      <div class="row between">
        <h3>Progreso de entregas</h3>
        <strong class="mono" style="color:var(--brand-primary)">${m.percent === null ? 'Sin datos' : m.percent + '%'}</strong>
      </div>
      <div class="progress"><i style="width:${m.percent || 0}%"></i></div>
      <div class="detail-grid">
        <div><span>A TIEMPO</span><strong>${m.onTime}</strong></div>
        <div><span>FUERA DE HORARIO</span><strong>${m.delivered - m.onTime}</strong></div>
        <div><span>ENTREGAS FALLIDAS</span><strong>${m.failed}</strong></div>
        <div><span>CANCELADOS</span><strong>${m.cancelled}</strong></div>
      </div>
    </div>
    <div class="card">
      <h3>Entregas por conductor</h3>
      <div class="report-bars">
        ${ds
          .map((d) => {
            const n = ps.filter((p) => p.driver === d.id && p.status === 'Entregado').length;
            return `<div class="bar-col"><b>${n}</b><i style="height:${Math.max(4, n * 20)}px"></i><span>${esc(d.name.split(' ')[0])}</span></div>`;
          })
          .join('')}
      </div>
    </div>
    <div class="card">
      <div class="report-row head"><span>CONDUCTOR</span><span>ASIG.</span><span>ENTREG.</span><span>%</span></div>
      ${ds
        .map((d) => {
          const dp = ps.filter((p) => p.driver === d.id);
          const mm = metrics(state, dp);
          return `<div class="report-row clickable" role="button" tabindex="0" data-action="report-driver" data-id="${d.id}">
            <span>${esc(d.name.split(' ')[0])}<br><span class="hint mono">${vehicle(d.vehicle)?.plate || 'Sin unidad'}</span></span>
            <span>${dp.filter((p) => p.status !== 'Cancelado').length}</span>
            <span>${mm.delivered}</span>
            <span>${mm.percent ?? '0'}${mm.percent === null ? '' : '%'}</span>
          </div>`;
        })
        .join('')}
    </div>`
  );
}

// Vista Repartidor (Dark Mode Nativo)
function route() {
  const d = own();
  const ps = myOrders();
  const m = metrics(state, ps);
  const current =
    ps.find((p) => ['En camino', 'En destino'].includes(p.status)) ||
    ps.find((p) => p.status === 'Asignado');
  const hasTraffic = driverHasDelayOrTraffic(state, d.id);

  let swipeMeta = null;
  if (current) {
    if (current.status === 'Asignado') {
      swipeMeta = {
        label: 'Desliza para iniciar entrega',
        fallback: 'Iniciar entrega (acceso directo)',
        action: 'start-order'
      };
    } else if (current.status === 'En camino') {
      swipeMeta = {
        label: 'Desliza para marcar llegada',
        fallback: 'Marcar llegada (acceso directo)',
        action: 'arrive'
      };
    } else if (current.status === 'En destino') {
      swipeMeta = {
        label: 'Desliza para confirmar entrega',
        fallback: 'Confirmar entrega (acceso directo)',
        action: 'deliver'
      };
    }
  }

  const gmapsUrl = current ? `https://www.google.com/maps/search/?api=1&query=${current.lat},${current.lng}` : '#';
  const wazeUrl = current ? `https://waze.com/ul?ll=${current.lat},${current.lng}&navigate=yes` : '#';

  return (
    heading(
      'Modo conductor · Alto contraste',
      'Mi ruta',
      `${esc(d.name)} · ${vehicle(d.vehicle)?.plate || 'Sin vehículo'} · ${esc(d.zone || 'Lima')}`
    ) +
    `<div class="card" style="margin-top:14px">
      <div class="row between">
        <h3>${m.delivered} entregas completadas</h3>
        <span class="mini-counter">${m.percent ?? 0}%</span>
      </div>
      <div class="progress"><i style="width:${m.percent || 0}%"></i></div>
    </div>` +
    (d.shift !== 'En curso'
      ? `<div class="notice">Tu jornada está ${d.shift.toLowerCase()}. Iníciala desde Mi jornada para comenzar entregas.</div>`
      : '') +
    (hasTraffic || d.alternative
      ? `<div class="notice ${d.alternative ? 'teal' : ''}">
          <div class="row">
            <div class="grow">
              <b>${d.alternative ? 'Desvío DVRP activo' : 'Tráfico detectado en tu corredor'}</b><br>
              <span class="small">${
                d.alternative
                  ? 'Ruta alternativa activa para evitar congestión y ganar 8 minutos.'
                  : 'Congestión reportada en ruta. Hay un desvío de 8 minutos menos.'
              }</span>
            </div>
            <button type="button" class="text-btn" data-action="alternative">Ver desvío ${icon('arrow')}</button>
          </div>
        </div>`
      : '') +
    mapBlock('driver', false) +
    (current
      ? `<div class="card">
          <div class="row between">
            <span class="eyebrow" style="margin:0">${current.status === 'Asignado' ? 'PRÓXIMA PARADA' : 'PARADA ACTUAL'}</span>
            ${pill(current.status)}
          </div>
          <h2 style="margin-top:8px">Pedido #${current.id} · ${esc(current.client)}</h2>
          <div class="muted" style="margin-top:4px">${esc(current.address)}</div>
          <div class="hint" style="margin-top:4px">${esc(current.informalHint || current.reference)}</div>
          <div class="tag-row">
            <span class="zone-tag sjl">${esc(current.zone || 'Lima')}</span>
            <span class="zone-tag mono">${current.packages} pq · ${d.alternative ? '12' : '18'} min</span>
          </div>
          ${
            current.codAmount > 0
              ? `<div class="cod-banner">
                  <div>
                    <div class="small" style="font-weight:700">COBRO CONTRA ENTREGA</div>
                    <div class="small">${esc(current.paymentMethod)}</div>
                  </div>
                  <strong>${soles(current.codAmount)}</strong>
                </div>`
              : `<div class="notice teal" style="margin-bottom:0">Pedido pagado online. No requiere cobro al entregar.</div>`
          }
          <div class="nav-links">
            <a class="ext-btn" href="${gmapsUrl}" target="_blank" rel="noopener noreferrer">${icon('navigation')}Google Maps</a>
            <a class="ext-btn" href="${wazeUrl}" target="_blank" rel="noopener noreferrer">${icon('external')}Waze</a>
          </div>
          ${
            swipeMeta
              ? `<div class="swipe-wrap">
                  <div class="swipe-track" data-swipe-action="${swipeMeta.action}" data-swipe-id="${current.id}" role="group" aria-label="${esc(swipeMeta.label)}">
                    <div class="swipe-fill"></div>
                    <div class="swipe-thumb" aria-hidden="true">${icon('chevronsRight')}</div>
                    <span class="swipe-label">${esc(swipeMeta.label)}</span>
                  </div>
                  <button type="button" class="swipe-fallback" data-action="${swipeMeta.action}" data-id="${current.id}">
                    ${icon('check')} ${esc(swipeMeta.fallback)}
                  </button>
                </div>`
              : ''
          }
          <div class="actions">
            ${btn('Ver detalle del pedido', 'order-detail', current.id, 'outline')}
          </div>
        </div>`
      : empty(
          ps.length ? 'Ruta completada' : 'Sin entregas asignadas',
          ps.length ? 'Consulta el resumen en Mi jornada.' : 'Espera nuevas asignaciones del jefe.'
        )) +
    `<div class="actions">${btn('Reportar incidencia', 'new-incident', '', 'secondary', 'alert')}</div>`
  );
}

function shiftPage() {
  const d = own();
  const ps = myOrders();
  const m = metrics(state, ps);
  return (
    heading('Actividad del día', 'Mi jornada', esc(d.name)) +
    `<div class="shift-hero">
      <div class="eyebrow mono">${dateLabel()} · ${clock(state)}</div>
      <h2>${d.shift}</h2>
      <div class="muted mono">${vehicle(d.vehicle)?.plate || 'Sin vehículo'} · ${m.delivered} entregas · COD ${soles(m.codCollected)}</div>
      ${d.shift === 'En curso' ? btn('Finalizar jornada', 'end-shift', '', '', 'flag') : btn('Iniciar jornada', 'start-shift', '', '', 'play')}
    </div>` +
    stats(ps) +
    `<div class="section-title"><h2>Resumen de cobros y entregas</h2></div>
    <div class="card">
      <div class="row between"><span>Recaudado COD hoy</span><b class="mono">${soles(m.codCollected)}</b></div>
      <div class="divider"></div>
      <div class="row between"><span>Pendiente COD</span><b class="mono">${soles(m.codPending)}</b></div>
      <div class="divider"></div>
      <div class="row between"><span>Entregas a tiempo</span><b>${m.onTime}</b></div>
      <div class="divider"></div>
      <div class="row between"><span>Incidencias registradas</span><b>${state.incidents.filter((i) => i.driver === driverId).length}</b></div>
    </div>
    <div class="section-title"><h2>Actividad reciente</h2></div>` +
    (timeline(state.events.filter((e) => e.driver === driverId).slice(0, 8)) || '<p class="muted">Sin actividad registrada.</p>')
  );
}

// Vista WebTracker Cliente Final (3.er vertice)
function clientWebTracker() {
  const p =
    order(clientOrderId) ||
    state.orders.find((o) => o.status === 'En camino') ||
    state.orders[0];
  const d = driver(p.driver) || state.drivers[0];
  const v = vehicle(p.vehicle) || state.vehicles[0];
  const wa = buildWhatsAppNotification(p, d, v);
  const trackingLink = `${CLOUD_API_BASE}/#track/${encodeURIComponent(p.trackingCode || 'LT-' + p.id)}`;

  const stepIndex =
    p.status === 'Entregado'
      ? 4
      : p.status === 'En destino'
        ? 3
        : p.status === 'En camino'
          ? 2
          : 1;

  const etaDisplay = p.status === 'Entregado' ? 'Entregado' : wa.eta;
  const sampleOrders = [1048, 1052, 1050].map((id) => order(id)).filter(Boolean);
  if (!sampleOrders.some((x) => x.id === p.id)) sampleOrders.unshift(p);

  const orderEvents = state.events.filter((e) => e.order === p.id);

  return (
    heading('Seguimiento en vivo sin instalar app', 'WebTracker Cliente', `Pedido ${esc(p.trackingCode || 'LT-' + p.id)} · ${esc(p.zone)}`) +
    `<div class="chips" style="margin-top:10px">
      ${sampleOrders
        .map(
          (o) =>
            `<button type="button" class="chip ${o.id === p.id ? 'active' : ''}" data-action="open-client" data-id="${o.id}">#${o.id} ${esc(o.client.split(' ')[0])}${o.addressVerified === false ? ' (SJL)' : ''}</button>`
        )
        .join('')}
    </div>` +
    // Vista previa de enlace compartible (WhatsApp Bot en construccion)
    `<div class="wa-card" aria-label="Vista previa de enlace compartible">
      <div class="wa-head">
        <span class="row" style="gap:6px">${icon('message')} WhatsApp Bot · Próximamente</span>
        <span class="soon-pill">En construcción</span>
      </div>
      <div class="wa-bubble">
        Mensaje manual sugerido para ${esc(p.client)}: tu pedido #${p.id} está en ruta con ${esc(d.name)} (Placa ${esc(v.plate)}). Llegada estimada: ${esc(etaDisplay)}. Enlace público de seguimiento:
        <span class="wa-link">${trackingLink}</span>
      </div>
    </div>` +
    // Mapa claro de Lima en vivo
    mapBlock('client', false) +
    // ETA grande y linea de progreso
    `<div class="eta-hero">
      <div>
        <div class="eyebrow" style="margin:0">LLEGADA ESTIMADA</div>
        <div class="eta-big">${esc(etaDisplay)}</div>
        <div class="hint" style="margin-top:4px">Ventana ${esc(p.start)} a ${esc(p.end)} · ${esc(p.address)}</div>
      </div>
      ${pill(p.status)}
    </div>
    <div class="step-strip">
      ${['Recibido', 'En camino', 'En destino', 'Entregado']
        .map((label, idx) => `<div class="step-dot ${idx + 1 <= stepIndex ? 'done' : ''}"><i></i>${label}</div>`)
        .join('')}
    </div>` +
    // Confirmacion de ubicacion informal SJL
    (p.addressVerified === false && !terminal(p)
      ? `<div class="alert-banner">
          <div>${icon('pin')}</div>
          <div class="grow">
            <b>Tu dirección en SJL necesita confirmación de pin</b>
            ${esc(p.informalHint || 'Ayuda al repartidor confirmando tu ubicación exacta.')}
          </div>
        </div>
        <div class="actions" style="margin-top:0;margin-bottom:12px">
          ${btn('Confirmar mi ubicación exacta', 'verify-whatsapp', p.id, 'whatsapp full', 'pin')}
        </div>`
      : `<div class="notice teal">Ubicación GPS verificada en ${esc(p.zone)}. El repartidor tiene el punto exacto de llegada.</div>`) +
    // Ficha de seguridad ciudadana
    `<div class="security-card">
      <div class="row between" style="margin-bottom:10px">
        <span class="eyebrow" style="margin:0">FICHA DE SEGURIDAD CIUDADANA</span>
        <span class="pill">${icon('shieldCheck')} Verificado</span>
      </div>
      <div class="row">
        <div class="avatar">${initials(d.name)}</div>
        <div class="grow">
          <h3>${esc(d.name)}</h3>
          <div class="muted">Calificación ${driverRating(d)} / 5.0 · ${esc(v.type)}</div>
        </div>
        <span class="plate-badge">${esc(v.plate)}</span>
      </div>
      <div class="actions" style="margin-top:12px">
        <a class="btn sm outline full" href="tel:${esc(d.phone.replace(/\s+/g, ''))}">${icon('phone')}Llamar al repartidor</a>
      </div>
    </div>` +
    // Detalle contra entrega
    `<div class="card">
      <div class="row between">
        <div>
          <div class="eyebrow" style="margin:0">DETALLE DE PAGO</div>
          <h3 style="margin-top:4px">${esc(p.paymentMethod)}</h3>
        </div>
        <strong class="mono" style="font-size:20px;color:var(--brand-primary)">${p.codAmount > 0 ? soles(p.codAmount) : 'S/ 0.00'}</strong>
      </div>
      <p class="hint" style="margin:8px 0 0">${
        p.codAmount > 0
          ? p.codCollected
            ? 'Cobro confirmado al momento de la entrega.'
            : 'Prepara el monto exacto o tu app Yape / Plin al recibir el pedido.'
          : 'Tu pedido ya figura pagado online. Solo presenta tu nombre al recibir.'
      }</p>
    </div>` +
    `<div class="section-title"><h2>Historial del envío</h2></div>` +
    (orderEvents.length
      ? timeline(orderEvents)
      : `<div class="timeline">
          <div class="event"><time class="mono">${dateLabel()} · 09:00</time><p>Pedido despachado desde Almacén Central MYPE SJL.</p></div>
          <div class="event"><time class="mono">${dateLabel()} · ${clock(state)}</time><p>Unidad ${esc(v.plate)} en camino hacia ${esc(p.zone)}.</p></div>
        </div>`)
  );
}

// Modals & Forms
let lastFocus = null;
let dirty = false;
let discarded = null;

function showSheet(name, html, formType = null, id = '') {
  lastFocus = document.activeElement;
  modal = { type: formType, id };
  dirty = false;
  $('#overlay').innerHTML = `<div class="sheet-backdrop">
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(name)}">
      <div class="sheet-grabber" aria-hidden="true"></div>
      <div class="sheet-header">
        <h2>${name}</h2>
        <button type="button" class="icon-btn" aria-label="Cerrar" data-action="close">${icon('close')}</button>
      </div>
      ${
        formType
          ? `<form id="sheet-form">${html}<div id="form-error" role="alert"></div><div class="actions">${btn('Guardar', 'submit-form', '', 'full')}</div></form>`
          : html
      }
    </section>
  </div>`;
  setTimeout(() => $('#overlay input, #overlay select, #overlay button')?.focus(), 20);
}

function closeSheet(force = false) {
  if (dirty && !force) {
    showDiscard();
    return;
  }
  $('#overlay').innerHTML = '';
  modal = null;
  dirty = false;
  lastFocus?.focus?.();
}

function showDiscard() {
  const content = $('#overlay').firstElementChild;
  const prev = modal;
  discarded = { content, prev };
  dirty = false;
  showSheet(
    '¿Descartar los cambios?',
    `<p class="muted">Los datos que escribiste todavía no se guardaron.</p>
    <div class="actions">
      ${btn('Seguir editando', 'keep-edit', '', 'outline')}
      ${btn('Descartar', 'discard', '', 'danger')}
    </div>`
  );
}

const field = (labelText, name, value = '', type = 'text', extra = '') =>
  `<label for="f-${name}">${labelText}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
const selectField = (labelText, name, options) =>
  `<label for="f-${name}">${labelText}</label><select id="f-${name}" name="${name}">${options}</select>`;
const textField = (labelText, name, value = '') =>
  `<label for="f-${name}">${labelText}</label><textarea id="f-${name}" name="${name}">${esc(value)}</textarea>`;

function orderForm(id) {
  const p = order(id) || {
    client: '',
    address: '',
    phone: '',
    reference: '',
    packages: 1,
    start: '10:00',
    end: '12:30',
    priority: 'Normal',
    zone: 'SJL',
    paymentMethod: 'Efectivo COD',
    codAmount: 75,
    addressVerified: true,
    notes: '',
    point: 5
  };

  showSheet(
    id ? 'Editar pedido' : 'Nuevo pedido',
    `${field('Cliente *', 'client', p.client, 'text', 'required maxlength="80"')}
    ${selectField(
      'Dirección de referencia en Lima',
      'point',
      LIMA_LOCATIONS.map(
        (loc, i) => `<option value="${i}" ${Number(p.point) === i ? 'selected' : ''}>[${loc.zone}] ${esc(loc.address)}</option>`
      ).join('')
    )}
    ${field('Dirección exacta *', 'address', p.address || LIMA_LOCATIONS[p.point || 5].address, 'text', 'required maxlength="150"')}
    <div class="grid">
      <div>${selectField('Zona', 'zone', ['SJL', 'Lima Moderna'].map((z) => `<option ${p.zone === z ? 'selected' : ''}>${z}</option>`).join(''))}</div>
      <div>${selectField('Prioridad', 'priority', ['Normal', 'Alta'].map((t) => `<option ${p.priority === t ? 'selected' : ''}>${t}</option>`).join(''))}</div>
    </div>
    <div class="grid">
      <div>${selectField('Pago', 'paymentMethod', ['Efectivo COD', 'Yape / Plin COD', 'Pagado online'].map((m) => `<option ${p.paymentMethod === m ? 'selected' : ''}>${m}</option>`).join(''))}</div>
      <div>${field('Monto COD (S/)', 'codAmount', p.codAmount ?? 0, 'number', 'inputmode="decimal" min="0" step="0.5"')}</div>
    </div>
    <div class="grid">
      <div>${field('Paquetes *', 'packages', p.packages, 'number', 'inputmode="numeric" required min="1" max="100" step="1"')}</div>
      <div>${field('Teléfono', 'phone', p.phone, 'tel', 'maxlength="25"')}</div>
    </div>
    <div class="grid">
      <div>${field('Desde *', 'start', p.start, 'time', 'required')}</div>
      <div>${field('Hasta *', 'end', p.end, 'time', 'required')}</div>
    </div>
    <label class="check"><input name="informal" type="checkbox" ${p.addressVerified === false ? 'checked' : ''}>Dirección informal sin numeración (requiere confirmación de pin GPS)</label>
    ${field('Referencia', 'reference', p.reference, 'text', 'maxlength="150"')}
    ${textField('Observaciones', 'notes', p.notes)}`,
    'order',
    id
  );
}

function assignForm(id) {
  const p = order(id);
  showSheet(
    'Asignar conductor',
    `<p class="muted">Pedido #${p.id} (${esc(p.zone)}) · ${p.packages} paquetes. Se valida la capacidad de la unidad.</p>
    ${state.drivers
      .filter((d) => d.active)
      .map((d) => {
        const v = vehicle(d.vehicle);
        const n = state.orders.filter((x) => x.driver === d.id && ACTIVE.includes(x.status)).length;
        return `<div class="card"><div class="row between"><div><b>${esc(d.name)}</b><div class="muted mono">${v?.plate || 'Sin unidad'} · ${esc(d.zone || 'Lima')} · ${n} activos</div></div>${pill(v?.operational ? 'Operativo' : 'No disponible')}</div></div>`;
      })
      .join('')}
    ${selectField('Conductor', 'driver', driverOptions(p.driver))}`,
    'assign',
    id
  );
}

function incidentForm(orderId = '') {
  const d = role === 'driver' ? driverId : order(orderId)?.driver || 1;
  showSheet(
    'Reportar incidencia',
    `<p class="muted">El reporte se registra de inmediato en el panel del jefe y recalcula alertas de ruta.</p>
    ${
      role === 'boss'
        ? selectField('Conductor', 'driver', driverOptions(d))
        : `<input type="hidden" name="driver" value="${d}"><div class="notice teal">${esc(driver(d)?.name)}</div>`
    }
    ${selectField(
      'Tipo',
      'type',
      ['Tráfico intenso', 'Accidente o bloqueo vial', 'Avería del vehículo', 'Cliente ausente', 'Dirección incorrecta', 'Problema con el paquete', 'Otro']
        .map((n) => `<option>${n}</option>`)
        .join('')
    )}
    ${selectField('Pedido relacionado (opcional)', 'order', incidentOrderOptions(d, orderId))}
    ${textField('¿Qué ocurrió? *', 'description')}`,
    'incident'
  );
}

function incidentOrderOptions(d, id = '') {
  return (
    '<option value="">Incidencia general de ruta</option>' +
    state.orders
      .filter((p) => p.driver === Number(d))
      .map((p) => `<option value="${p.id}" ${Number(id) === p.id ? 'selected' : ''}>#${p.id} · ${esc(p.client)}</option>`)
      .join('')
  );
}

function vehicleForm(id) {
  const v = vehicle(id) || { plate: '', type: 'Van', capacity: 20 };
  showSheet(
    id ? 'Editar vehículo' : 'Registrar vehículo',
    field('Placa *', 'plate', v.plate, 'text', 'required maxlength="12" autocapitalize="characters"') +
      selectField('Tipo', 'type', ['Van', 'Furgón', 'Camioneta', 'Moto'].map((t) => `<option ${v.type === t ? 'selected' : ''}>${t}</option>`).join('')) +
      field('Capacidad en paquetes *', 'capacity', v.capacity, 'number', 'inputmode="numeric" required min="1" max="500" step="1"'),
    'vehicle',
    id
  );
}

function driverForm(id) {
  const d = driver(id) || { name: '', phone: '', vehicle: null, zone: 'SJL' };
  showSheet(
    id ? 'Editar conductor' : 'Registrar conductor',
    field('Nombre completo *', 'name', d.name, 'text', 'required maxlength="80"') +
      field('Teléfono', 'phone', d.phone, 'tel', 'maxlength="25"') +
      selectField('Zona principal', 'zone', ['SJL', 'Lima Moderna'].map((z) => `<option ${d.zone === z ? 'selected' : ''}>${z}</option>`).join('')) +
      selectField('Vehículo', 'vehicle', vehicleOptions(d.vehicle, 'Sin vehículo')) +
      '<p class="hint">Cada vehículo puede tener un solo conductor activo.</p>',
    'driver',
    id
  );
}

function reasonForm(name, type, id, labelText = 'Motivo *') {
  showSheet(name, textField(labelText, 'reason'), 'reason-' + type, id);
}

function confirmSheet(name, text, actionName, id = '') {
  showSheet(
    name,
    `<p class="muted">${text}</p>
    <div class="actions">
      ${btn('Volver', 'close', '', 'outline')}
      ${btn('Confirmar', actionName, id)}
    </div>`
  );
}

function alternativeSheet() {
  const d = own();
  showSheet(
    'Desvío DVRP sugerido',
    `<div class="eyebrow">REPLANIFICACIÓN DINÁMICA</div>
    <p class="muted">Congestión detectada en tu corredor actual. Se conserva el orden de entregas pendientes.</p>
    <div class="route-choice">
      <span class="muted">Ruta principal</span>
      <b>20 min · 3.2 km</b>
      <span class="pill amber">Tráfico intenso</span>
    </div>
    <div class="route-choice recommended">
      <span class="muted">Corredor alternativo DVRP</span>
      <b>12 min · 3.6 km</b>
      <span class="pill">8 min menos</span>
      <p class="hint" style="margin:8px 0 0">Evita el tramo congestionado y mantiene la ventana horaria del cliente.</p>
    </div>
    <div class="actions">${btn(d.alternative ? 'Desvío ya activo' : 'Activar desvío DVRP', 'use-alternative', '', '', 'route')}</div>
    <div class="actions">${btn('Mantener ruta original', 'keep-route', '', 'outline')}</div>`
  );
}

function menu() {
  const dark = isDarkTheme();
  showSheet(
    'Ajustes',
    `<div class="ios-group">
      <button type="button" class="ios-row" role="switch" aria-checked="${dark}" data-action="toggle-dark-mode">
        <span class="ios-row-left">
          <span class="ios-row-icon indigo">${icon('moon')}</span>
          <span>
            <span class="ios-row-title">Modo oscuro</span>
            <span class="ios-row-sub">${dark ? 'Alto contraste activado' : 'Fondo claro predeterminado'}</span>
          </span>
        </span>
        <span class="ios-switch ${dark ? 'on' : ''}" aria-hidden="true"><span class="ios-switch-knob"></span></span>
      </button>
      <button type="button" class="ios-row" data-action="switch-view">
        <span class="ios-row-left">
          <span class="ios-row-icon blue">${icon('user')}</span>
          <span class="ios-row-title">Perfil activo</span>
        </span>
        <span class="ios-row-right"><span>${esc(roleBadgeLabel())}</span>${icon('chevronRight')}</span>
      </button>
    </div>
    <div class="ios-group">
      <button type="button" class="ios-row" data-action="advance-clock">
        <span class="ios-row-left">
          <span class="ios-row-icon orange">${icon('clock')}</span>
          <span>
            <span class="ios-row-title">Simular +15 min</span>
            <span class="ios-row-sub">Probar alertas de retraso</span>
          </span>
        </span>
        <span class="ios-row-right mono">${clock(state)}</span>
      </button>
      <button type="button" class="ios-row" data-action="about">
        <span class="ios-row-left">
          <span class="ios-row-icon gray">${icon('info')}</span>
          <span class="ios-row-title">Acerca de LogiTrack</span>
        </span>
        <span class="ios-row-right"><span>v2.0</span>${icon('chevronRight')}</span>
      </button>
    </div>
    <div class="ios-group">
      <button type="button" class="ios-row destructive" data-action="reset-demo">Reiniciar jornada</button>
    </div>`
  );
}

function viewPicker() {
  showSheet(
    'Cambiar perfil',
    `<p class="muted" style="margin-top:0">Los datos permanecen sincronizados entre los tres perfiles.</p>
    <div class="ios-group">
      <button type="button" class="ios-row" data-action="choose-boss">
        <span class="ios-row-left">
          <span class="ios-row-icon blue">${icon('shield')}</span>
          <span>
            <span class="ios-row-title">Jefe de operaciones</span>
            <span class="ios-row-sub">Torre móvil, rutas CWS y cuadre COD</span>
          </span>
        </span>
        <span class="ios-row-right">${icon('chevronRight')}</span>
      </button>
      <button type="button" class="ios-row" data-action="open-client" data-id="${clientOrderId}">
        <span class="ios-row-left">
          <span class="ios-row-icon green">${icon('eye')}</span>
          <span>
            <span class="ios-row-title">WebTracker Cliente</span>
            <span class="ios-row-sub">Mapa en vivo y ficha de seguridad (WhatsApp próximamente)</span>
          </span>
        </span>
        <span class="ios-row-right">${icon('chevronRight')}</span>
      </button>
    </div>
    <div class="eyebrow" style="margin-left:4px">Repartidores en ruta</div>
    <div class="ios-group">
      ${state.drivers
        .filter((d) => d.active)
        .map((d) => {
          const alert = driverHasDelayOrTraffic(state, d.id);
          return `<button type="button" class="ios-row" data-action="choose-driver" data-id="${d.id}">
            <span class="ios-row-left">
              <div class="avatar ${alert ? 'amber' : ''}" style="width:32px;height:32px;font-size:12px">${initials(d.name)}</div>
              <span>
                <span class="ios-row-title">${esc(d.name)}</span>
                <span class="ios-row-sub">${vehicle(d.vehicle)?.plate || 'Sin unidad'} · ${esc(d.zone || 'Lima')}${alert ? ' · Tráfico' : ''}</span>
              </span>
            </span>
            <span class="ios-row-right">${icon('chevronRight')}</span>
          </button>`;
        })
        .join('')}
    </div>`
  );
}

function commit(message) {
  save();
  closeSheet(true);
  render();
  if (message) toast(message);
}

function checkLink(dId, vId) {
  const d = driver(dId);
  if (d && Number(d.vehicle) !== Number(vId) && state.orders.some((p) => p.driver === d.id && ACTIVE.includes(p.status))) {
    throw Error('Resuelve las asignaciones del conductor antes de cambiar su vehículo.');
  }
  if (vId) {
    const v = vehicle(vId);
    if (!v?.operational || v.archived) throw Error('Selecciona un vehículo operativo.');
    if (state.drivers.some((x) => x.active && x.vehicle === Number(vId) && x.id !== Number(dId))) {
      throw Error('Ese vehículo ya tiene un conductor activo.');
    }
  }
}

function submitForm() {
  const form = $('#sheet-form');
  if (!form || !form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form));
  try {
    switch (modal.type) {
      case 'order': {
        const loc = LIMA_LOCATIONS[Number(data.point) % LIMA_LOCATIONS.length] || LIMA_LOCATIONS[5];
        const addressVerified = data.informal !== 'on';
        const codAmount = data.paymentMethod === 'Pagado online' ? 0 : Number(data.codAmount || 0);
        if (modal.id) {
          const p = order(modal.id);
          if (!['Pendiente de asignación', 'Asignado'].includes(p.status)) {
            throw Error('Este pedido ya no se puede editar.');
          }
          const sandbox = seed();
          sandbox.orders = [];
          const valid = createOrder(sandbox, { ...data, addressVerified, codAmount });
          const v = vehicle(p.vehicle);
          if (v) {
            const load = state.orders
              .filter((x) => x.id !== p.id && x.vehicle === v.id && ACTIVE.includes(x.status))
              .reduce((a, x) => a + x.packages, 0);
            if (load + valid.packages > v.capacity) throw Error('La nueva cantidad supera la capacidad del vehículo.');
          }
          Object.assign(p, data, {
            packages: valid.packages,
            point: valid.point,
            zone: data.zone || loc.zone,
            lat: loc.lat,
            lng: loc.lng,
            codAmount,
            addressVerified
          });
          event(state, `Pedido #${p.id} actualizado`, { order: p.id, driver: p.driver, vehicle: p.vehicle });
        } else {
          const p = createOrder(state, {
            ...data,
            lat: loc.lat,
            lng: loc.lng,
            zone: data.zone || loc.zone,
            codAmount,
            addressVerified,
            informalHint: addressVerified ? '' : loc.informalHint || 'Referencia informal en SJL por confirmar'
          });
          detail = { type: 'order', id: p.id };
        }
        break;
      }
      case 'assign':
        assign(state, modal.id, data.driver);
        break;
      case 'deliver':
        transition(state, modal.id, 'Entregado', {
          recipient: data.recipient,
          evidence: data.evidence === 'on',
          codCollected: data.codCollected === 'on',
          paymentMethod: data.paymentMethod
        });
        break;
      case 'reason-fail': {
        transition(state, modal.id, 'Entrega fallida', { reason: data.reason });
        const p = order(modal.id);
        addIncident(state, {
          driver: p.driver,
          order: p.id,
          type: data.reason === 'Cliente ausente' ? 'Cliente ausente' : 'Otro',
          description: `Entrega fallida: ${data.reason}`
        });
        break;
      }
      case 'reason-cancel':
        transition(state, modal.id, 'Cancelado', { reason: data.reason });
        break;
      case 'incident':
        addIncident(state, data);
        break;
      case 'note':
      case 'resolve': {
        if (!data.reason?.trim()) throw Error('Escribe una nota para continuar.');
        const inc = state.incidents.find((x) => x.id === Number(modal.id));
        inc.notes.push({ time: clock(state), actor: 'Jefe', text: data.reason });
        if (modal.type === 'resolve') inc.status = 'Resuelta';
        event(state, `Incidencia #${inc.id}: ${modal.type === 'resolve' ? 'Resuelta' : 'Indicación añadida'}`, {
          kind: 'Incidencia',
          driver: inc.driver,
          vehicle: inc.vehicle,
          order: inc.order
        });
        break;
      }
      case 'vehicle': {
        const plate = data.plate.trim().toUpperCase();
        if (!/^[A-Z0-9 -]{3,12}$/.test(plate)) throw Error('Usa una placa de 3 a 12 letras, números o guiones.');
        if (state.vehicles.some((v) => v.plate === plate && v.id !== Number(modal.id))) {
          throw Error('Esa placa ya está registrada.');
        }
        const cap = Number(data.capacity);
        if (!Number.isInteger(cap) || cap < 1) throw Error('La capacidad debe ser un entero mayor que cero.');
        if (modal.id) {
          const v = vehicle(modal.id);
          const load = state.orders
            .filter((p) => p.vehicle === v.id && ACTIVE.includes(p.status))
            .reduce((a, p) => a + p.packages, 0);
          if (cap < load) throw Error('La capacidad no puede ser inferior a la carga asignada.');
          Object.assign(v, { plate, type: data.type, capacity: cap });
        } else {
          state.vehicles.push({
            id: Math.max(0, ...state.vehicles.map((v) => v.id)) + 1,
            plate,
            type: data.type,
            capacity: cap,
            operational: true,
            archived: false,
            signal: true,
            stopped: false
          });
        }
        event(state, `Vehículo ${plate} ${modal.id ? 'actualizado' : 'registrado'}`, {
          kind: 'Vehículo',
          vehicle: modal.id ? Number(modal.id) : state.vehicles.at(-1).id
        });
        break;
      }
      case 'driver': {
        if (!data.name.trim()) throw Error('Escribe el nombre del conductor.');
        const id = Number(modal.id) || Math.max(0, ...state.drivers.map((d) => d.id)) + 1;
        const vId = Number(data.vehicle) || null;
        checkLink(id, vId);
        if (modal.id) {
          Object.assign(driver(id), { name: data.name.trim(), phone: data.phone, vehicle: vId, zone: data.zone || 'SJL' });
        } else {
          state.drivers.push({
            id,
            name: data.name.trim(),
            phone: data.phone,
            vehicle: vId,
            zone: data.zone || 'SJL',
            rating: '4.9',
            active: true,
            shift: 'No iniciada',
            alternative: false
          });
        }
        event(state, `Conductor ${data.name} ${modal.id ? 'actualizado' : 'registrado'}`, {
          kind: 'Conductor',
          driver: id,
          vehicle: vId
        });
        break;
      }
      case 'link': {
        const d = driver(data.driver);
        const v = vehicle(modal.id);
        if (!d?.active) throw Error('Selecciona un conductor activo.');
        checkLink(d.id, v.id);
        if (state.orders.some((p) => p.vehicle === v.id && ACTIVE.includes(p.status) && p.driver !== d.id)) {
          throw Error('El vehículo tiene pedidos pendientes de otro conductor.');
        }
        d.vehicle = v.id;
        event(state, `${v.plate} asignado a ${d.name}`, { kind: 'Vehículo', driver: d.id, vehicle: v.id });
        break;
      }
      default:
        throw Error('Acción no disponible.');
    }
    commit('Cambios guardados');
  } catch (err) {
    $('#form-error').innerHTML = `<div class="error">${esc(err.message)}</div>`;
  }
}

function openDeliverSheet(id) {
  const p = order(id);
  if (!p) return;
  const hasCod = Number(p.codAmount) > 0;
  showSheet(
    'Confirmar entrega',
    `<div class="notice teal">Pedido #${p.id} · ${esc(p.client)}</div>
    ${field('Nombre de quien recibe *', 'recipient', '', 'text', 'required maxlength="80"')}
    ${
      hasCod
        ? `<div class="card" style="margin-top:12px">
            <div class="eyebrow" style="margin:0">COBRO CONTRA ENTREGA (COD)</div>
            <div class="row between" style="margin-top:6px">
              <span>Monto a recaudar</span>
              <strong class="mono" style="font-size:18px;color:var(--brand-primary)">${soles(p.codAmount)}</strong>
            </div>
            ${selectField(
              'Medio de cobro',
              'paymentMethod',
              ['Efectivo COD', 'Yape / Plin COD']
                .map((m) => `<option ${p.paymentMethod === m ? 'selected' : ''}>${m}</option>`)
                .join('')
            )}
            <label class="check"><input name="codCollected" type="checkbox" checked>Confirmo cobro recibido (${soles(p.codAmount)})</label>
          </div>`
        : '<div class="hint" style="margin-top:8px">Pedido pagado online. No requiere cobro adicional.</div>'
    }
    <label class="check"><input name="evidence" type="checkbox" checked>Adjuntar constancia de entrega</label>`,
    'deliver',
    id
  );
}

async function action(a, id) {
  try {
    switch (a) {
      case 'nav':
        navigate(id);
        break;
      case 'back':
        detail = null;
        render();
        break;
      case 'menu':
        menu();
        break;
      case 'toggle-dark-mode': {
        darkPref = isDarkTheme() ? 'light' : 'dark';
        try {
          localStorage.setItem('logitrack-theme', darkPref);
        } catch {
          // Sin bloqueo si no hay almacenamiento
        }
        render();
        menu();
        break;
      }
      case 'close':
        closeSheet();
        break;
      case 'switch-view':
        viewPicker();
        break;
      case 'choose-boss':
        role = 'boss';
        closeSheet(true);
        navigate('home');
        break;
      case 'choose-driver':
        role = 'driver';
        driverId = Number(id) || 1;
        selected = driverId;
        closeSheet(true);
        navigate('route');
        break;
      case 'open-client':
        role = 'client';
        if (id) clientOrderId = Number(id);
        closeSheet(true);
        detail = null;
        page = 'client';
        render();
        window.scrollTo(0, 0);
        break;
      case 'filter':
        filter = id;
        render();
        break;
      case 'filter-unverified':
        role = 'boss';
        page = 'orders';
        detail = null;
        filter = 'Sin validar';
        render();
        window.scrollTo(0, 0);
        break;
      case 'stat':
        page = 'orders';
        detail = null;
        filter = id;
        render();
        break;
      case 'order-detail':
        closeSheet(true);
        openDetail('order', id);
        break;
      case 'driver-detail':
        openDetail('driver', id);
        break;
      case 'vehicle-detail':
        openDetail('vehicle', id);
        break;
      case 'incident-detail':
        openDetail('incident', id);
        break;
      case 'select-driver':
        if (role === 'boss') {
          selected = Number(id);
          render();
        }
        break;
      case 'set-zone':
        mapZone = id;
        document.querySelectorAll('.zone-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === id));
        setLimaZone(id);
        break;
      case 'apply-cws': {
        const res = optimizeFleetCWS(state);
        previewCws = true;
        save();
        render();
        toast(`CWS aplicado: -${res.savedKm} km (${res.savedPct}%) y -${res.co2SavedKg} kg CO2`);
        break;
      }
      case 'toggle-cws-preview':
        previewCws = !previewCws;
        render();
        break;
      case 'verify-whatsapp': {
        const p = verifyAddressViaWhatsApp(state, id);
        save();
        render();
        toast(`Pin GPS confirmado manualmente para #${p.id}`);
        break;
      }
      case 'toggle-sim':
        running = !running;
        render();
        break;
      case 'reset-positions':
        progress = 0.24;
        updateLimaProgress(progress);
        toast('Posiciones restablecidas');
        break;
      case 'zoom-in':
        zoomLimaMap(1);
        break;
      case 'zoom-out':
        zoomLimaMap(-1);
        break;
      case 'zoom-reset':
        setLimaZone(mapZone);
        break;
      case 'new-order':
        orderForm();
        break;
      case 'edit-order':
        orderForm(Number(id));
        break;
      case 'assign':
        assignForm(Number(id));
        break;
      case 'start-order':
        transition(state, id, 'En camino');
        commit('Entrega iniciada');
        break;
      case 'arrive':
        confirmSheet('Confirmar llegada', '¿Ya te encuentras en la dirección de entrega?', 'confirm-arrive', id);
        break;
      case 'confirm-arrive':
        transition(state, id, 'En destino');
        commit('Llegada registrada');
        break;
      case 'deliver':
        openDeliverSheet(id);
        break;
      case 'fail-order':
        reasonForm('No se pudo entregar', 'fail', id);
        break;
      case 'cancel-order':
        reasonForm('Cancelar pedido', 'cancel', id);
        break;
      case 'reprogram':
        confirmSheet(
          'Reprogramar entrega',
          'El intento fallido quedará en el historial y el pedido volverá al conductor asignado.',
          'confirm-reprogram',
          id
        );
        break;
      case 'confirm-reprogram':
        transition(state, id, 'Asignado');
        commit('Entrega reprogramada');
        break;
      case 'new-incident':
        incidentForm(id);
        break;
      case 'take-incident': {
        const i = state.incidents.find((x) => x.id === Number(id));
        i.status = 'En revisión';
        i.notes.push({ time: clock(state), actor: 'Jefe', text: 'Incidencia tomada para revisión.' });
        event(state, `Incidencia #${id}: En revisión`, { kind: 'Incidencia', driver: i.driver, vehicle: i.vehicle, order: i.order });
        commit('Incidencia en revisión');
        break;
      }
      case 'note-incident':
        showSheet('Añadir indicación', textField('Indicación para el conductor *', 'reason'), 'note', id);
        break;
      case 'resolve-incident':
        showSheet(
          'Resolver incidencia',
          textField('¿Cómo se resolvió? *', 'reason') + '<p class="hint">Resolver la incidencia no modifica el estado del pedido.</p>',
          'resolve',
          id
        );
        break;
      case 'new-vehicle':
        vehicleForm();
        break;
      case 'edit-vehicle':
        vehicleForm(Number(id));
        break;
      case 'link-vehicle':
        showSheet(
          'Asignar conductor',
          selectField('Conductor', 'driver', driverOptions(state.drivers.find((d) => d.vehicle === Number(id) && d.active)?.id)),
          'link',
          id
        );
        break;
      case 'toggle-vehicle': {
        const v = vehicle(id);
        confirmSheet(
          v.operational ? 'Fuera de servicio' : 'Habilitar vehículo',
          v.operational
            ? 'Se bloqueará el inicio de nuevas entregas con este vehículo. Sus pedidos actuales seguirán visibles.'
            : 'El vehículo volverá a estar operativo para asignaciones.',
          'confirm-toggle-vehicle',
          id
        );
        break;
      }
      case 'confirm-toggle-vehicle': {
        const v = vehicle(id);
        v.operational = !v.operational;
        event(state, `${v.plate}: ${v.operational ? 'Operativo' : 'Fuera de servicio'}`, { kind: 'Vehículo', vehicle: v.id });
        if (!v.operational) {
          const d = state.drivers.find((x) => x.vehicle === v.id && x.active);
          if (d) {
            addIncident(state, {
              driver: d.id,
              type: 'Avería del vehículo',
              description: 'El jefe marcó la unidad fuera de servicio. Revisar pedidos pendientes.'
            });
          }
        }
        commit('Estado del vehículo actualizado');
        break;
      }
      case 'archive-vehicle':
        confirmSheet(
          'Archivar vehículo',
          'Se conservará el historial. La unidad no debe tener pedidos activos ni conductor asignado.',
          'confirm-archive',
          id
        );
        break;
      case 'confirm-archive': {
        const v = vehicle(id);
        if (state.orders.some((p) => p.vehicle === v.id && ACTIVE.includes(p.status))) {
          throw Error('Resuelve los pedidos activos antes de archivar.');
        }
        if (state.drivers.some((d) => d.active && d.vehicle === v.id)) {
          throw Error('Retira el conductor asignado antes de archivar.');
        }
        v.archived = true;
        event(state, `${v.plate} archivado`, { kind: 'Vehículo', vehicle: v.id });
        detail = null;
        commit('Vehículo archivado');
        break;
      }
      case 'new-driver':
        driverForm();
        break;
      case 'edit-driver':
        driverForm(Number(id));
        break;
      case 'toggle-driver':
        confirmSheet(
          driver(id).active ? 'Desactivar conductor' : 'Activar conductor',
          'Los registros anteriores se conservarán. Debe resolver sus pedidos activos antes de desactivar.',
          'confirm-toggle-driver',
          id
        );
        break;
      case 'confirm-toggle-driver': {
        const d = driver(id);
        if (d.active && state.orders.some((p) => p.driver === d.id && ACTIVE.includes(p.status))) {
          throw Error('El conductor tiene pedidos activos. Resuélvelos antes de desactivarlo.');
        }
        if (!d.active) checkLink(d.id, d.vehicle);
        d.active = !d.active;
        if (!d.active) {
          d.shift = 'Finalizada';
          d.vehicle = null;
        }
        event(state, `${d.name}: ${d.active ? 'Activado' : 'Desactivado'}`, { kind: 'Conductor', driver: d.id });
        commit('Perfil actualizado');
        break;
      }
      case 'alternative':
        alternativeSheet();
        break;
      case 'use-alternative': {
        const d = own();
        if (!d.alternative) {
          d.alternative = true;
          event(state, 'Desvío DVRP activado · Ahorro estimado de 8 min', {
            actor: d.name,
            kind: 'Ruta',
            driver: d.id,
            vehicle: d.vehicle
          });
        }
        commit('Desvío DVRP activado');
        break;
      }
      case 'keep-route':
        own().alternative = false;
        event(state, 'Se mantiene el corredor original', {
          actor: own().name,
          kind: 'Ruta',
          driver: driverId,
          vehicle: own().vehicle
        });
        commit('Ruta principal seleccionada');
        break;
      case 'start-shift':
        shift(state, driverId);
        commit('Jornada iniciada');
        break;
      case 'end-shift': {
        const pending = myOrders().filter((p) => ACTIVE.includes(p.status));
        if (pending.length) {
          showSheet(
            'Quedan entregas pendientes',
            `<div class="notice">Resuelve ${pending.length} pedidos antes de cerrar la jornada.</div>
            ${pending
              .map(
                (p) =>
                  `<button type="button" class="menu-item" data-action="order-detail" data-id="${p.id}"><div><b>Pedido #${p.id}</b><span>${p.status} · ${esc(p.client)}</span></div></button>`
              )
              .join('')}
            <div class="actions">${btn('Informar al jefe', 'new-incident', '', 'outline')}</div>`
          );
        } else {
          confirmSheet('Finalizar jornada', 'Se registrará el cierre de tu turno y el cuadre COD actual.', 'confirm-end-shift');
        }
        break;
      }
      case 'confirm-end-shift':
        shift(state, driverId, true);
        commit('Jornada finalizada');
        break;
      case 'report-driver':
        page = 'orders';
        detail = null;
        filter = 'Todos';
        driverFilter = id;
        render();
        break;
      case 'advance-clock':
        state.minute = Math.min(23 * 60 + 45, state.minute + 15);
        commit(`Hora operativa: ${clock(state)}`);
        break;
      case 'reset-demo':
        confirmSheet(
          'Reiniciar jornada',
          'Se restaurarán los 27 pedidos, 5 conductores y métricas iniciales del 12 dic. 2026.',
          'confirm-reset'
        );
        break;
      case 'confirm-reset':
        state = seed();
        progress = 0.24;
        driverId = 1;
        selected = 1;
        clientOrderId = 1048;
        previewCws = false;
        mapZone = 'Toda Lima';
        role = 'boss';
        closeSheet(true);
        resetCloudState();
        try {
          localStorage.setItem('logitrack-v2', JSON.stringify(state));
        } catch {
          toast('No se pudo guardar en este dispositivo.');
        }
        navigate('home');
        toast('Datos iniciales restaurados');
        break;
      case 'about':
        showSheet(
          'Acerca de LogiTrack 2.0',
          `<div class="avatar">${icon('truck')}</div>
          <h3 style="margin-top:14px">LogiTrack Android · v2.0.0</h3>
          <p class="muted">Aplicación móvil de última milla para MYPES en Lima y San Juan de Lurigancho.</p>
          <div class="notice teal">Mapas híbridos offline-first (zoom 11 a 14 empaquetados y zoom 15 a 17 online vía OpenStreetMap) con sincronización Vercel + Neon.</div>
          <p class="muted">Integra optimización de rutas Clarke y Wright (CWS), desvío DVRP en modo oscuro para repartidores, cuadre contra entrega COD y seguimiento WebTracker para clientes finales.</p>
          <p class="hint mono">Jornada base: ${dateLabel()} · Lima y SJL · Edición 2026</p>`
        );
        break;
      case 'submit-form':
        submitForm();
        break;
      case 'keep-edit':
        $('#overlay').replaceChildren(discarded.content);
        modal = discarded.prev;
        dirty = true;
        discarded = null;
        break;
      case 'discard':
        discarded = null;
        closeSheet(true);
        break;
      default:
        toast('Acción no disponible.');
    }
  } catch (err) {
    toast(err.message);
  }
}

// Swipe-to-Action Gesture Controller (Pointer Events)
function initSwipeControls() {
  document.querySelectorAll('.swipe-track').forEach((track) => {
    const thumb = track.querySelector('.swipe-thumb');
    const fill = track.querySelector('.swipe-fill');
    if (!thumb || !fill) return;

    let dragging = false;
    let startX = 0;
    let currentX = 0;
    let maxTravel = 0;

    const resetThumb = () => {
      thumb.classList.add('spring');
      fill.classList.add('spring');
      thumb.style.transform = 'translateX(0px)';
      fill.style.width = '56px';
      currentX = 0;
    };

    track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true;
      startX = e.clientX;
      maxTravel = Math.max(40, track.clientWidth - thumb.clientWidth - 8);
      track.classList.add('dragging');
      thumb.classList.remove('spring');
      fill.classList.remove('spring');
      track.setPointerCapture(e.pointerId);
    });

    track.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = Math.max(0, Math.min(maxTravel, e.clientX - startX));
      currentX = dx;
      thumb.style.transform = `translateX(${dx}px)`;
      fill.style.width = `${56 + dx}px`;
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      track.classList.remove('dragging');
      if (track.hasPointerCapture(e.pointerId)) {
        track.releasePointerCapture(e.pointerId);
      }
      if (currentX >= maxTravel * 0.76) {
        const swipeAction = track.dataset.swipeAction;
        const swipeId = track.dataset.swipeId;
        action(swipeAction, swipeId);
      } else {
        resetThumb();
      }
    };

    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
  });
}

// Global Event Listeners
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el) {
    e.preventDefault();
    action(el.dataset.action, el.dataset.id || '');
  }
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  submitForm();
});

document.addEventListener('input', (e) => {
  if (e.target.closest('#sheet-form')) dirty = true;
  if (e.target.id === 'search') {
    const pos = e.target.selectionStart;
    query = e.target.value;
    render();
    const s = $('#search');
    if (s) {
      s.focus();
      s.setSelectionRange(pos, pos);
    }
  }
});

document.addEventListener('change', (e) => {
  if (e.target.closest('#sheet-form')) {
    dirty = true;
    if (modal?.type === 'incident' && e.target.name === 'driver') {
      const fOrder = $('#f-order');
      if (fOrder) fOrder.innerHTML = incidentOrderOptions(e.target.value);
    }
    if (modal?.type === 'order' && e.target.name === 'point') {
      const loc = LIMA_LOCATIONS[Number(e.target.value)];
      if (loc) {
        const addrInput = $('#f-address');
        const zoneSelect = $('#f-zone');
        if (addrInput) addrInput.value = loc.address;
        if (zoneSelect) zoneSelect.value = loc.zone;
      }
    }
    return;
  }
  const id = e.target.id;
  if (id === 'driver-filter') driverFilter = e.target.value;
  if (id === 'vehicle-filter') vehicleFilter = e.target.value;
  if (id === 'period') period = e.target.value;
  if (id === 'history-type') historyType = e.target.value;
  render();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal) {
    closeSheet();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"]')) {
    e.preventDefault();
    action(e.target.dataset.action, e.target.dataset.id);
  }
  if (e.key === 'Tab' && $('#overlay .sheet')) {
    const els = [...$('#overlay .sheet').querySelectorAll('button,input,select,textarea,a')].filter(
      (x) => !x.disabled && x.type !== 'hidden'
    );
    const first = els[0];
    const last = els.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      last?.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first?.focus();
      e.preventDefault();
    }
  }
});

// Animacion suave de movimiento en el corredor real de Lima (sin reconstruir DOM)
setInterval(() => {
  if (!running || document.hidden || modal) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  progress = (progress + 0.0022) % 1;
  updateLimaProgress(progress);
}, 160);

render();
pullCloudState();

// Boton fisico Atras de Android (MainActivity.onBackPressed)
window.logitrackBack = () => {
  if (modal) {
    closeSheet();
    return true;
  }
  if (detail) {
    detail = null;
    render();
    return true;
  }
  if (role === 'client') {
    role = 'boss';
    navigate('home');
    return true;
  }
  const main = role === 'boss' ? 'home' : 'route';
  if (page !== main) {
    navigate(main);
    return true;
  }
  return false;
};
