declare module '@shared/core/limaData.mjs' {
  export interface DepotInfo {
    name: string;
    address: string;
    lat: number;
    lng: number;
    zone: 'SJL' | 'Lima Moderna';
  }

  export interface ZoneView {
    center: [number, number];
    zoom: number;
  }

  export type ZoneKey = 'Toda Lima' | 'SJL' | 'Lima Moderna';

  export interface DriverSpec {
    id: number;
    name: string;
    phone: string;
    plate: string;
    vehicleType: string;
    zone: 'SJL' | 'Lima Moderna';
    rating?: number;
    corridor: [number, number][];
    altCorridor: [number, number][];
  }

  export interface LimaLocation {
    address: string;
    zone: 'SJL' | 'Lima Moderna';
    lat: number;
    lng: number;
    verified: boolean;
    informalHint?: string;
  }

  export const DEPOT: DepotInfo;
  export const ZONE_VIEWS: Record<ZoneKey, ZoneView>;
  export const DRIVER_SPECS: DriverSpec[];
  export const LIMA_LOCATIONS: LimaLocation[];
}

declare module '@shared/core/routingEngine.mjs' {
  import type { DepotInfo } from '@shared/core/limaData.mjs';
  import type { LogiTrackState, OrderItem } from '@shared/core/model.mjs';

  export interface Coordinates {
    lat: number;
    lng: number;
  }

  export interface SavingPair {
    i: number;
    j: number;
    savingKm: number;
    fromClient: string;
    toClient: string;
  }

  export interface ClarkeWrightResult {
    routes: OrderItem[][];
    orderedStops: OrderItem[];
    naiveKm: number;
    optimizedKm: number;
    savedKm: number;
    savedPct: number;
    savedMinutes: number;
    co2SavedKg: number;
    topSavings: SavingPair[];
  }

  export interface DriverOptimizationResult extends ClarkeWrightResult {
    driverId: number;
    name: string;
    hasTraffic: boolean;
  }

  export interface FleetOptimizationSummary {
    naiveKm: number;
    optimizedKm: number;
    savedKm: number;
    savedPct: number;
    savedMinutes: number;
    co2SavedKg: number;
    consolidatedRoutes: OrderItem[][];
    topSavings: SavingPair[];
    perDriver: DriverOptimizationResult[];
  }

  export function haversineKm(a: Coordinates, b: Coordinates): number;
  export function roadCostKm(a: Coordinates, b: Coordinates, trafficFactor?: number): number;
  export function routeDistanceKm(stops: Coordinates[], depot?: DepotInfo, trafficFactor?: number): number;
  export function solveClarkeWright(
    stops: OrderItem[],
    capacity?: number,
    depot?: DepotInfo,
    trafficFactor?: number
  ): ClarkeWrightResult;
  export function computeFleetOptimization(state: LogiTrackState): FleetOptimizationSummary;
}

declare module '@shared/core/model.mjs' {
  import type { DepotInfo } from '@shared/core/limaData.mjs';
  import type { ClarkeWrightResult, FleetOptimizationSummary } from '@shared/core/routingEngine.mjs';

  export type OrderStatus =
    | 'Pendiente de asignación'
    | 'Asignado'
    | 'En camino'
    | 'En destino'
    | 'Entregado'
    | 'Entrega fallida'
    | 'Cancelado';

  export interface OrderAttempt {
    time: string;
    reason: string;
  }

  export interface OrderItem {
    id: number;
    trackingCode: string;
    client: string;
    address: string;
    zone: 'SJL' | 'Lima Moderna';
    lat: number;
    lng: number;
    addressVerified: boolean;
    informalHint: string;
    phone: string;
    reference: string;
    packages: number;
    start: string;
    end: string;
    priority: 'Alta' | 'Normal';
    paymentMethod: 'Efectivo COD' | 'Yape / Plin COD' | 'Pagado online';
    codAmount: number;
    codCollected: boolean;
    notes: string;
    driver: number | null;
    vehicle: number | null;
    status: OrderStatus;
    delivered: string | null;
    recipient: string | null;
    evidence?: boolean;
    cancelReason?: string;
    attempts: OrderAttempt[];
    point: number;
  }

  export interface DriverItem {
    id: number;
    name: string;
    phone: string;
    vehicle: number;
    zone: 'SJL' | 'Lima Moderna';
    rating?: number;
    shift: 'En curso' | 'Finalizada';
    active: boolean;
    alternative: boolean;
    livePos?: [number, number] | null;
  }

  export interface VehicleItem {
    id: number;
    plate: string;
    type: string;
    capacity: number;
    operational: boolean;
    archived: boolean;
    signal: boolean;
    stopped: boolean;
  }

  export interface IncidentNote {
    time: string;
    actor: string;
    text: string;
  }

  export interface IncidentItem {
    id: number;
    type: string;
    description: string;
    driver: number;
    vehicle: number;
    order: number | null;
    status: 'Abierta' | 'En revisión' | 'Resuelta';
    time: string;
    notes: IncidentNote[];
  }

  export interface EventItem {
    id: string;
    time: string;
    actor: string;
    text: string;
    kind: string;
    driver: number | null;
    vehicle: number | null;
    order: number | null;
  }

  export interface LogiTrackState {
    version: number;
    dateLabel: string;
    minute: number;
    cwsApplied: boolean;
    events: EventItem[];
    drivers: DriverItem[];
    vehicles: VehicleItem[];
    orders: OrderItem[];
    incidents: IncidentItem[];
  }

  export interface FleetMetrics {
    delivered: number;
    pending: number;
    failed: number;
    cancelled: number;
    late: number;
    onTime: number;
    percent: number | null;
    codTotal: number;
    codCollected: number;
    codPending: number;
    unverifiedAddresses: number;
  }

  export interface DriverRoutePlan extends ClarkeWrightResult {
    depot: DepotInfo;
    hasTraffic: boolean;
  }

  export interface WhatsAppNotification {
    title: string;
    message: string;
    eta: string;
  }

  export const ACTIVE: OrderStatus[];
  export function terminal(p: OrderItem): boolean;
  export function clock(s: LogiTrackState): string;
  export function seed(): LogiTrackState;
  export function delayed(s: LogiTrackState, p: OrderItem): boolean;
  export function driverHasDelayOrTraffic(s: LogiTrackState, driverId: number): boolean;
  export function event(
    s: LogiTrackState,
    text: string,
    refs?: Partial<Pick<EventItem, 'actor' | 'kind' | 'driver' | 'vehicle' | 'order'>>
  ): void;
  export function assign(s: LogiTrackState, orderId: number, driverId: number): void;
  export function transition(
    s: LogiTrackState,
    id: number,
    next: OrderStatus,
    extra?: {
      recipient?: string;
      reason?: string;
      evidence?: boolean;
      codCollected?: boolean;
      paymentMethod?: OrderItem['paymentMethod'];
    }
  ): void;
  export function createOrder(
    s: LogiTrackState,
    data: {
      client: string;
      address: string;
      packages: number;
      start: string;
      end: string;
      phone?: string;
      reference?: string;
      priority?: 'Alta' | 'Normal';
      paymentMethod?: OrderItem['paymentMethod'];
      codAmount?: number;
      zone?: 'SJL' | 'Lima Moderna';
      lat?: number;
      lng?: number;
      addressVerified?: boolean;
      informalHint?: string;
      notes?: string;
      point?: number;
    }
  ): OrderItem;
  export function verifyAddressViaWhatsApp(
    s: LogiTrackState,
    orderId: number,
    coords?: { lat: number; lng: number } | null
  ): OrderItem;
  export function optimizeFleetCWS(s: LogiTrackState): FleetOptimizationSummary;
  export function addIncident(
    s: LogiTrackState,
    data: {
      type: string;
      description: string;
      driver: number;
      order?: number | null;
    }
  ): IncidentItem;
  export function shift(s: LogiTrackState, id: number, end?: boolean): void;
  export function metrics(s: LogiTrackState, orders?: OrderItem[]): FleetMetrics;
  export function buildDriverRoutePlan(s: LogiTrackState, driverId: number): DriverRoutePlan;
  export function buildWhatsAppNotification(
    order: OrderItem,
    driverObj?: DriverItem,
    vehicleObj?: VehicleItem
  ): WhatsAppNotification;
}

declare module '@shared/tiles/manifest.json' {
  const manifest: {
    light: string[];
    dark: string[];
  };
  export default manifest;
}
