import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  LocateFixed,
  MapPin,
  MessageSquare,
  Moon,
  Phone,
  ShieldCheck,
  Sun
} from 'lucide-react';
import { useLogiTrack } from '@/store/LogiTrackContext';
import { useTheme } from '@/store/ThemeContext';
import { BrandLogo } from './BrandLogo';
import { LimaMap } from './LimaMap';

interface PublicTrackerViewProps {
  trackingCode: string;
  onBackToPortal: () => void;
  onOpenTower: () => void;
}

const STEPS = ['Asignado', 'En camino', 'En destino', 'Entregado'] as const;

export const PublicTrackerView: React.FC<PublicTrackerViewProps> = ({
  trackingCode,
  onBackToPortal,
  onOpenTower
}) => {
  const { state, manualVerifyAddress } = useLogiTrack();
  const { theme, isDark, toggleTheme } = useTheme();
  const [pinBusy, setPinBusy] = useState(false);

  const normalizedCode = trackingCode.trim().toUpperCase();

  const order = useMemo(
    () =>
      state.orders.find(
        (o) =>
          o.trackingCode.toUpperCase() === normalizedCode ||
          `LT-${o.id}` === normalizedCode ||
          String(o.id) === normalizedCode
      ) || state.orders[0],
    [state.orders, normalizedCode]
  );

  const driver = state.drivers.find((d) => d.id === order?.driver) || null;
  const vehicle = state.vehicles.find((v) => v.id === order?.vehicle) || null;

  const currentStepIdx = useMemo(() => {
    if (!order) return 0;
    if (order.status === 'Entregado') return 3;
    if (order.status === 'En destino') return 2;
    if (order.status === 'En camino') return 1;
    return 0;
  }, [order]);

  const handleConfirmPinWithBrowserGps = () => {
    if (!order) return;
    if (!('geolocation' in navigator)) {
      manualVerifyAddress(order.id);
      return;
    }
    setPinBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPinBusy(false);
        manualVerifyAddress(order.id, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
      },
      () => {
        setPinBusy(false);
        manualVerifyAddress(order.id);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  if (!order) {
    return (
      <div className="min-h-screen bg-[var(--bg-grouped)] text-[var(--ink)] flex flex-col items-center justify-center p-6">
        <p className="font-display text-2xl font-semibold">Pedido no encontrado</p>
        <button
          type="button"
          onClick={onBackToPortal}
          className="mt-4 px-5 py-2.5 rounded-full bg-[var(--accent)] text-white text-sm font-semibold cursor-pointer"
        >
          Volver a LogiTrack
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-grouped)] text-[var(--ink)] flex flex-col">
      <header className="sticky top-0 z-40 apple-glass border-b border-[var(--sep)]">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="#inicio"
              onClick={(e) => {
                e.preventDefault();
                onBackToPortal();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--fill)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--fill-hover)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Portal
            </a>
            <BrandLogo />
          </div>

          <div className="flex items-center gap-2">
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
              onClick={onOpenTower}
              className="lt-btn-press hidden sm:inline-flex px-4 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              Torre Gestor
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto px-4 py-6 sm:py-8 space-y-5 flex-1">
        <section className="apple-card rounded-[24px] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono-data text-xs font-semibold text-[var(--accent)]">
                Seguimiento en vivo · {order.trackingCode}
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)] mt-1">
                Pedido para {order.client}
              </h1>
              <p className="text-sm text-[var(--ink-secondary)] mt-1">
                Ventana estimada: <span className="font-mono-data font-medium">{order.start} a {order.end}</span> · {order.packages} bulto(s)
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="inline-block text-xs font-semibold px-3.5 py-1.5 rounded-full bg-[var(--accent-tint)] text-[var(--accent)]">
                {order.status}
              </span>
              {order.codAmount > 0 && (
                <div className="mt-2 font-mono-data text-xs font-semibold text-[var(--orange)]">
                  {order.codCollected
                    ? `COD cobrado: S/ ${order.codAmount.toFixed(2)}`
                    : `${order.paymentMethod}: S/ ${order.codAmount.toFixed(2)}`}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[var(--sep)]">
            {STEPS.map((step, idx) => {
              const reached = idx <= currentStepIdx;
              return (
                <div key={step} className="space-y-1.5">
                  <div
                    className={`h-1.5 w-full rounded-full ${
                      reached ? 'bg-[var(--green-bright)]' : 'bg-[var(--fill)]'
                    }`}
                  />
                  <div
                    className={`text-[11px] sm:text-xs font-medium ${
                      reached ? 'text-[var(--ink)]' : 'text-[var(--ink-tertiary)]'
                    }`}
                  >
                    {step}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="apple-card rounded-[24px] overflow-hidden">
          <div className="px-5 py-3 bg-[var(--surface-subtle)] flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--ink)]">Mapa en vivo · {order.zone}</span>
            <span className="text-[var(--ink-secondary)]">Actualización continua</span>
          </div>
          <LimaMap
            theme={theme}
            zone={order.zone}
            orders={state.orders}
            drivers={state.drivers}
            vehicles={state.vehicles}
            focusedOrderId={order.id}
            heightClass="h-[310px] sm:h-[360px]"
          />
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="apple-card rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green)]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Repartidor verificado
              </span>
              <span className="font-mono-data text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--fill)] text-[var(--ink)]">
                {vehicle?.plate || 'Por asignar'}
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[var(--accent)] text-white font-semibold text-base flex items-center justify-center shrink-0">
                {driver
                  ? driver.name
                      .split(' ')
                      .map((x) => x[0])
                      .join('')
                      .slice(0, 2)
                  : 'LT'}
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold text-[var(--ink)]">
                  {driver?.name || 'Unidad pendiente de asignación'}
                </div>
                <div className="text-xs text-[var(--ink-secondary)]">
                  {vehicle ? `${vehicle.type} · Placa verificada` : 'Se asignará al salir de almacén'}
                </div>
              </div>
            </div>

            {driver?.phone && (
              <a
                href={`tel:${driver.phone.replace(/\s+/g, '')}`}
                className="lt-btn-press w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[var(--fill)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--fill-hover)]"
              >
                <Phone className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                Llamar al repartidor ({driver.phone})
              </a>
            )}
          </section>

          <section className="apple-card rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                <MapPin className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                Punto de entrega
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--orange-tint)] text-[var(--orange)]">
                WhatsApp Bot · Próximamente
              </span>
            </div>

            <p className="text-sm font-medium text-[var(--ink)]">{order.address}</p>
            {order.informalHint && (
              <p className="text-xs text-[var(--ink-secondary)] bg-[var(--surface-subtle)] p-3 rounded-[12px]">
                Referencia: {order.informalHint}
              </p>
            )}

            {order.addressVerified ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green)] pt-1">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Coordenadas GPS confirmadas para esta entrega
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConfirmPinWithBrowserGps}
                disabled={pinBusy}
                className="lt-btn-press w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-full text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                {pinBusy ? 'Leyendo coordenadas...' : 'Confirmar mi pin GPS desde el navegador'}
              </button>
            )}

            <div className="text-[11px] text-[var(--ink-secondary)] flex items-start gap-2 pt-3 border-t border-[var(--sep)]">
              <MessageSquare className="w-3.5 h-3.5 text-[var(--orange)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                La confirmación automática por WhatsApp está en construcción; este enlace guarda
                tu ubicación directamente para el conductor.
              </span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
