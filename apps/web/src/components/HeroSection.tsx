import React from 'react';
import { ChevronRight, Download, Route } from 'lucide-react';
import type { ZoneKey } from '@shared/core/limaData.mjs';
import { useLogiTrack } from '@/store/LogiTrackContext';
import { useTheme } from '@/store/ThemeContext';
import { LimaMap } from './LimaMap';

interface HeroSectionProps {
  onOpenTower: () => void;
  onOpenApkModal: () => void;
}

const ZONES: ZoneKey[] = ['Toda Lima', 'SJL', 'Lima Moderna'];

export const HeroSection: React.FC<HeroSectionProps> = ({ onOpenTower, onOpenApkModal }) => {
  const {
    state,
    optimization,
    selectedZone,
    setSelectedZone,
    runCwsOptimization,
    hasDriverTrafficOrDelay
  } = useLogiTrack();
  const { theme } = useTheme();

  const trafficDrivers = state.drivers
    .filter((d) => hasDriverTrafficOrDelay(d.id))
    .map((d) => d.id);

  const activeOrderCount = state.orders.filter((o) =>
    ['Asignado', 'En camino', 'En destino'].includes(o.status)
  ).length;

  return (
    <section id="inicio" className="bg-[var(--bg)] text-[var(--ink)] pt-24 pb-16 lg:pt-28 lg:pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-7">
            <div className="anim-hero-lead space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                Última milla · Lima y San Juan de Lurigancho
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold text-[var(--ink)]">
                Despacho y rutas en vivo para flotas de Lima.
              </h1>
              <p className="text-base sm:text-[17px] text-[var(--ink-secondary)] max-w-[52ch] leading-relaxed">
                Coordina tu torre de control en web, la app del repartidor en ruta y el seguimiento
                para el comprador. Optimiza recorridos con Clarke y Wright, confirma pines GPS de
                pasajes sin numeración y cuadra cobros contra entrega en soles.
              </p>
            </div>

            <div className="anim-hero-support flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenTower}
                className="lt-btn-press inline-flex items-center justify-center gap-1.5 px-6 py-3 rounded-full text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Abrir Torre de Control
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenApkModal}
                className="lt-btn-press inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-medium text-[var(--ink)] bg-[var(--fill)] hover:bg-[var(--fill-hover)] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                Descargar APK v2.0
              </button>
            </div>

            <div className="anim-hero-support pt-6 border-t border-[var(--sep)] grid grid-cols-3 gap-4 sm:gap-7">
              <div>
                <div className="font-mono-data text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap">
                  53%
                </div>
                <p className="mt-1 text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-snug">
                  Del costo logístico en última milla
                </p>
              </div>
              <div>
                <div className="font-mono-data text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--green)] whitespace-nowrap">
                  -77.9%
                </div>
                <p className="mt-1 text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-snug">
                  Tiempo de consulta (42.5 s a 9.4 s)
                </p>
              </div>
              <div>
                <div className="font-mono-data text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap">
                  86.5<span className="text-sm font-normal text-[var(--ink-tertiary)]"> / 100</span>
                </div>
                <p className="mt-1 text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-snug">
                  Puntaje de usabilidad validado
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="apple-card rounded-[24px] overflow-hidden shadow-[var(--shadow-float)]">
              <div className="px-5 py-3.5 bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
                  <span
                    className="w-2 h-2 rounded-full bg-[var(--green-bright)] anim-live-dot shrink-0"
                    aria-hidden="true"
                  />
                  <span>Almacén Central SJL</span>
                  <span className="text-[var(--ink-tertiary)]">· {activeOrderCount} activos</span>
                </div>

                <div
                  className="inline-flex items-center rounded-lg bg-[var(--fill)] p-0.5"
                  role="group"
                  aria-label="Seleccionar zona del mapa"
                >
                  {ZONES.map((z) => {
                    const active = selectedZone === z;
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setSelectedZone(z)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all duration-150 cursor-pointer ${
                          active
                            ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {z}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative">
                <LimaMap
                  theme={theme}
                  zone={selectedZone}
                  orders={state.orders}
                  drivers={state.drivers}
                  vehicles={state.vehicles}
                  cwsApplied={state.cwsApplied}
                  consolidatedRoutes={optimization.consolidatedRoutes}
                  trafficDriverIds={trafficDrivers}
                  heightClass="h-[340px] sm:h-[390px]"
                  compactControls
                />

                <div className="pointer-events-none absolute top-3 left-3 z-[400]">
                  <span className="apple-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--ink)] shadow-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                    {state.cwsApplied
                      ? `Rutas consolidadas · -${optimization.savedPct}%`
                      : '5 unidades en ruta'}
                  </span>
                </div>
              </div>

              <div className="px-5 py-4 bg-[var(--surface)] flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                  <div>
                    <span className="text-[var(--ink-secondary)] block">Recorrido CWS</span>
                    <span className="font-mono-data text-sm font-semibold text-[var(--ink)]">
                      {optimization.naiveKm} km →{' '}
                      <span className="text-[var(--green)]">{optimization.optimizedKm} km</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ink-secondary)] block">Ahorro</span>
                    <span className="font-mono-data text-sm font-semibold text-[var(--green)]">
                      -{optimization.savedKm} km ({optimization.savedPct}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ink-secondary)] block">CO2 evitado</span>
                    <span className="font-mono-data text-sm font-semibold text-[var(--ink)]">
                      {optimization.co2SavedKg} kg
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={runCwsOptimization}
                  className="lt-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent)] hover:opacity-90 cursor-pointer shrink-0"
                >
                  <Route className="w-3.5 h-3.5" aria-hidden="true" />
                  {state.cwsApplied ? 'Recalcular CWS' : 'Optimizar CWS'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
