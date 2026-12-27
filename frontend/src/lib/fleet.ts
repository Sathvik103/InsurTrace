import type { Vehicle } from '@/context/VehicleContext';
import type { FleetVehicle } from '@/lib/triage';
import { KEYS } from '@/lib/storage';
import { KINDS, kindOf } from '@/lib/vehicleKind';

/** Per-vehicle values a fleet manager can set locally when the record lacks them. */
export type Overrides = Record<string, { premium?: number; deductible?: number; idv?: number; imt23?: boolean }>;

export const FLEET_INCIDENTS_KEY = KEYS.fleetIncidents;
export const FLEET_OVERRIDES_KEY = KEYS.fleetOverrides;

export function loadLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Used until the fleet enters its own. Where we found no usual amount, ₹1,000. */
export const defaultDeductible = (v: Vehicle) => KINDS[kindOf(v)].deductible ?? 1000;

export function toFleetVehicle(v: Vehicle, o: Overrides): FleetVehicle {
  return {
    id: v.id,
    label: `${v.make} ${v.model}`,
    registration: v.registration_number,
    ageYears: Math.max(0, new Date().getFullYear() - v.manufacture_year),
    idv: o[v.id]?.idv ?? v.idv ?? 0,
    ncb: v.ncb_percentage ?? 0,
    zeroDep: !!v.has_zero_dep,
    premium: o[v.id]?.premium ?? v.od_premium ?? 0,
    deductible: o[v.id]?.deductible ?? defaultDeductible(v),
    downtimePerDay: v.downtime_cost_per_day || 0,
    kind: kindOf(v),
    imt23: !!o[v.id]?.imt23,
  };
}
