import React, { useMemo, useState } from 'react';
import {
  Map,
  Package,
  Wallet,
  AlertTriangle,
  ArrowLeft,
  Menu,
  X,
  Route,
  Search,
  Navigation,
  CheckCircle2,
  Plus,
  Moon,
  Sun,
  RotateCcw,
  Clock,
  MapPin,
  Share2,
  MessageSquare
} from 'lucide-react';
import type { ZoneKey } from '@shared/core/limaData.mjs';
import type { OrderItem, OrderStatus } from '@shared/core/model.mjs';
import { useLogiTrack } from '@/store/LogiTrackContext';
import { useTheme } from '@/store/ThemeContext';
import { BrandLogo } from './BrandLogo';
import { LimaMap } from './LimaMap';

type TowerSection = 'mapa' | 'pedidos' | 'cod' | 'incidencias';
const ZONES: ZoneKey[] = ['Toda Lima', 'SJL', 'Lima Moderna'];
const STATUS_FILTERS: Array<'Todos' | OrderStatus> = [
  'Todos',
  'Pendiente de asignación',
  'Asignado',
  'En camino',
  'En destino',
  'Entregado',
  'Entrega fallida',
  'Cancelado'
];

interface CommandTowerViewProps {
  onBackToPortal: () => void;
}

export const CommandTowerView: React.FC<CommandTowerViewProps> = ({ onBackToPortal }) => {
  const {
    state,
    fleetMetrics,
    optimization,
    selectedZone,
    setSelectedZone,
    feedback,
    clearFeedback,
    syncStatus,
    runCwsOptimization,
    assignOrderToDriver,
    manualVerifyAddress,
    toggleDriverAlternativeRoute,
    resolveIncident,
    reportIncident,
    registerNewOrder,
    resetDemoState,
    currentClock,
    isOrderDelayed,
    hasDriverTrafficOrDelay
  } = useLogiTrack();
  const { theme, isDark, toggleTheme } = useTheme();

  const [section, setSection] = useState<TowerSection>('mapa');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | OrderStatus>('Todos');
  const [zoneFilter, setZoneFilter] = useState<'Todas' | 'SJL' | 'Lima Moderna'>('Todas');
  const [driverFilter, setDriverFilter] = useState<string>('Todos');
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newOrderForm, setNewOrderForm] = useState({
    client: '',
    address: '',
    zone: 'SJL' as 'SJL' | 'Lima Moderna',
    packages: 2,
    start: '10:00',
    end: '13:00',
    paymentMethod: 'Yape / Plin COD' as OrderItem['paymentMethod'],
    codAmount: 85,
    addressVerified: false
  });

  const [incForm, setIncForm] = useState({
    type: 'Tráfico intenso',
    driver: 1,
    description: ''
  });

  const trafficDriverIds = useMemo(
    () => state.drivers.filter((d) => hasDriverTrafficOrDelay(d.id)).map((d) => d.id),
    [state.drivers, hasDriverTrafficOrDelay]
  );

  const openIncidents = useMemo(
    () => state.incidents.filter((i) => i.status !== 'Resuelta'),
    [state.incidents]
  );

  const unverifiedOrders = useMemo(
    () =>
      state.orders.filter(
        (o) =>
          o.addressVerified === false &&
          !['Entregado', 'Cancelado', 'Entrega fallida'].includes(o.status)
      ),
    [state.orders]
  );

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.orders.filter((o) => {
      if (statusFilter !== 'Todos' && o.status !== statusFilter) return false;
      if (zoneFilter !== 'Todas' && o.zone !== zoneFilter) return false;
      if (driverFilter !== 'Todos' && String(o.driver ?? 'none') !== driverFilter) return false;
      if (!q) return true;
      return (
        String(o.id).includes(q) ||
        o.trackingCode.toLowerCase().includes(q) ||
        o.client.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q)
      );
    });
  }, [state.orders, statusFilter, zoneFilter, driverFilter, query]);

  const codByDriver = useMemo(() => {
    return state.drivers.map((drv) => {
      const veh = state.vehicles.find((v) => v.id === drv.vehicle);
      const drvOrders = state.orders.filter(
        (o) => o.driver === drv.id && o.status !== 'Cancelado' && o.codAmount > 0
      );
      const cashCollected = drvOrders
        .filter((o) => o.codCollected && o.paymentMethod === 'Efectivo COD')
        .reduce((sum, o) => sum + o.codAmount, 0);
      const digitalCollected = drvOrders
        .filter((o) => o.codCollected && o.paymentMethod === 'Yape / Plin COD')
        .reduce((sum, o) => sum + o.codAmount, 0);
      const pending = drvOrders
        .filter((o) => !o.codCollected && !['Entregado', 'Entrega fallida'].includes(o.status))
        .reduce((sum, o) => sum + o.codAmount, 0);
      return {
        driver: drv,
        plate: veh?.plate || '-',
        orderCount: drvOrders.length,
        cashCollected,
        digitalCollected,
        collectedTotal: cashCollected + digitalCollected,
        pending
      };
    });
  }, [state.drivers, state.vehicles, state.orders]);

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    registerNewOrder({
      client: newOrderForm.client,
      address: newOrderForm.address,
      zone: newOrderForm.zone,
      packages: Number(newOrderForm.packages),
      start: newOrderForm.start,
      end: newOrderForm.end,
      paymentMethod: newOrderForm.paymentMethod,
      codAmount:
        newOrderForm.paymentMethod === 'Pagado online' ? 0 : Number(newOrderForm.codAmount),
      addressVerified: newOrderForm.addressVerified
    });
    setNewOrderForm((prev) => ({ ...prev, client: '', address: '' }));
    setNewOrderOpen(false);
  };

  const handleCreateIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incForm.description.trim()) return;
    reportIncident({
      type: incForm.type,
      driver: Number(incForm.driver),
      description: incForm.description.trim()
    });
    setIncForm((prev) => ({ ...prev, description: '' }));
  };

  const navItems: Array<{
    id: TowerSection;
    label: string;
    badge?: number;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'mapa', label: 'Mapa y rutas', icon: Map },
    { id: 'pedidos', label: 'Pedidos', badge: fleetMetrics.pending, icon: Package },
    { id: 'cod', label: 'Cuadre COD', icon: Wallet },
    { id: 'incidencias', label: 'Incidencias', badge: openIncidents.length, icon: AlertTriangle }
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[var(--surface-subtle)] text-[var(--ink)]">
      <div className="px-5 h-14 flex items-center justify-between border-b border-[var(--sep)]">
        <BrandLogo />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--ink-secondary)] bg-[var(--fill)] cursor-pointer"
          aria-label="Cerrar menú lateral"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 flex-1 space-y-5 overflow-y-auto">
        <nav className="space-y-1" aria-label="Secciones de Torre de Control">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--ink)] hover:bg-[var(--fill)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`font-mono-data text-[11px] px-2 py-0.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-[var(--fill)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="rounded-[16px] bg-[var(--surface)] divide-y divide-[var(--sep)] overflow-hidden text-xs">
          <div className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span>Jornada activa</span>
              <span className="font-mono-data text-[var(--accent)] inline-flex items-center gap-1 font-medium">
                <Clock className="w-3 h-3" aria-hidden="true" />
                {currentClock}
              </span>
            </div>
            <div className="font-semibold text-[var(--ink)] pt-0.5">Almacén Central SJL</div>
            <div className="text-[var(--ink-secondary)]">Av. Próceres 1840 · {state.dateLabel}</div>
          </div>

          <div className="px-3.5 py-2.5 flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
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
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reiniciar
            </button>
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--surface)] p-3.5 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between text-[var(--orange)] font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              WhatsApp Bot
            </span>
            <span>Próximamente</span>
          </div>
          <p className="text-[var(--ink-secondary)] leading-snug">
            Módulo automático en construcción. Usa los botones de confirmación manual en SJL.
          </p>
        </div>
      </div>

      <div className="p-3.5 border-t border-[var(--sep)]">
        <button
          type="button"
          onClick={onBackToPortal}
          className="lt-btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-[var(--ink)] bg-[var(--fill)] hover:bg-[var(--fill-hover)] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
          Volver al portal
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-grouped)] text-[var(--ink)] flex">
      <aside className="hidden lg:block w-60 shrink-0 border-r border-[var(--sep)] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[var(--scrim)] backdrop-blur-sm flex"
          onClick={() => setSidebarOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full border-r border-[var(--sep)]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 apple-glass border-b border-[var(--sep)] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--fill)] text-[var(--ink)] cursor-pointer"
              aria-label="Abrir navegación"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink)] truncate">
              Torre de Control
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="hidden md:inline-flex items-center rounded-lg bg-[var(--fill)] p-0.5"
              role="group"
              aria-label="Cambiar zona operativa"
            >
              {ZONES.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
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
              onClick={toggleTheme}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="lt-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--fill)] hover:bg-[var(--fill-hover)] text-[var(--ink)] cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-[var(--orange-bright)]" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isDark ? 'Modo claro' : 'Modo oscuro'}</span>
            </button>

            <button
              type="button"
              onClick={runCwsOptimization}
              className="lt-btn-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Route className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Optimizar CWS</span>
              <span className="sm:hidden">CWS</span>
            </button>

            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--ink)] bg-[var(--fill)] hover:bg-[var(--fill-hover)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Portal</span>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 space-y-5 flex-1">
          {feedback && (
            <div
              role="status"
              className={`px-4 py-3 rounded-[16px] text-sm flex items-center justify-between gap-3 ${
                feedback.tone === 'error'
                  ? 'bg-[var(--red-tint)] text-[var(--red)]'
                  : feedback.tone === 'success'
                    ? 'bg-[var(--green-tint)] text-[var(--green)]'
                    : 'bg-[var(--surface)] text-[var(--ink)]'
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

          {/* Unified Apple KPI Strip */}
          <div className="apple-card rounded-[20px] grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[var(--sep)] overflow-hidden">
            <div className="p-4 sm:px-5">
              <div className="text-xs text-[var(--ink-secondary)]">Entregados hoy</div>
              <div className="font-mono-data text-2xl font-semibold text-[var(--ink)] mt-1">
                {fleetMetrics.delivered}
                <span className="text-xs font-normal text-[var(--green)] ml-1.5">
                  ({fleetMetrics.percent ?? 0}%)
                </span>
              </div>
            </div>
            <div className="p-4 sm:px-5">
              <div className="text-xs text-[var(--ink-secondary)]">Pedidos activos</div>
              <div className="font-mono-data text-2xl font-semibold text-[var(--ink)] mt-1">
                {fleetMetrics.pending}
                {fleetMetrics.late > 0 && (
                  <span className="text-xs font-normal text-[var(--red)] ml-1.5">
                    {fleetMetrics.late} con retraso
                  </span>
                )}
              </div>
            </div>
            <div className="p-4 sm:px-5">
              <div className="text-xs text-[var(--ink-secondary)]">Ahorro CWS</div>
              <div className="font-mono-data text-2xl font-semibold text-[var(--green)] mt-1">
                -{optimization.savedKm} km
                <span className="text-xs font-normal text-[var(--ink-secondary)] ml-1">
                  ({optimization.savedPct}%)
                </span>
              </div>
            </div>
            <div className="p-4 sm:px-5">
              <div className="text-xs text-[var(--ink-secondary)]">COD pendiente / cobrado</div>
              <div className="font-mono-data text-xl sm:text-2xl font-semibold text-[var(--ink)] mt-1">
                S/ {fleetMetrics.codPending.toFixed(0)}
                <span className="text-xs font-normal text-[var(--green)] ml-1.5">
                  / S/ {fleetMetrics.codCollected.toFixed(0)}
                </span>
              </div>
            </div>
            <div className="p-4 sm:px-5 col-span-2 lg:col-span-1">
              <div className="text-xs text-[var(--ink-secondary)]">Sin pin GPS SJL</div>
              <div className="font-mono-data text-2xl font-semibold text-[var(--orange)] mt-1">
                {fleetMetrics.unverifiedAddresses}
                <span className="text-xs font-normal text-[var(--ink-secondary)] ml-1.5">
                  · {optimization.co2SavedKg} kg CO2
                </span>
              </div>
            </div>
          </div>

          {section === 'mapa' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-8 apple-card rounded-[22px] overflow-hidden">
                <div className="px-5 py-3.5 bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                    <span>Mapa operativo de Lima Metropolitana</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--fill)] text-[var(--ink-secondary)]">
                      {selectedZone}
                    </span>
                  </div>
                  <div className="inline-flex md:hidden items-center rounded-lg bg-[var(--fill)] p-0.5">
                    {ZONES.map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setSelectedZone(z)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                          selectedZone === z ? 'bg-[var(--surface)] text-[var(--ink)]' : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {z}
                      </button>
                    ))}
                  </div>
                </div>

                <LimaMap
                  theme={theme}
                  zone={selectedZone}
                  orders={state.orders}
                  drivers={state.drivers}
                  vehicles={state.vehicles}
                  cwsApplied={state.cwsApplied}
                  consolidatedRoutes={optimization.consolidatedRoutes}
                  trafficDriverIds={trafficDriverIds}
                  heightClass="h-[420px] lg:h-[520px]"
                />
              </div>

              <div className="xl:col-span-4 space-y-4">
                <div className="apple-card rounded-[22px] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                      Motor Clarke y Wright
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        state.cwsApplied
                          ? 'bg-[var(--green-tint)] text-[var(--green)]'
                          : 'bg-[var(--fill)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {state.cwsApplied ? 'Aplicado' : 'Pendiente'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                    <div className="rounded-[14px] bg-[var(--surface-subtle)] p-3.5">
                      <span className="text-[var(--ink-secondary)] block">Distancia empírica</span>
                      <span className="font-mono-data text-base font-semibold text-[var(--ink)]">
                        {optimization.naiveKm} km
                      </span>
                    </div>
                    <div className="rounded-[14px] bg-[var(--green-tint)] p-3.5">
                      <span className="text-[var(--green)] block">Consolidado CWS</span>
                      <span className="font-mono-data text-base font-semibold text-[var(--green)]">
                        {optimization.optimizedKm} km
                      </span>
                    </div>
                  </div>

                  {optimization.topSavings.length > 0 && (
                    <div className="rounded-[14px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] overflow-hidden">
                      {optimization.topSavings.slice(0, 3).map((pair) => (
                        <div
                          key={`${pair.i}-${pair.j}`}
                          className="flex items-center justify-between text-xs px-3.5 py-2.5 gap-2"
                        >
                          <span className="truncate text-[var(--ink)]">
                            {pair.fromClient} ↔ {pair.toClient}
                          </span>
                          <span className="font-mono-data font-semibold text-[var(--green)] shrink-0">
                            +{pair.savingKm} km
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="apple-card rounded-[22px] p-5 space-y-3">
                  <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                    Alertas de tráfico DVRP
                  </h2>
                  {state.drivers
                    .filter((d) => hasDriverTrafficOrDelay(d.id))
                    .map((drv) => {
                      const veh = state.vehicles.find((v) => v.id === drv.vehicle);
                      return (
                        <div
                          key={drv.id}
                          className="rounded-[16px] bg-[var(--orange-tint)] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-[var(--orange)]">
                            <span>
                              {drv.name} ({veh?.plate})
                            </span>
                            <span className="font-mono-data">{drv.zone}</span>
                          </div>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            {drv.alternative
                              ? 'Desvío dinámico DVRP activo en corredor alterno.'
                              : 'Retraso detectado en corredor principal.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleDriverAlternativeRoute(drv.id)}
                            className="lt-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--orange-bright)] text-white cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                            {drv.alternative ? 'Restaurar corredor' : 'Activar desvío DVRP'}
                          </button>
                        </div>
                      );
                    })}
                  {state.drivers.every((d) => !hasDriverTrafficOrDelay(d.id)) && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Sin alertas viales activas en los corredores de Lima.
                    </p>
                  )}
                </div>

                <div className="apple-card rounded-[22px] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                      Validación pin SJL ({unverifiedOrders.length})
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--orange-tint)] text-[var(--orange)]">
                      Bot WA: Próximamente
                    </span>
                  </div>
                  {unverifiedOrders.length > 0 ? (
                    <div className="rounded-[14px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] overflow-hidden">
                      {unverifiedOrders.map((ord) => (
                        <div key={ord.id} className="p-3.5 space-y-2">
                          <div className="text-xs font-semibold text-[var(--ink)]">
                            #{ord.id} · {ord.client}
                          </div>
                          <div className="text-xs text-[var(--ink-secondary)]">{ord.address}</div>
                          <button
                            type="button"
                            onClick={() => manualVerifyAddress(ord.id)}
                            className="lt-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent)] cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            Confirmar pin manualmente
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--green)]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Todas las direcciones activas tienen pin GPS verificado.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'pedidos' && (
            <div className="apple-card rounded-[22px] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search
                      className="w-4 h-4 text-[var(--ink-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar por #pedido, cliente o dirección"
                      className="w-full pl-9 pr-3.5 py-2 rounded-full bg-[var(--fill)] text-sm text-[var(--ink)]"
                    />
                  </div>

                  <select
                    aria-label="Filtrar por estado"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'Todos' | OrderStatus)}
                    className="px-3.5 py-2 rounded-full bg-[var(--fill)] text-xs font-medium text-[var(--ink)]"
                  >
                    {STATUS_FILTERS.map((st) => (
                      <option key={st} value={st}>
                        Estado: {st}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por zona"
                    value={zoneFilter}
                    onChange={(e) =>
                      setZoneFilter(e.target.value as 'Todas' | 'SJL' | 'Lima Moderna')
                    }
                    className="px-3.5 py-2 rounded-full bg-[var(--fill)] text-xs font-medium text-[var(--ink)]"
                  >
                    <option value="Todas">Zona: Todas</option>
                    <option value="SJL">SJL</option>
                    <option value="Lima Moderna">Lima Moderna</option>
                  </select>

                  <select
                    aria-label="Filtrar por conductor"
                    value={driverFilter}
                    onChange={(e) => setDriverFilter(e.target.value)}
                    className="px-3.5 py-2 rounded-full bg-[var(--fill)] text-xs font-medium text-[var(--ink)]"
                  >
                    <option value="Todos">Conductor: Todos</option>
                    <option value="none">Sin asignar</option>
                    {state.drivers.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setNewOrderOpen((v) => !v)}
                  className="lt-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Nuevo pedido
                </button>
              </div>

              {newOrderOpen && (
                <form
                  onSubmit={handleCreateOrder}
                  className="rounded-[18px] bg-[var(--surface-subtle)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    Cliente
                    <input
                      required
                      type="text"
                      value={newOrderForm.client}
                      onChange={(e) => setNewOrderForm({ ...newOrderForm, client: e.target.value })}
                      placeholder="Ej. Bodega Santa Clara"
                      className="mt-1 w-full px-3 py-2 rounded-[10px] bg-[var(--surface)] text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    Dirección en Lima
                    <input
                      required
                      type="text"
                      value={newOrderForm.address}
                      onChange={(e) =>
                        setNewOrderForm({ ...newOrderForm, address: e.target.value })
                      }
                      placeholder="Ej. Mz. B Lt. 9 Canto Grande, SJL"
                      className="mt-1 w-full px-3 py-2 rounded-[10px] bg-[var(--surface)] text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    Zona
                    <select
                      value={newOrderForm.zone}
                      onChange={(e) =>
                        setNewOrderForm({
                          ...newOrderForm,
                          zone: e.target.value as 'SJL' | 'Lima Moderna'
                        })
                      }
                      className="mt-1 w-full px-3 py-2 rounded-[10px] bg-[var(--surface)] text-sm text-[var(--ink)]"
                    >
                      <option value="SJL">SJL</option>
                      <option value="Lima Moderna">Lima Moderna</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    Pago y monto (S/)
                    <div className="mt-1 flex gap-1.5">
                      <select
                        value={newOrderForm.paymentMethod}
                        onChange={(e) =>
                          setNewOrderForm({
                            ...newOrderForm,
                            paymentMethod: e.target.value as OrderItem['paymentMethod']
                          })
                        }
                        className="flex-1 px-2 py-2 rounded-[10px] bg-[var(--surface)] text-xs text-[var(--ink)]"
                      >
                        <option value="Yape / Plin COD">Yape / Plin COD</option>
                        <option value="Efectivo COD">Efectivo COD</option>
                        <option value="Pagado online">Pagado online</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        disabled={newOrderForm.paymentMethod === 'Pagado online'}
                        value={newOrderForm.codAmount}
                        onChange={(e) =>
                          setNewOrderForm({ ...newOrderForm, codAmount: Number(e.target.value) })
                        }
                        className="w-20 px-2 py-2 rounded-[10px] bg-[var(--surface)] font-mono-data text-sm text-[var(--ink)]"
                      />
                    </div>
                  </label>

                  <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)]">
                      <input
                        type="checkbox"
                        checked={newOrderForm.addressVerified}
                        onChange={(e) =>
                          setNewOrderForm({ ...newOrderForm, addressVerified: e.target.checked })
                        }
                      />
                      Dirección con pin GPS verificado
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setNewOrderOpen(false)}
                        className="px-4 py-1.5 rounded-full text-xs font-medium bg-[var(--fill)] text-[var(--ink)] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent)] text-white cursor-pointer"
                      >
                        Guardar pedido
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--sep)] text-xs text-[var(--ink-secondary)]">
                      <th className="py-2.5 pr-3 font-semibold">Pedido</th>
                      <th className="py-2.5 px-3 font-semibold">Cliente y dirección</th>
                      <th className="py-2.5 px-3 font-semibold">Zona</th>
                      <th className="py-2.5 px-3 font-semibold">Estado</th>
                      <th className="py-2.5 px-3 font-semibold">Conductor</th>
                      <th className="py-2.5 px-3 font-semibold">Pago COD</th>
                      <th className="py-2.5 pl-3 font-semibold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sep)]">
                    {filteredOrders.map((ord) => {
                      const drv = state.drivers.find((d) => d.id === ord.driver);
                      const late = isOrderDelayed(ord);
                      const code = ord.trackingCode || `LT-${ord.id}`;
                      return (
                        <tr key={ord.id} className="hover:bg-[var(--surface-subtle)]">
                          <td className="py-3 pr-3 align-top whitespace-nowrap">
                            <div className="font-mono-data text-xs font-semibold text-[var(--accent)]">
                              #{ord.id}
                            </div>
                            <div className="font-mono-data text-[11px] text-[var(--ink-secondary)]">
                              {ord.start} a {ord.end}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top min-w-[220px]">
                            <div className="font-semibold text-[var(--ink)]">{ord.client}</div>
                            <div className="text-xs text-[var(--ink-secondary)]">{ord.address}</div>
                          </td>
                          <td className="py-3 px-3 align-top whitespace-nowrap text-xs">
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--fill)] text-[var(--ink)] font-medium">
                              {ord.zone}
                            </span>
                          </td>
                          <td className="py-3 px-3 align-top whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                ord.status === 'Entregado'
                                  ? 'bg-[var(--green-tint)] text-[var(--green)]'
                                  : ord.status === 'Entrega fallida' || ord.status === 'Cancelado'
                                    ? 'bg-[var(--red-tint)] text-[var(--red)]'
                                    : late
                                      ? 'bg-[var(--orange-tint)] text-[var(--orange)]'
                                      : 'bg-[var(--fill)] text-[var(--ink)]'
                              }`}
                            >
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 align-top whitespace-nowrap">
                            {['Pendiente de asignación', 'Asignado'].includes(ord.status) ? (
                              <select
                                aria-label={`Asignar conductor al pedido ${ord.id}`}
                                value={ord.driver ?? ''}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  if (v) assignOrderToDriver(ord.id, v);
                                }}
                                className="text-xs bg-[var(--fill)] rounded-lg px-2 py-1 text-[var(--ink)]"
                              >
                                <option value="">Sin asignar</option>
                                {state.drivers.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-xs text-[var(--ink)] font-medium">
                                {drv?.name || 'Sin asignar'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top whitespace-nowrap">
                            {ord.codAmount > 0 ? (
                              <div>
                                <div className="font-mono-data text-xs font-semibold text-[var(--ink)]">
                                  S/ {ord.codAmount.toFixed(2)}
                                </div>
                                <div
                                  className={`text-[11px] ${
                                    ord.codCollected ? 'text-[var(--green)]' : 'text-[var(--orange)]'
                                  }`}
                                >
                                  {ord.codCollected ? 'Cobrado' : ord.paymentMethod}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-[var(--ink-secondary)]">Online</span>
                            )}
                          </td>
                          <td className="py-3 pl-3 align-top whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {ord.addressVerified === false ? (
                                <button
                                  type="button"
                                  onClick={() => manualVerifyAddress(ord.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--orange-tint)] text-[var(--orange)] cursor-pointer"
                                >
                                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                                  Validar pin
                                </button>
                              ) : (
                                <span className="text-xs text-[var(--green)] inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Pin OK
                                </span>
                              )}
                              <a
                                href={`#track/${code}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--fill)] text-[var(--ink)] hover:bg-[var(--fill-hover)]"
                                title="Abrir seguimiento público"
                              >
                                <Share2 className="w-3 h-3" aria-hidden="true" />
                                Track
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'cod' && (
            <div className="space-y-5">
              <div className="apple-card rounded-[22px] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--sep)] overflow-hidden">
                <div className="p-5">
                  <div className="text-xs text-[var(--ink-secondary)]">Total COD de la jornada</div>
                  <div className="font-mono-data text-3xl font-semibold text-[var(--ink)] mt-1">
                    S/ {fleetMetrics.codTotal.toFixed(2)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[var(--green)]">Cobrado y liquidable</div>
                  <div className="font-mono-data text-3xl font-semibold text-[var(--green)] mt-1">
                    S/ {fleetMetrics.codCollected.toFixed(2)}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[var(--orange)]">Pendiente en ruta</div>
                  <div className="font-mono-data text-3xl font-semibold text-[var(--orange)] mt-1">
                    S/ {fleetMetrics.codPending.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="apple-card rounded-[22px] p-5 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                  Liquidación contra entrega por repartidor (S/)
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--sep)] text-xs text-[var(--ink-secondary)]">
                        <th className="py-2.5 pr-3 font-semibold">Repartidor</th>
                        <th className="py-2.5 px-3 font-semibold">Placa</th>
                        <th className="py-2.5 px-3 font-semibold">Zona</th>
                        <th className="py-2.5 px-3 font-semibold">Efectivo cobrado</th>
                        <th className="py-2.5 px-3 font-semibold">Yape / Plin</th>
                        <th className="py-2.5 px-3 font-semibold">Total rendido</th>
                        <th className="py-2.5 pl-3 font-semibold">Por cobrar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--sep)]">
                      {codByDriver.map((row) => (
                        <tr key={row.driver.id}>
                          <td className="py-3 pr-3 font-semibold text-[var(--ink)]">
                            {row.driver.name}
                          </td>
                          <td className="py-3 px-3 font-mono-data text-xs text-[var(--ink-secondary)]">
                            {row.plate}
                          </td>
                          <td className="py-3 px-3 text-xs">{row.driver.zone}</td>
                          <td className="py-3 px-3 font-mono-data text-xs">
                            S/ {row.cashCollected.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 font-mono-data text-xs">
                            S/ {row.digitalCollected.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 font-mono-data text-xs font-semibold text-[var(--green)]">
                            S/ {row.collectedTotal.toFixed(2)}
                          </td>
                          <td className="py-3 pl-3 font-mono-data text-xs font-semibold text-[var(--orange)]">
                            S/ {row.pending.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'incidencias' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 apple-card rounded-[22px] divide-y divide-[var(--sep)] overflow-hidden">
                {state.incidents.map((inc) => {
                  const drv = state.drivers.find((d) => d.id === inc.driver);
                  const isTraffic = ['Tráfico intenso', 'Accidente o bloqueo vial'].includes(
                    inc.type
                  );
                  return (
                    <div key={inc.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-data text-xs font-semibold text-[var(--ink-secondary)]">
                            INC-{inc.id}
                          </span>
                          <span className="text-sm font-semibold text-[var(--ink)]">{inc.type}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            inc.status === 'Resuelta'
                              ? 'bg-[var(--green-tint)] text-[var(--green)]'
                              : inc.status === 'Abierta'
                                ? 'bg-[var(--orange-tint)] text-[var(--orange)]'
                                : 'bg-[var(--fill)] text-[var(--ink)]'
                          }`}
                        >
                          {inc.status}
                        </span>
                      </div>

                      <p className="text-sm text-[var(--ink-secondary)]">{inc.description}</p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <span className="text-[var(--ink-secondary)]">
                          <strong className="text-[var(--ink)]">{drv?.name}</strong> ·{' '}
                          <span className="font-mono-data">{inc.time}</span>
                        </span>

                        <div className="flex flex-wrap gap-2">
                          {isTraffic && drv && inc.status !== 'Resuelta' && (
                            <button
                              type="button"
                              onClick={() => toggleDriverAlternativeRoute(drv.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--orange-bright)] text-white cursor-pointer"
                            >
                              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                              {drv.alternative ? 'Quitar desvío' : 'Activar desvío DVRP'}
                            </button>
                          )}
                          {inc.status !== 'Resuelta' && (
                            <button
                              type="button"
                              onClick={() => resolveIncident(inc.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--green-bright)] text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Resolver
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleCreateIncident}
                className="lg:col-span-5 apple-card rounded-[22px] p-5 space-y-4"
              >
                <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                  Registrar incidencia vial
                </h2>

                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Tipo de evento
                  <select
                    value={incForm.type}
                    onChange={(e) => setIncForm({ ...incForm, type: e.target.value })}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--surface-subtle)] text-sm text-[var(--ink)]"
                  >
                    <option value="Tráfico intenso">Tráfico intenso</option>
                    <option value="Accidente o bloqueo vial">Accidente o bloqueo vial</option>
                    <option value="Cliente ausente">Cliente ausente</option>
                    <option value="Dirección incompleta SJL">Dirección incompleta SJL</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Conductor involucrado
                  <select
                    value={incForm.driver}
                    onChange={(e) => setIncForm({ ...incForm, driver: Number(e.target.value) })}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--surface-subtle)] text-sm text-[var(--ink)]"
                  >
                    {state.drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.zone})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Detalle operativo
                  <textarea
                    required
                    rows={3}
                    value={incForm.description}
                    onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                    placeholder="Ej. Congestión en Av. Próceres altura Estación San Carlos."
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--surface-subtle)] text-sm text-[var(--ink)]"
                  />
                </label>

                <button
                  type="submit"
                  className="lt-btn-press w-full py-3 rounded-full text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  Guardar incidencia
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
