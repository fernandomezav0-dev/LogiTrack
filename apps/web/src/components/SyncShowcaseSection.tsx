import React, { useMemo, useState } from 'react';
import {
  Route,
  MessageSquare,
  Navigation,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  RotateCcw,
  MapPin,
  LocateFixed,
  Share2,
  ShieldCheck
} from 'lucide-react';
import type { ZoneKey } from '@shared/core/limaData.mjs';
import { ACTIVE, type OrderItem } from '@shared/core/model.mjs';
import { useLogiTrack } from '@/store/LogiTrackContext';
import { useTheme } from '@/store/ThemeContext';
import { LimaMap } from './LimaMap';
import { SwipeActionButton } from './SwipeActionButton';

type ShowcaseTab = 'gestor' | 'repartidor' | 'cliente';
const ZONES: ZoneKey[] = ['Toda Lima', 'SJL', 'Lima Moderna'];

export const SyncShowcaseSection: React.FC = () => {
  const {
    state,
    fleetMetrics,
    optimization,
    selectedZone,
    setSelectedZone,
    selectedDriverId,
    setSelectedDriverId,
    selectedOrderId,
    setSelectedOrderId,
    toggles,
    feedback,
    clearFeedback,
    syncStatus,
    runCwsOptimization,
    assignOrderToDriver,
    advanceOrderStatus,
    manualVerifyAddress,
    updateDriverLiveGps,
    toggleDriverAlternativeRoute,
    resetDemoState,
    getWhatsAppMessage,
    hasDriverTrafficOrDelay
  } = useLogiTrack();
  const { theme } = useTheme();

  const [activeTab, setActiveTab] = useState<ShowcaseTab>('gestor');
  const [recipientName, setRecipientName] = useState('Recepción cliente');
  const [codMethod, setCodMethod] = useState<OrderItem['paymentMethod']>('Yape / Plin COD');
  const [gpsBusy, setGpsBusy] = useState(false);

  const trafficDrivers = useMemo(
    () => state.drivers.filter((d) => hasDriverTrafficOrDelay(d.id)).map((d) => d.id),
    [state.drivers, hasDriverTrafficOrDelay]
  );

  const managerOrders = useMemo(() => {
    const filtered = state.orders.filter(
      (o) => ACTIVE.includes(o.status) || o.status === 'Pendiente de asignación'
    );
    if (selectedZone === 'Toda Lima') return filtered.slice(0, 8);
    return filtered.filter((o) => o.zone === selectedZone).slice(0, 8);
  }, [state.orders, selectedZone]);

  const currentDriver =
    state.drivers.find((d) => d.id === selectedDriverId) || state.drivers[0];
  const currentVehicle = state.vehicles.find((v) => v.id === currentDriver?.vehicle);
  const driverOrders = useMemo(
    () => state.orders.filter((o) => o.driver === currentDriver?.id && ACTIVE.includes(o.status)),
    [state.orders, currentDriver?.id]
  );
  const currentStop =
    driverOrders.find((o) => o.status === 'En destino' || o.status === 'En camino') ||
    driverOrders[0] ||
    null;

  const trackedOrder =
    state.orders.find((o) => o.id === selectedOrderId) ||
    state.orders.find((o) => o.addressVerified === false) ||
    state.orders[0];
  const trackedDriver = state.drivers.find((d) => d.id === trackedOrder?.driver);
  const trackedVehicle = state.vehicles.find((v) => v.id === trackedOrder?.vehicle);
  const whatsappPreview = trackedOrder ? getWhatsAppMessage(trackedOrder.id) : null;

  const nextDriverTransition = useMemo(() => {
    if (!currentStop) return null;
    if (currentStop.status === 'Asignado') {
      return {
        next: 'En camino' as const,
        label: 'Deslizar para iniciar ruta',
        accessible: 'Iniciar ruta hacia el cliente'
      };
    }
    if (currentStop.status === 'En camino') {
      return {
        next: 'En destino' as const,
        label: 'Deslizar al llegar al destino',
        accessible: 'Marcar llegada en destino'
      };
    }
    if (currentStop.status === 'En destino') {
      return {
        next: 'Entregado' as const,
        label:
          currentStop.codAmount > 0 && toggles.codControl
            ? `Deslizar y cobrar S/ ${currentStop.codAmount.toFixed(2)}`
            : 'Deslizar para confirmar entrega',
        accessible: 'Confirmar entrega del pedido'
      };
    }
    return null;
  }, [currentStop, toggles.codControl]);

  const driverDark = toggles.driverDarkMode;
  const driverHasTraffic = currentDriver ? hasDriverTrafficOrDelay(currentDriver.id) : false;

  const handleUseBrowserGps = () => {
    if (!currentDriver || !('geolocation' in navigator)) return;
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        updateDriverLiveGps(currentDriver.id, pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setGpsBusy(false);
        updateDriverLiveGps(currentDriver.id, -11.9924, -77.0072);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const trackHashUrl = trackedOrder ? `#track/${trackedOrder.trackingCode || `LT-${trackedOrder.id}`}` : '#track/LT-1048';

  return (
    <section id="demo" className="py-20 lg:py-24 bg-[var(--bg)] text-[var(--ink)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              Ecosistema conectado
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)]">
              Tres perfiles sincronizados en tiempo real.
            </h2>
            <p className="text-[var(--ink-secondary)] text-base">
              Asigna un pedido, optimiza con Clarke y Wright o confirma una dirección y observa el
              cambio inmediato en las tres vistas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--fill)] text-[var(--ink-secondary)]">
              <span
                className={`w-2 h-2 rounded-full ${
                  syncStatus === 'neon' ? 'bg-[var(--green-bright)]' : 'bg-[var(--accent)]'
                }`}
              />
              {syncStatus === 'neon' ? 'Sincronizado' : 'Estado local'}
            </span>
            <button
              type="button"
              onClick={resetDemoState}
              className="lt-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--ink)] bg-[var(--fill)] hover:bg-[var(--fill-hover)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              Reiniciar jornada
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-[16px] text-sm flex items-center justify-between gap-3 ${
              feedback.tone === 'error'
                ? 'bg-[var(--red-tint)] text-[var(--red)]'
                : feedback.tone === 'success'
                  ? 'bg-[var(--green-tint)] text-[var(--green)]'
                  : 'bg-[var(--fill)] text-[var(--ink)]'
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={clearFeedback}
              className="text-xs font-semibold shrink-0 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* iOS Segmented Tab Bar */}
        <div
          role="tablist"
          aria-label="Vistas sincronizadas de LogiTrack"
          className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[var(--fill)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gestor'}
            onClick={() => setActiveTab('gestor')}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer ${
              activeTab === 'gestor'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Torre del Gestor
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'repartidor'}
            onClick={() => setActiveTab('repartidor')}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer ${
              activeTab === 'repartidor'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            App Repartidor
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cliente'}
            onClick={() => setActiveTab('cliente')}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer ${
              activeTab === 'cliente'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            WebTracker Cliente
          </button>
        </div>

        {/* TAB 1: GESTOR */}
        {activeTab === 'gestor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 apple-card bg-[var(--bg-grouped)] rounded-[24px] overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center rounded-lg bg-[var(--fill)] p-0.5">
                  {ZONES.map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setSelectedZone(z)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                        selectedZone === z
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {z}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={runCwsOptimization}
                  className="lt-btn-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <Route className="w-3.5 h-3.5" aria-hidden="true" />
                  Optimizar CWS
                </button>
              </div>

              <LimaMap
                theme={theme}
                zone={selectedZone}
                orders={state.orders}
                drivers={state.drivers}
                vehicles={state.vehicles}
                cwsApplied={state.cwsApplied}
                consolidatedRoutes={optimization.consolidatedRoutes}
                trafficDriverIds={trafficDrivers}
                onSelectOrder={(id) => setSelectedOrderId(id)}
                onSelectDriver={(id) => setSelectedDriverId(id)}
                heightClass="h-[380px] sm:h-[430px]"
              />

              <div className="px-5 py-4 bg-[var(--surface)] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-[var(--ink-secondary)] block">Ahorro CWS</span>
                  <span className="font-mono-data text-sm font-semibold text-[var(--green)]">
                    -{optimization.savedKm} km ({optimization.savedPct}%)
                  </span>
                </div>
                <div>
                  <span className="text-[var(--ink-secondary)] block">Tiempo</span>
                  <span className="font-mono-data text-sm font-semibold text-[var(--ink)]">
                    {optimization.savedMinutes} min
                  </span>
                </div>
                <div>
                  <span className="text-[var(--ink-secondary)] block">CO2 evitado</span>
                  <span className="font-mono-data text-sm font-semibold text-[var(--ink)]">
                    {optimization.co2SavedKg} kg
                  </span>
                </div>
                <div>
                  <span className="text-[var(--ink-secondary)] block">COD pendiente</span>
                  <span className="font-mono-data text-sm font-semibold text-[var(--orange)]">
                    S/ {fleetMetrics.codPending.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 apple-card bg-[var(--bg-grouped)] rounded-[24px] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-semibold text-[var(--ink)]">
                  Pedidos activos ({managerOrders.length})
                </h3>
                <span className="text-xs text-[var(--ink-secondary)]">
                  Sin pin: {fleetMetrics.unverifiedAddresses}
                </span>
              </div>

              <div className="rounded-[18px] bg-[var(--surface)] divide-y divide-[var(--sep)] max-h-[456px] overflow-y-auto">
                {managerOrders.map((ord) => {
                  const drv = state.drivers.find((d) => d.id === ord.driver);
                  return (
                    <div key={ord.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-data text-xs font-semibold text-[var(--accent)]">
                              #{ord.id}
                            </span>
                            <span className="text-sm font-semibold text-[var(--ink)]">
                              {ord.client}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--ink-secondary)] mt-0.5 truncate">
                            {ord.address}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                            ord.status === 'En camino' || ord.status === 'En destino'
                              ? 'bg-[var(--green-tint)] text-[var(--green)]'
                              : ord.status === 'Pendiente de asignación'
                                ? 'bg-[var(--orange-tint)] text-[var(--orange)]'
                                : 'bg-[var(--fill)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        {toggles.codControl && (
                          <span className="font-mono-data text-[var(--ink)]">
                            {ord.codAmount > 0
                              ? `${ord.paymentMethod}: S/ ${ord.codAmount.toFixed(2)}`
                              : 'Pagado online'}
                          </span>
                        )}

                        {['Pendiente de asignación', 'Asignado'].includes(ord.status) ? (
                          <select
                            aria-label={`Asignar conductor para pedido ${ord.id}`}
                            value={ord.driver ?? ''}
                            onChange={(e) => {
                              const nextDriver = Number(e.target.value);
                              if (nextDriver) assignOrderToDriver(ord.id, nextDriver);
                            }}
                            className="text-xs bg-[var(--fill)] rounded-lg px-2.5 py-1.5 text-[var(--ink)] font-medium"
                          >
                            <option value="">Sin conductor</option>
                            {state.drivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.zone})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[var(--ink-secondary)]">
                            {drv?.name}
                          </span>
                        )}
                      </div>

                      {ord.addressVerified === false && (
                        <div className="pt-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--orange)] font-medium">
                            SJL sin pin · WhatsApp próximamente
                          </span>
                          <button
                            type="button"
                            onClick={() => manualVerifyAddress(ord.id)}
                            className="lt-btn-press inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--accent-tint)] text-[var(--accent)] cursor-pointer shrink-0"
                          >
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            Confirmar pin
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: REPARTIDOR */}
        {activeTab === 'repartidor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink)]">
                  Vista en ruta sin distracciones
                </h3>
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                  Pensada para operar en motocicleta o furgón con una mano: deslizador de
                  confirmación y salto directo a Waze o Google Maps.
                </p>
              </div>

              <div className="apple-card bg-[var(--bg-grouped)] rounded-[22px] p-5 space-y-4">
                <span className="text-xs font-semibold text-[var(--ink-secondary)] block">
                  Repartidor activo
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {state.drivers.map((drv) => {
                    const active = drv.id === currentDriver?.id;
                    const veh = state.vehicles.find((v) => v.id === drv.vehicle);
                    return (
                      <button
                        key={drv.id}
                        type="button"
                        onClick={() => setSelectedDriverId(drv.id)}
                        className={`lt-btn-press text-left px-3.5 py-2.5 rounded-[14px] text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] text-white shadow-sm'
                            : 'bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--fill)]'
                        }`}
                      >
                        <div className="font-semibold">{drv.name}</div>
                        <div
                          className={`font-mono-data mt-0.5 ${
                            active ? 'text-white/80' : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {veh?.plate} · {drv.zone}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[var(--sep)] flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--ink-secondary)]">
                    Ubicación: {currentDriver?.livePos ? 'GPS navegador activo' : 'Corredor base'}
                  </span>
                  <button
                    type="button"
                    onClick={handleUseBrowserGps}
                    disabled={gpsBusy}
                    className="lt-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent)] cursor-pointer disabled:opacity-60"
                  >
                    <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    {gpsBusy ? 'Leyendo...' : 'Usar mi GPS'}
                  </button>
                </div>
              </div>

              {toggles.dvrpLiveRecalc && driverHasTraffic && currentDriver && (
                <div className="rounded-[20px] bg-[var(--orange-tint)] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--orange)]">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Congestión detectada para {currentDriver.name}
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Activa el corredor alterno DVRP para esquivar el tramo saturado.
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleDriverAlternativeRoute(currentDriver.id)}
                    className="lt-btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--orange-bright)] text-white cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    {currentDriver.alternative
                      ? 'Volver al corredor principal'
                      : 'Activar desvío DVRP'}
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex justify-center">
              <div
                className={`w-full max-w-[390px] rounded-[34px] overflow-hidden shadow-[var(--shadow-float)] ${
                  driverDark
                    ? 'bg-[#000000] text-[#F5F5F7]'
                    : 'bg-[#F2F2F7] text-[#1C1C1E]'
                }`}
              >
                <div
                  className={`px-5 py-4 flex items-center justify-between gap-2 ${
                    driverDark ? 'bg-[#1C1C1E]' : 'bg-[#FFFFFF]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{currentDriver?.name}</div>
                    <div className="font-mono-data text-[11px] text-[#0A84FF]">
                      {currentVehicle?.plate} · {currentDriver?.zone}
                    </div>
                  </div>
                  <span
                    className={`font-mono-data text-[11px] px-2.5 py-1 rounded-full ${
                      driverDark
                        ? 'bg-[#2C2C2E] text-[#F5F5F7]'
                        : 'bg-[#F2F2F7] text-[#1C1C1E]'
                    }`}
                  >
                    {driverOrders.length} paradas
                  </span>
                </div>

                <LimaMap
                  theme={driverDark ? 'dark' : theme}
                  zone={currentDriver?.zone || 'SJL'}
                  orders={state.orders}
                  drivers={state.drivers}
                  vehicles={state.vehicles}
                  focusedDriverId={currentDriver?.id}
                  trafficDriverIds={trafficDrivers}
                  heightClass="h-[220px]"
                  compactControls
                />

                <div className="p-4 space-y-3.5">
                  {currentStop ? (
                    <>
                      <div
                        className={`rounded-[18px] p-4 space-y-2 ${
                          driverDark ? 'bg-[#1C1C1E]' : 'bg-[#FFFFFF]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-data text-xs font-semibold text-[#0A84FF]">
                            Pedido #{currentStop.id}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#34C759]/20 text-[#30D158]">
                            {currentStop.status}
                          </span>
                        </div>
                        <div className="text-base font-semibold">{currentStop.client}</div>
                        <div
                          className={`text-xs flex items-start gap-1.5 ${
                            driverDark ? 'text-[#98989D]' : 'text-[#6E6E73]'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{currentStop.address}</span>
                        </div>

                        {currentStop.codAmount > 0 && toggles.codControl && (
                          <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#FF9F0A]">
                              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                              Cobro contra entrega
                            </span>
                            <span className="font-mono-data font-semibold">
                              S/ {currentStop.codAmount.toFixed(2)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <a
                          href={`https://waze.com/ul?ll=${currentStop.lat},${currentStop.lng}&navigate=yes`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[14px] text-xs font-semibold ${
                            driverDark
                              ? 'bg-[#1C1C1E] text-[#F5F5F7]'
                              : 'bg-[#FFFFFF] text-[#1C1C1E]'
                          }`}
                        >
                          Waze
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${currentStop.lat},${currentStop.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[14px] text-xs font-semibold ${
                            driverDark
                              ? 'bg-[#1C1C1E] text-[#F5F5F7]'
                              : 'bg-[#FFFFFF] text-[#1C1C1E]'
                          }`}
                        >
                          Google Maps
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>

                      {currentStop.status === 'En destino' && (
                        <div className="grid grid-cols-1 gap-2">
                          <label className="block text-[11px] font-medium opacity-85">
                            Persona que recibe
                            <input
                              type="text"
                              value={recipientName}
                              onChange={(e) => setRecipientName(e.target.value)}
                              className={`mt-1 w-full rounded-[12px] px-3 py-2 text-base ${
                                driverDark
                                  ? 'bg-[#1C1C1E] text-[#F5F5F7]'
                                  : 'bg-[#FFFFFF] text-[#1C1C1E]'
                              }`}
                            />
                          </label>
                          {currentStop.codAmount > 0 && toggles.codControl && (
                            <label className="block text-[11px] font-medium opacity-85">
                              Medio de pago (S/ {currentStop.codAmount.toFixed(2)})
                              <select
                                value={codMethod}
                                onChange={(e) =>
                                  setCodMethod(e.target.value as OrderItem['paymentMethod'])
                                }
                                className={`mt-1 w-full rounded-[12px] px-3 py-2 text-base ${
                                  driverDark
                                    ? 'bg-[#1C1C1E] text-[#F5F5F7]'
                                    : 'bg-[#FFFFFF] text-[#1C1C1E]'
                                }`}
                              >
                                <option value="Yape / Plin COD">Yape / Plin COD</option>
                                <option value="Efectivo COD">Efectivo COD</option>
                              </select>
                            </label>
                          )}
                        </div>
                      )}

                      {nextDriverTransition && (
                        <SwipeActionButton
                          label={nextDriverTransition.label}
                          accessibleLabel={nextDriverTransition.accessible}
                          dark={driverDark}
                          onConfirm={() => {
                            if (nextDriverTransition.next === 'Entregado') {
                              advanceOrderStatus(currentStop.id, 'Entregado', {
                                recipient: recipientName || 'Cliente titular',
                                evidence: true,
                                codCollected: true,
                                paymentMethod: codMethod
                              });
                            } else {
                              advanceOrderStatus(currentStop.id, nextDriverTransition.next);
                            }
                          }}
                        />
                      )}
                    </>
                  ) : (
                    <div
                      className={`rounded-[18px] p-6 text-center space-y-2 ${
                        driverDark ? 'bg-[#1C1C1E]' : 'bg-[#FFFFFF]'
                      }`}
                    >
                      <CheckCircle2 className="w-7 h-7 text-[#34C759] mx-auto" aria-hidden="true" />
                      <div className="text-sm font-semibold">Entregas completadas</div>
                      <p className="text-xs opacity-70">
                        Asigna un pedido nuevo desde la Torre de Control o selecciona otro chofer.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: WEBTRACKER CLIENTE */}
        {activeTab === 'cliente' && trackedOrder && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-5">
              <div className="space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink)]">
                  Seguimiento directo sin instalar aplicaciones
                </h3>
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                  El comprador consulta el progreso en vivo desde cualquier navegador, verifica
                  conductor y placa y confirma su pin GPS si la calle no tiene numeración oficial.
                </p>
              </div>

              <div className="apple-card bg-[var(--bg-grouped)] rounded-[22px] p-5 space-y-4">
                <label className="text-xs font-semibold text-[var(--ink-secondary)] block">
                  Pedido en seguimiento
                  <select
                    value={trackedOrder.id}
                    onChange={(e) => setSelectedOrderId(Number(e.target.value))}
                    className="mt-2 w-full rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--ink)]"
                  >
                    {state.orders.slice(0, 12).map((o) => (
                      <option key={o.id} value={o.id}>
                        #{o.id} · {o.client} ({o.zone} · {o.status})
                      </option>
                    ))}
                  </select>
                </label>

                <a
                  href={trackHashUrl}
                  className="lt-btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Abrir WebTracker real ({trackedOrder.trackingCode})
                </a>

                {whatsappPreview && (
                  <div className="rounded-[16px] bg-[var(--surface)] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--ink)]">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-[var(--orange)]" aria-hidden="true" />
                        Bot WhatsApp automático
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-[var(--orange-tint)] text-[var(--orange)]">
                        Próximamente
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                      Texto sugerido para compartir manualmente mientras termina la integración con
                      WhatsApp Cloud API:
                    </p>
                    <p className="text-xs text-[var(--ink)] bg-[var(--surface-subtle)] p-3 rounded-[12px] break-all leading-relaxed">
                      {whatsappPreview.message}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-[390px] rounded-[34px] bg-[var(--bg-grouped)] text-[var(--ink)] overflow-hidden shadow-[var(--shadow-float)]">
                <div className="px-5 py-4 bg-[var(--surface)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono-data text-xs font-semibold text-[var(--accent)]">
                      {trackedOrder.trackingCode}
                    </div>
                    <div className="text-sm font-semibold text-[var(--ink)]">{trackedOrder.client}</div>
                  </div>
                  <span className="font-mono-data text-xs font-semibold px-3 py-1 rounded-full bg-[var(--accent-tint)] text-[var(--accent)]">
                    {trackedOrder.status === 'Entregado'
                      ? 'Entregado'
                      : `ETA ${whatsappPreview?.eta || '14 min'}`}
                  </span>
                </div>

                <LimaMap
                  theme={theme}
                  zone={trackedOrder.zone}
                  orders={state.orders}
                  drivers={state.drivers}
                  vehicles={state.vehicles}
                  focusedOrderId={trackedOrder.id}
                  heightClass="h-[220px]"
                  compactControls
                />

                <div className="p-4 space-y-3">
                  <div className="bg-[var(--surface)] rounded-[18px] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green)]">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        Conductor verificado
                      </span>
                      <span className="font-mono-data text-xs font-semibold text-[var(--ink)]">
                        {trackedVehicle?.plate || 'Por asignar'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[var(--accent)] text-white font-semibold text-sm flex items-center justify-center shrink-0">
                        {trackedDriver
                          ? trackedDriver.name
                              .split(' ')
                              .map((x) => x[0])
                              .join('')
                              .slice(0, 2)
                          : 'LT'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink)]">
                          {trackedDriver?.name || 'Asignando repartidor'}
                        </div>
                        <div className="text-xs text-[var(--ink-secondary)]">
                          {trackedVehicle
                            ? `${trackedVehicle.type} · Tel. ${trackedDriver?.phone}`
                            : 'Se asignará al salir'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--surface)] rounded-[18px] p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--ink)]">
                      Entrega en {trackedOrder.zone}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">{trackedOrder.address}</p>
                    {trackedOrder.informalHint && (
                      <p className="text-[11px] text-[var(--ink-secondary)] bg-[var(--surface-subtle)] rounded-[10px] px-3 py-2">
                        Referencia: {trackedOrder.informalHint}
                      </p>
                    )}

                    {trackedOrder.addressVerified ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green)]">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        Pin GPS confirmado para la entrega
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => manualVerifyAddress(trackedOrder.id)}
                        className="lt-btn-press w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full text-xs font-semibold text-white bg-[var(--accent)] cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        Confirmar pin GPS manualmente
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
