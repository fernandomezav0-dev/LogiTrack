import React, { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';

interface PricingSectionProps {
  onOpenTower: () => void;
}

interface PlanSpec {
  code: string;
  name: string;
  monthly: number;
  summary: string;
  recommended?: boolean;
  cta: string;
  items: string[];
}

const PLANS: PlanSpec[] = [
  {
    code: 'Entrada',
    name: 'Emprendedor',
    monthly: 0,
    summary: 'Para negocios que inician envíos en Lima con flota propia pequeña.',
    cta: 'Probar plan gratis',
    items: [
      'Hasta 2 vehículos activos',
      '50 pedidos mensuales incluidos',
      'WebTracker básico sin descargas',
      'App Repartidor Android en modo oscuro'
    ]
  },
  {
    code: 'Recomendado',
    name: 'MYPE Pro',
    monthly: 149,
    summary: 'Operación diaria completa para comercios en San Juan de Lurigancho y Lima.',
    recommended: true,
    cta: 'Abrir Torre de Control',
    items: [
      'Hasta 8 vehículos en paralelo',
      'Motor de optimización Clarke y Wright + DVRP',
      'Pin GPS SJL (Bot WhatsApp próximamente)',
      'Cuadre diario contra entrega en soles'
    ]
  },
  {
    code: 'Escala',
    name: 'Flota Escala',
    monthly: 349,
    summary: 'Para distribuidoras y tiendas en expansión con múltiples almacenes.',
    cta: 'Explorar Torre de Control',
    items: [
      'Vehículos y repartidores ilimitados',
      'Integración API con tiendas e-commerce',
      'Reportes mensuales de kilómetros y CO2',
      'Soporte operativo prioritario'
    ]
  }
];

export const PricingSection: React.FC<PricingSectionProps> = ({ onOpenTower }) => {
  const [annual, setAnnual] = useState(false);

  return (
    <section id="planes" className="py-20 lg:py-24 bg-[var(--bg-grouped)] text-[var(--ink)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              Planes en soles
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)]">
              Elige según el tamaño de tu flota.
            </h2>
            <p className="text-base text-[var(--ink-secondary)]">
              Sin contratos largos ni cargos ocultos. Cambia entre facturación mensual o anual
              prepagada.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--fill)] self-start md:self-auto"
            role="group"
            aria-label="Frecuencia de facturación"
          >
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                !annual
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                annual
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              Anual
              <span className="font-mono-data text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--green-tint)] text-[var(--green)]">
                -20%
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PLANS.map((plan) => {
            const price = annual ? Math.round(plan.monthly * 0.8) : plan.monthly;
            const isRec = Boolean(plan.recommended);

            return (
              <div
                key={plan.name}
                className={`lt-hover-lift apple-card rounded-[24px] p-7 flex flex-col justify-between gap-7 ${
                  isRec ? 'ring-2 ring-[var(--accent)]' : ''
                }`}
              >
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <span
                      className={`text-xs font-semibold uppercase tracking-[0.06em] block ${
                        isRec ? 'text-[var(--accent)]' : 'text-[var(--ink-tertiary)]'
                      }`}
                    >
                      {plan.code}
                    </span>
                    <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                      {plan.name}
                    </h3>
                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {plan.summary}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[var(--sep)]">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono-data text-4xl font-semibold tracking-tight text-[var(--ink)]">
                        S/ {price}
                      </span>
                      <span className="text-sm text-[var(--ink-secondary)]">/ mes</span>
                    </div>
                  </div>

                  <ul className="space-y-3 text-sm text-[var(--ink)]">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check
                          className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onOpenTower}
                  className={`lt-btn-press w-full inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-full text-sm font-semibold cursor-pointer ${
                    isRec
                      ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                      : 'bg-[var(--fill)] text-[var(--ink)] hover:bg-[var(--fill-hover)]'
                  }`}
                >
                  {plan.cta}
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
