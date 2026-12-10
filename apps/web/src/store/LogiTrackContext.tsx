import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  addIncident,
  assign,
  buildDriverRoutePlan,
  buildWhatsAppNotification,
  clock,
  createOrder,
  delayed,
  driverHasDelayOrTraffic,
  metrics,
  optimizeFleetCWS,
  seed,
  shift,
  transition,
  verifyAddressViaWhatsApp,
  type DriverRoutePlan,
  type FleetMetrics,
  type LogiTrackState,
  type OrderItem,
  type OrderStatus,
  type WhatsAppNotification
} from '@shared/core/model.mjs';
import {
  computeFleetOptimization,
  type FleetOptimizationSummary
} from '@shared/core/routingEngine.mjs';
import type { ZoneKey } from '@shared/core/limaData.mjs';

export type SyncStatus = 'neon' | 'local' | 'syncing' | 'offline';

export interface CapabilityToggles {
  whatsappBotSjl: boolean;
  driverDarkMode: boolean;
  dvrpLiveRecalc: boolean;
  codControl: boolean;
}

interface ActionFeedback {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
}

interface LogiTrackContextValue {
  state: LogiTrackState;
  fleetMetrics: FleetMetrics;
  optimization: FleetOptimizationSummary;
  selectedZone: ZoneKey;
  setSelectedZone: (zone: ZoneKey) => void;
  selectedDriverId: number;
  setSelectedDriverId: (driverId: number) => void;
  selectedOrderId: number;
  setSelectedOrderId: (orderId: number) => void;
  toggles: CapabilityToggles;
  toggleCapability: (key: keyof CapabilityToggles) => void;
  feedback: ActionFeedback | null;
  clearFeedback: () => void;
  syncStatus: SyncStatus;
  revision: number;
  lastSyncedAt: string | null;
  runCwsOptimization: () => FleetOptimizationSummary;
  assignOrderToDriver: (orderId: number, driverId: number) => void;
  advanceOrderStatus: (
    orderId: number,
    next: OrderStatus,
    extra?: {
      recipient?: string;
      reason?: string;
      evidence?: boolean;
      codCollected?: boolean;
      paymentMethod?: OrderItem['paymentMethod'];
    }
  ) => void;
  manualVerifyAddress: (orderId: number, coords?: { lat: number; lng: number } | null) => void;
  updateDriverLiveGps: (driverId: number, lat: number, lng: number) => void;
  toggleDriverAlternativeRoute: (driverId: number) => void;
  resolveIncident: (incidentId: number) => void;
  reportIncident: (data: {
    type: string;
    description: string;
    driver: number;
    order?: number | null;
  }) => void;
  registerNewOrder: (data: {
    client: string;
    address: string;
    packages: number;
    start: string;
    end: string;
    zone: 'SJL' | 'Lima Moderna';
    paymentMethod: OrderItem['paymentMethod'];
    codAmount: number;
    phone?: string;
    addressVerified?: boolean;
  }) => void;
  toggleDriverShift: (driverId: number, end: boolean) => void;
  resetDemoState: () => void;
  getDriverRoutePlan: (driverId: number) => DriverRoutePlan;
  getWhatsAppMessage: (orderId: number) => WhatsAppNotification | null;
  currentClock: string;
  isOrderDelayed: (order: OrderItem) => boolean;
  hasDriverTrafficOrDelay: (driverId: number) => boolean;
}

const STORAGE_KEY = 'logitrack_state_v2';
const CHANNEL_NAME = 'logitrack-sync';

const LogiTrackContext = createContext<LogiTrackContextValue | null>(null);

function cloneState(s: LogiTrackState): LogiTrackState {
  return structuredClone(s);
}

function readLocalSnapshot(): LogiTrackState {
  if (typeof window === 'undefined') return seed();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed();
    const parsed = JSON.parse(raw) as LogiTrackState;
    if (
      parsed &&
      Array.isArray(parsed.orders) &&
      Array.isArray(parsed.drivers) &&
      Array.isArray(parsed.vehicles)
    ) {
      return parsed;
    }
  } catch {
    // fallback to clean seed
  }
  return seed();
}

function writeLocalSnapshot(state: LogiTrackState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota failures
  }
}

export const LogiTrackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<LogiTrackState>(() => readLocalSnapshot());
  const [selectedZone, setSelectedZone] = useState<ZoneKey>('Toda Lima');
  const [selectedDriverId, setSelectedDriverId] = useState<number>(1);
  const [selectedOrderId, setSelectedOrderId] = useState<number>(1052);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [revision, setRevision] = useState<number>(1);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toggles, setToggles] = useState<CapabilityToggles>({
    whatsappBotSjl: false, // Bot automatizado marcado como Proximamente / En construccion
    driverDarkMode: true,
    dvrpLiveRecalc: true,
    codControl: true
  });

  const channelRef = useRef<BroadcastChannel | null>(null);
  const pushTimerRef = useRef<number | null>(null);
  const revisionRef = useRef<number>(1);
  const pendingPushRef = useRef<boolean>(false);

  const notify = useCallback((tone: ActionFeedback['tone'], message: string) => {
    setFeedback({ id: Date.now(), tone, message });
  }, []);

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const pushToCloud = useCallback(
    async (nextState: LogiTrackState, actionName: string, summary: string) => {
      pendingPushRef.current = true;
      setSyncStatus('syncing');
      try {
        const res = await fetch('/api/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: nextState, action: actionName, summary })
        });
        if (!res.ok) {
          setSyncStatus('local');
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          revision?: number;
          updatedAt?: string;
          storage?: 'neon' | 'memory';
        };
        if (data.ok) {
          const nextRev = Number(data.revision || revisionRef.current + 1);
          revisionRef.current = nextRev;
          setRevision(nextRev);
          setLastSyncedAt(data.updatedAt || new Date().toISOString());
          setSyncStatus(data.storage === 'neon' ? 'neon' : 'local');
        }
      } catch {
        setSyncStatus(navigator.onLine ? 'local' : 'offline');
      } finally {
        pendingPushRef.current = false;
      }
    },
    []
  );

  const commitState = useCallback(
    (
      updater: (prev: LogiTrackState) => LogiTrackState,
      actionName: string,
      summary: string
    ) => {
      setState((prev) => {
        const next = updater(prev);
        writeLocalSnapshot(next);
        try {
          channelRef.current?.postMessage({ type: 'state', state: next });
        } catch {
          // ignore closed channel
        }
        if (pushTimerRef.current) {
          window.clearTimeout(pushTimerRef.current);
        }
        pushTimerRef.current = window.setTimeout(() => {
          void pushToCloud(next, actionName, summary);
        }, 320);
        return next;
      });
    },
    [pushToCloud]
  );

  // Hydrate from Neon /api/state on mount + BroadcastChannel + 8s visibility-gated polling
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (ev) => {
        if (ev.data?.type === 'state' && ev.data?.state?.orders) {
          setState(ev.data.state as LogiTrackState);
          writeLocalSnapshot(ev.data.state as LogiTrackState);
        }
      };
    }

    let cancelled = false;
    const pullFromCloud = async (initial = false) => {
      if (!initial && (document.hidden || pendingPushRef.current)) return;
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as {
          ok?: boolean;
          state?: LogiTrackState;
          revision?: number;
          updatedAt?: string;
          storage?: 'neon' | 'memory';
        };
        if (!payload?.ok || !payload.state || cancelled) return;

        const remoteRev = Number(payload.revision || 1);
        setSyncStatus(payload.storage === 'neon' ? 'neon' : 'local');
        setLastSyncedAt(payload.updatedAt || null);

        if (initial || remoteRev > revisionRef.current) {
          revisionRef.current = remoteRev;
          setRevision(remoteRev);
          setState(payload.state);
          writeLocalSnapshot(payload.state);
        }
      } catch {
        if (!cancelled) {
          setSyncStatus(navigator.onLine ? 'local' : 'offline');
        }
      }
    };

    void pullFromCloud(true);
    const interval = window.setInterval(() => {
      void pullFromCloud(false);
    }, 8000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      if (pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
      }
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, []);

  const toggleCapability = useCallback(
    (key: keyof CapabilityToggles) => {
      if (key === 'whatsappBotSjl') {
        notify('info', 'Bot WhatsApp SJL figura en construcción. Usa validación manual de pin GPS.');
        return;
      }
      setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    [notify]
  );

  const runCwsOptimization = useCallback(() => {
    let summary!: FleetOptimizationSummary;
    commitState(
      (prev) => {
        const next = cloneState(prev);
        summary = optimizeFleetCWS(next);
        return next;
      },
      'optimize_cws',
      'Consolidación de rutas con heurística Clarke y Wright'
    );
    if (summary) {
      notify(
        'success',
        `Rutas CWS optimizadas: ahorro de ${summary.savedKm} km (${summary.savedPct}%), ${summary.savedMinutes} min y ${summary.co2SavedKg} kg de CO2.`
      );
    }
    return summary;
  }, [commitState, notify]);

  const assignOrderToDriver = useCallback(
    (orderId: number, driverId: number) => {
      try {
        commitState(
          (prev) => {
            const next = cloneState(prev);
            assign(next, orderId, driverId);
            return next;
          },
          'assign_order',
          `Pedido #${orderId} asignado a conductor ${driverId}`
        );
        const driverName = state.drivers.find((d) => d.id === driverId)?.name || 'conductor';
        notify('success', `Pedido #${orderId} asignado a ${driverName}.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'No se pudo asignar el pedido.');
      }
    },
    [commitState, notify, state.drivers]
  );

  const advanceOrderStatus = useCallback(
    (
      orderId: number,
      nextStatus: OrderStatus,
      extra?: {
        recipient?: string;
        reason?: string;
        evidence?: boolean;
        codCollected?: boolean;
        paymentMethod?: OrderItem['paymentMethod'];
      }
    ) => {
      try {
        commitState(
          (prev) => {
            const next = cloneState(prev);
            transition(next, orderId, nextStatus, extra || {});
            return next;
          },
          'advance_status',
          `Pedido #${orderId} cambiado a ${nextStatus}`
        );
        notify('success', `Pedido #${orderId} actualizado a ${nextStatus}.`);
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'No se pudo cambiar el estado del pedido.'
        );
      }
    },
    [commitState, notify]
  );

  const manualVerifyAddress = useCallback(
    (orderId: number, coords?: { lat: number; lng: number } | null) => {
      try {
        commitState(
          (prev) => {
            const next = cloneState(prev);
            verifyAddressViaWhatsApp(next, orderId, coords || null);
            return next;
          },
          'verify_pin',
          `Pin GPS confirmado manualmente para pedido #${orderId}`
        );
        notify('success', `Pin GPS confirmado manualmente para el pedido #${orderId}.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'No se pudo confirmar la dirección.');
      }
    },
    [commitState, notify]
  );

  const updateDriverLiveGps = useCallback(
    (driverId: number, lat: number, lng: number) => {
      commitState(
        (prev) => {
          const next = cloneState(prev);
          const drv = next.drivers.find((d) => d.id === driverId);
          if (!drv) return prev;
          drv.livePos = [Number(lat.toFixed(5)), Number(lng.toFixed(5))];
          next.events.unshift({
            id: `gps-${Date.now()}`,
            time: clock(next),
            actor: drv.name,
            text: `Posición GPS actualizada (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
            kind: 'GPS',
            driver: drv.id,
            vehicle: drv.vehicle,
            order: null
          });
          return next;
        },
        'gps_update',
        `GPS actualizado para conductor ${driverId}`
      );
      notify('info', 'Ubicación GPS real actualizada en el mapa operativo.');
    },
    [commitState, notify]
  );

  const toggleDriverAlternativeRoute = useCallback(
    (driverId: number) => {
      commitState(
        (prev) => {
          const next = cloneState(prev);
          const drv = next.drivers.find((d) => d.id === driverId);
          if (!drv) return prev;
          drv.alternative = !drv.alternative;
          next.events.unshift({
            id: `e${Date.now()}-${next.events.length}`,
            time: clock(next),
            actor: 'Motor DVRP',
            text: drv.alternative
              ? `Desvío DVRP activado para ${drv.name} ante congestión`
              : `Corredor principal restaurado para ${drv.name}`,
            kind: 'Ruta',
            driver: drv.id,
            vehicle: drv.vehicle,
            order: null
          });
          return next;
        },
        'dvrp_toggle',
        `Ajuste DVRP aplicado en conductor ${driverId}`
      );
      notify('info', 'Recálculo dinámico DVRP guardado.');
    },
    [commitState, notify]
  );

  const resolveIncident = useCallback(
    (incidentId: number) => {
      commitState(
        (prev) => {
          const next = cloneState(prev);
          const inc = next.incidents.find((x) => x.id === incidentId);
          if (!inc) return prev;
          inc.status = 'Resuelta';
          inc.notes.push({
            time: clock(next),
            actor: 'Jefe',
            text: 'Incidencia cerrada desde Torre de Control.'
          });
          return next;
        },
        'resolve_incident',
        `Incidencia #${incidentId} resuelta`
      );
      notify('success', `Incidencia #${incidentId} marcada como resuelta.`);
    },
    [commitState, notify]
  );

  const reportIncident = useCallback(
    (data: { type: string; description: string; driver: number; order?: number | null }) => {
      try {
        commitState(
          (prev) => {
            const next = cloneState(prev);
            addIncident(next, data);
            return next;
          },
          'report_incident',
          `Nueva incidencia: ${data.type}`
        );
        notify('info', `Incidencia registrada: ${data.type}.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'No se pudo registrar la incidencia.');
      }
    },
    [commitState, notify]
  );

  const registerNewOrder = useCallback(
    (data: {
      client: string;
      address: string;
      packages: number;
      start: string;
      end: string;
      zone: 'SJL' | 'Lima Moderna';
      paymentMethod: OrderItem['paymentMethod'];
      codAmount: number;
      phone?: string;
      addressVerified?: boolean;
    }) => {
      try {
        let createdId = 0;
        commitState(
          (prev) => {
            const next = cloneState(prev);
            const created = createOrder(next, {
              ...data,
              priority: 'Normal',
              point: data.zone === 'SJL' ? 5 : 0
            });
            createdId = created.id;
            return next;
          },
          'create_order',
          `Nuevo pedido registrado en ${data.zone}`
        );
        notify('success', `Pedido #${createdId} guardado en la operación.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Revisa los datos del nuevo pedido.');
      }
    },
    [commitState, notify]
  );

  const toggleDriverShift = useCallback(
    (driverId: number, end: boolean) => {
      try {
        commitState(
          (prev) => {
            const next = cloneState(prev);
            shift(next, driverId, end);
            return next;
          },
          'toggle_shift',
          `Jornada de conductor ${driverId}`
        );
        notify('info', end ? 'Jornada cerrada correctamente.' : 'Jornada iniciada.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'No se pudo actualizar la jornada.');
      }
    },
    [commitState, notify]
  );

  const resetDemoState = useCallback(() => {
    const fresh = seed();
    setState(fresh);
    writeLocalSnapshot(fresh);
    setSelectedZone('Toda Lima');
    setSelectedDriverId(1);
    setSelectedOrderId(1052);
    void (async () => {
      try {
        const res = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'reset' })
        });
        if (res.ok) {
          const data = (await res.json()) as {
            revision?: number;
            updatedAt?: string;
            storage?: 'neon' | 'memory';
          };
          const rev = Number(data.revision || revisionRef.current + 1);
          revisionRef.current = rev;
          setRevision(rev);
          setLastSyncedAt(data.updatedAt || new Date().toISOString());
          setSyncStatus(data.storage === 'neon' ? 'neon' : 'local');
        }
      } catch {
        setSyncStatus('local');
      }
    })();
    notify('info', 'Estado base restablecido.');
  }, [notify]);

  const fleetMetrics = useMemo(() => metrics(state), [state]);
  const optimization = useMemo(() => computeFleetOptimization(state), [state]);
  const currentClock = useMemo(() => clock(state), [state]);

  const getDriverRoutePlan = useCallback(
    (driverId: number) => buildDriverRoutePlan(state, driverId),
    [state]
  );

  const getWhatsAppMessage = useCallback(
    (orderId: number) => {
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return null;
      const driver = state.drivers.find((d) => d.id === order.driver);
      const vehicle = state.vehicles.find((v) => v.id === order.vehicle);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const base = buildWhatsAppNotification(order, driver, vehicle);
      const code = order.trackingCode || `LT-${order.id}`;
      return {
        ...base,
        message: origin
          ? base.message.replace(`https://track.logitrack.pe/${code}`, `${origin}/#track/${code}`)
          : base.message
      };
    },
    [state]
  );

  const isOrderDelayed = useCallback((order: OrderItem) => delayed(state, order), [state]);
  const hasDriverTrafficOrDelay = useCallback(
    (driverId: number) => driverHasDelayOrTraffic(state, driverId),
    [state]
  );

  const value = useMemo<LogiTrackContextValue>(
    () => ({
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
      toggleCapability,
      feedback,
      clearFeedback,
      syncStatus,
      revision,
      lastSyncedAt,
      runCwsOptimization,
      assignOrderToDriver,
      advanceOrderStatus,
      manualVerifyAddress,
      updateDriverLiveGps,
      toggleDriverAlternativeRoute,
      resolveIncident,
      reportIncident,
      registerNewOrder,
      toggleDriverShift,
      resetDemoState,
      getDriverRoutePlan,
      getWhatsAppMessage,
      currentClock,
      isOrderDelayed,
      hasDriverTrafficOrDelay
    }),
    [
      state,
      fleetMetrics,
      optimization,
      selectedZone,
      selectedDriverId,
      selectedOrderId,
      toggles,
      toggleCapability,
      feedback,
      clearFeedback,
      syncStatus,
      revision,
      lastSyncedAt,
      runCwsOptimization,
      assignOrderToDriver,
      advanceOrderStatus,
      manualVerifyAddress,
      updateDriverLiveGps,
      toggleDriverAlternativeRoute,
      resolveIncident,
      reportIncident,
      registerNewOrder,
      toggleDriverShift,
      resetDemoState,
      getDriverRoutePlan,
      getWhatsAppMessage,
      currentClock,
      isOrderDelayed,
      hasDriverTrafficOrDelay
    ]
  );

  return <LogiTrackContext.Provider value={value}>{children}</LogiTrackContext.Provider>;
};

export function useLogiTrack() {
  const ctx = useContext(LogiTrackContext);
  if (!ctx) throw new Error('useLogiTrack debe usarse dentro de LogiTrackProvider');
  return ctx;
}
