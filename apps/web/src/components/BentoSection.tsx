import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw,
  Truck,
  CheckCircle2,
  MessageSquare,
  Moon,
  Navigation,
  Wallet
} from 'lucide-react';
import { useLogiTrack, type CapabilityToggles } from '@/store/LogiTrackContext';

function useInViewOnce(threshold = 0.25) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, visible };
}

function useAnimatedNumber(target: number, active: boolean, durationMs = 850, decimals = 1) {
  const [val, setVal] = useState(target);

  useEffect(() => {
    if (!active) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVal(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Number((target * eased).toFixed(decimals)));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setVal(target);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, active, durationMs, decimals]);

  return val;
}

const TOGGLE_ITEMS: Array<{
  key: keyof CapabilityToggles;
  label: string;
  detail: string;
  upcoming?: boolean;
  iconColor: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    key: 'driverDarkMode',
    label: 'Modo oscuro para repartidor',
    detail: 'Alto contraste en pantalla OLED para ruta diurna o nocturna.',
    iconColor: '#5856D6',
    icon: Moon
  },
  {
    key: 'dvrpLiveRecalc',
    label: 'Recálculo DVRP por congestión',
    detail: 'Sugiere desvío alterno en un toque ante tráfico.',
    iconColor: '#007AFF',
    icon: Navigation
  },
  {
    key: 'codControl',
    label: 'Cuadre contra entrega COD',
    detail: 'Separa efectivo, Yape o Plin por cada vehículo.',
    iconColor: '#34C759',
    icon: Wallet
  },
  {
    key: 'whatsappBotSjl',
    label: 'Bot automático WhatsApp SJL',
    detail: 'En construcción. Hoy el pin GPS se confirma manualmente.',
    upcoming: true,
    iconColor: '#FF9500',
    icon: MessageSquare
  }
];

export const BentoSection: React.FC = () => {
  const {
    state,
    optimization,
    toggles,
    toggleCapability,
    selectedDriverId,
    setSelectedDriverId,
    hasDriverTrafficOrDelay,
    runCwsOptimization
  } = useLogiTrack();

  const chartView = useInViewOnce(0.2);
  const metricsView = useInViewOnce(0.25);

  const searchReduction = useAnimatedNumber(77.9, metricsView.visible, 840, 1);
  const susScore = useAnimatedNumber(86.5, metricsView.visible, 900, 1);
  const trafficDetection = useAnimatedNumber(100, metricsView.visible, 780, 0);

  const chartSeries = useMemo(() => {
    const steps = 8;
    const naiveMax = Math.max(optimization.naiveKm, 10);
    const optMax = Math.max(optimization.optimizedKm, 6);
    const empirical: number[] = [];
    const optimized: number[] = [];

    for (let i = 0; i < steps; i++) {
      const t = (i + 1) / steps;
      const empCurve = Math.pow(t, 0.92) * naiveMax;
      const optCurve = Math.pow(t, 0.86) * optMax * (toggles.dvrpLiveRecalc ? 1 : 1.09);
      empirical.push(Number(empCurve.toFixed(1)));
      optimized.push(Number(Math.min(empCurve, optCurve).toFixed(1)));
    }
    return { empirical, optimized, maxVal: Math.ceil(naiveMax * 1.1) };
  }, [optimization.naiveKm, optimization.optimizedKm, toggles.dvrpLiveRecalc]);

  const svgPoints = useMemo(() => {
    const width = 460;
    const height = 160;
    const padX = 14;
    const padTop = 14;
    const padBottom = 18;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const count = chartSeries.empirical.length;

    const toCoords = (vals: number[]) =>
      vals.map((v, i) => {
        const x = padX + (i / (count - 1)) * innerW;
        const y = padTop + innerH - (v / chartSeries.maxVal) * innerH;
        return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
      });

    const empPts = toCoords(chartSeries.empirical);
    const optPts = toCoords(chartSeries.optimized);

    const linePath = (pts: Array<{ x: number; y: number }>) =>
      pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

    const areaPath = (pts: Array<{ x: number; y: number }>) =>
      `${linePath(pts)} L ${pts[pts.length - 1].x} ${height - padBottom} L ${pts[0].x} ${height - padBottom} Z`;

    return {
      width,
      height,
      empLine: linePath(empPts),
      optLine: linePath(optPts),
      optArea: areaPath(optPts),
      lastEmp: empPts[empPts.length - 1],
      lastOpt: optPts[optPts.length - 1]
    };
  }, [chartSeries]);

  return (
    <div className="bg-[var(--bg-grouped)] text-[var(--ink)]">
      {/* Section 1: Problem inset grouped ledger */}
      <section id="problema" className="py-16 lg:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5 space-y-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                Diagnóstico en Lima
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)]">
                La desconexión diaria frena cada despacho.
              </h2>
              <p className="text-[var(--ink-secondary)] text-base leading-relaxed">
                En Perú más del 95% de empresas son mypes y el 74% de compras digitales se hacen
                desde el celular. Aún así, muchas operaciones siguen repartiendo entre hojas Excel
                y chats sueltos.
              </p>
            </div>

            <div className="lg:col-span-7 apple-card rounded-[22px] divide-y divide-[var(--sep)] overflow-hidden">
              <div className="p-6 grid grid-cols-1 sm:grid-cols-12 gap-3 items-baseline">
                <div className="sm:col-span-4">
                  <div className="text-base font-semibold text-[var(--ink)]">Gestor de almacén</div>
                  <div className="font-mono-data text-xs text-[var(--red)] font-medium mt-0.5">
                    42.5 s por consulta manual
                  </div>
                </div>
                <p className="sm:col-span-8 text-sm text-[var(--ink-secondary)] leading-relaxed">
                  Traza rutas por intuición cada mañana, llama para ubicar unidades y cuadra el
                  efectivo contra entrega en cuadernos al final del turno.
                </p>
              </div>

              <div className="p-6 grid grid-cols-1 sm:grid-cols-12 gap-3 items-baseline">
                <div className="sm:col-span-4">
                  <div className="text-base font-semibold text-[var(--ink)]">Repartidor en calle</div>
                  <div className="font-mono-data text-xs text-[var(--orange)] font-medium mt-0.5">
                    5 toques para desviar ruta
                  </div>
                </div>
                <p className="sm:col-span-8 text-sm text-[var(--ink-secondary)] leading-relaxed">
                  Pierde minutos buscando manzanas y lotes sin numeración en San Juan de Lurigancho
                  y sufre reflejos con pantallas claras en ruta.
                </p>
              </div>

              <div className="p-6 grid grid-cols-1 sm:grid-cols-12 gap-3 items-baseline">
                <div className="sm:col-span-4">
                  <div className="text-base font-semibold text-[var(--ink)]">Comprador final</div>
                  <div className="font-mono-data text-xs text-[var(--accent)] font-medium mt-0.5">
                    74% compra desde el móvil
                  </div>
                </div>
                <p className="sm:col-span-8 text-sm text-[var(--ink-secondary)] leading-relaxed">
                  Espera todo el día sin ventana horaria real y abre la puerta sin ver nombre ni
                  placa, generando entregas fallidas evitables.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Apple Bento Workspace */}
      <section id="capacidades" className="pb-20 lg:pb-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                Motor de optimización
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)]">
                Capacidades pensadas para calles de Lima.
              </h2>
              <p className="text-[var(--ink-secondary)] text-sm sm:text-base">
                Todo el sistema comparte un mismo núcleo de cálculo y sincronización continua.
              </p>
            </div>
            <button
              type="button"
              onClick={runCwsOptimization}
              className="lt-btn-press self-start md:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-[var(--ink)] text-[var(--bg)] hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Ejecutar Clarke y Wright
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Tile 1: Clean Apple Health Chart */}
            <div
              ref={chartView.ref}
              className="lg:col-span-7 apple-card rounded-[24px] p-6 sm:p-7 flex flex-col justify-between gap-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                    Reducción de kilómetros CWS + DVRP
                  </h3>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    Distancia acumulada empírica frente a consolidación de paradas.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                    <span className="w-2.5 h-0.5 rounded-full bg-[var(--ink-tertiary)] inline-block" />
                    Empírico
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--accent)]">
                    <span className="w-2.5 h-0.5 rounded-full bg-[var(--accent)] inline-block" />
                    CWS + DVRP
                  </span>
                </div>
              </div>

              <div className="w-full overflow-hidden rounded-[18px] bg-[var(--surface-subtle)] p-4">
                <svg
                  viewBox={`0 0 ${svgPoints.width} ${svgPoints.height}`}
                  className="w-full h-44 sm:h-48 overflow-visible"
                  role="img"
                  aria-label="Comparación de kilómetros entre ruteo empírico y algoritmo Clarke y Wright"
                >
                  <defs>
                    <linearGradient id="appleCwsArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {[0.25, 0.5, 0.75].map((ratio) => {
                    const y = 14 + (160 - 32) * ratio;
                    return (
                      <line
                        key={ratio}
                        x1="14"
                        x2={svgPoints.width - 14}
                        y1={y}
                        y2={y}
                        stroke="var(--sep)"
                        strokeDasharray="3 4"
                      />
                    );
                  })}

                  <path
                    d={svgPoints.optArea}
                    fill="url(#appleCwsArea)"
                    style={{
                      opacity: chartView.visible ? 1 : 0,
                      transition: 'opacity 500ms cubic-bezier(0.23, 1, 0.32, 1) 120ms'
                    }}
                  />

                  <path
                    d={svgPoints.empLine}
                    fill="none"
                    stroke="var(--ink-tertiary)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />

                  <path
                    d={svgPoints.optLine}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={100}
                    style={{
                      strokeDasharray: 100,
                      strokeDashoffset: chartView.visible ? 0 : 100,
                      transition: 'stroke-dashoffset 700ms cubic-bezier(0.23, 1, 0.32, 1)'
                    }}
                  />

                  <circle cx={svgPoints.lastEmp.x} cy={svgPoints.lastEmp.y} r="4" fill="var(--ink-tertiary)" />
                  <circle
                    cx={svgPoints.lastOpt.x}
                    cy={svgPoints.lastOpt.y}
                    r="5.5"
                    fill="var(--accent)"
                    stroke="var(--surface)"
                    strokeWidth="2"
                  />
                </svg>
              </div>

              <div className="pt-2 border-t border-[var(--sep)] grid grid-cols-3 gap-4">
                <div>
                  <span className="text-xs text-[var(--ink-secondary)] block">Ruta base</span>
                  <span className="font-mono-data text-base font-semibold text-[var(--ink)]">
                    {optimization.naiveKm} km
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[var(--ink-secondary)] block">Optimizado CWS</span>
                  <span className="font-mono-data text-base font-semibold text-[var(--green)]">
                    {optimization.optimizedKm} km (-{optimization.savedPct}%)
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[var(--ink-secondary)] block">Tiempo y CO2</span>
                  <span className="font-mono-data text-base font-semibold text-[var(--ink)]">
                    {optimization.savedMinutes} min · {optimization.co2SavedKg} kg
                  </span>
                </div>
              </div>
            </div>

            {/* Tile 2: Authentic iOS Settings Grouped Switches */}
            <div className="lg:col-span-5 apple-card rounded-[24px] p-6 sm:p-7 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                  Controles en vivo
                </h3>
                <p className="text-sm text-[var(--ink-secondary)]">
                  Activa módulos operativos en el simulador de ruta.
                </p>
              </div>

              <div className="rounded-[18px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] overflow-hidden">
                {TOGGLE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const checked = toggles[item.key];
                  const isUpcoming = Boolean(item.upcoming);
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 text-white"
                          style={{ backgroundColor: item.iconColor }}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[var(--ink)] leading-snug">
                            {item.label}
                          </div>
                          <div className="text-xs text-[var(--ink-secondary)] leading-snug mt-0.5">
                            {item.detail}
                          </div>
                        </div>
                      </div>

                      {isUpcoming ? (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--orange-tint)] text-[var(--orange)] shrink-0">
                          Próximamente
                        </span>
                      ) : (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          aria-label={item.label}
                          onClick={() => toggleCapability(item.key)}
                          className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                            checked ? 'bg-[var(--green-bright)]' : 'bg-[var(--fill)]'
                          }`}
                        >
                          <span
                            className={`inline-block h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
                              checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tile 3: Open Typography Validation Scorecard (no 4 nested boxes) */}
            <div
              ref={metricsView.ref}
              className="lg:col-span-4 apple-card rounded-[24px] p-6 sm:p-7 flex flex-col justify-between gap-5"
            >
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                  Usabilidad validada
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Pruebas de campo (n = 10) en Lima con gestores, repartidores y compradores.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-5 pt-2 border-t border-[var(--sep)]">
                <div>
                  <div className="font-mono-data text-2xl font-semibold text-[var(--green)]">
                    -{searchReduction.toFixed(1)}%
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-snug">
                    Búsqueda de retrasos (42.5 s a 9.4 s)
                  </div>
                </div>
                <div>
                  <div className="font-mono-data text-2xl font-semibold text-[var(--ink)]">
                    {susScore.toFixed(1)}
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-snug">
                    Puntaje SUS (subió desde 64.0)
                  </div>
                </div>
                <div>
                  <div className="font-mono-data text-2xl font-semibold text-[var(--ink)]">
                    5 → 1
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-snug">
                    Toques para cambiar ruta
                  </div>
                </div>
                <div>
                  <div className="font-mono-data text-2xl font-semibold text-[var(--accent)]">
                    {trafficDetection}%
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-snug">
                    Detección de congestión
                  </div>
                </div>
              </div>
            </div>

            {/* Tile 4: Top CWS Savings Pairs (clean Apple grouped list, replaces terminal aesthetic) */}
            <div className="lg:col-span-4 apple-card rounded-[24px] p-6 sm:p-7 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                  Pares consolidados CWS
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Combinaciones de entrega con mayor reducción de distancia desde SJL.
                </p>
              </div>

              <div className="rounded-[16px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] overflow-hidden">
                {optimization.topSavings.slice(0, 4).map((pair, index) => (
                  <div
                    key={`${pair.i}-${pair.j}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-[var(--ink-tertiary)] block">
                        Prioridad {index + 1}
                      </span>
                      <span className="font-medium text-[var(--ink)] truncate block">
                        {pair.fromClient} ↔ {pair.toClient}
                      </span>
                    </div>
                    <span className="font-mono-data font-semibold text-[var(--green)] shrink-0">
                      +{pair.savingKm} km
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Tile 5: Active Fleet Grouped Selector */}
            <div className="lg:col-span-4 apple-card rounded-[24px] p-6 sm:p-7 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                  Flota activa en Lima
                </h3>
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {state.drivers.length} unidades
                </span>
              </div>

              <div className="rounded-[16px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] overflow-hidden">
                {state.drivers.map((drv) => {
                  const vehicle = state.vehicles.find((v) => v.id === drv.vehicle);
                  const hasAlert = hasDriverTrafficOrDelay(drv.id) && !drv.alternative;
                  const isSelected = selectedDriverId === drv.id;

                  return (
                    <button
                      key={drv.id}
                      type="button"
                      onClick={() => setSelectedDriverId(drv.id)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent-tint)]'
                          : 'hover:bg-[var(--fill)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[var(--accent)] text-white'
                              : 'bg-[var(--surface)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[var(--ink)] truncate">
                            {drv.name}
                          </div>
                          <div className="font-mono-data text-[11px] text-[var(--ink-secondary)] flex items-center gap-1 whitespace-nowrap truncate">
                            <span>{vehicle?.plate}</span>
                            <span>·</span>
                            <span className="truncate">{drv.zone}</span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                          hasAlert
                            ? 'bg-[var(--orange-tint)] text-[var(--orange)]'
                            : drv.alternative
                              ? 'bg-[var(--green-tint)] text-[var(--green)]'
                              : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {hasAlert ? (
                          'Tráfico'
                        ) : drv.alternative ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            DVRP
                          </>
                        ) : (
                          'En ruta'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
