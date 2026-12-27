/**
 * The kinds of vehicle Faisla handles, and the insurance rules that differ between them.
 * A saved vehicle's kind is worked out from its `usage_type`.
 */

import { type BodyType, bodyTypeOf } from '@/lib/bodyType';

export type VehicleKind = 'car' | 'bike' | 'taxi' | 'goods' | 'passenger';

export interface KindInfo {
  label: string;
  hint: string;
  /** What to call it in a sentence: "your car". */
  noun: string;
  /** The usual compulsory deductible. Undefined where we have no source we could read. */
  deductible?: number;
  deductibleNote: string;
  /** Deductibles offered as one-tap answers. Any other amount can be typed. */
  deductibles: { value: number; hint: string }[];
  /** Lamps, tyres, bumpers and paint are left out unless IMT 23 is bought (IMT 21). */
  imt21: boolean;
}

/**
 * IMT 21 applies to "all Commercial Vehicles excluding taxis and motorized two
 * wheelers carrying passengers for hire or reward".
 */
export const KINDS: Record<VehicleKind, KindInfo> = {
  car: {
    label: 'Car', hint: 'Private use', noun: 'car', deductible: 1000, imt21: false,
    deductibleNote: 'Usually ₹1,000, or ₹2,000 for engines above 1,500cc.',
    deductibles: [{ value: 1000, hint: 'Most cars up to 1500cc' }, { value: 2000, hint: 'Above 1500cc' }],
  },
  bike: {
    label: 'Bike or scooter', hint: 'Private use', noun: 'two-wheeler', deductible: 100, imt21: false,
    deductibleNote: 'Usually ₹100 for a two-wheeler.',
    deductibles: [{ value: 100, hint: 'Usual for a two-wheeler' }],
  },
  taxi: {
    label: 'Taxi', hint: 'Car or bike for hire', noun: 'taxi', imt21: false,
    deductibleNote: 'Printed on your policy schedule. Counted as ₹0 until you enter it.',
    deductibles: [],
  },
  goods: {
    label: 'Goods vehicle', hint: 'Pickup, tempo, truck', noun: 'vehicle', deductible: 500, imt21: true,
    deductibleNote: 'Often ₹500 up to 7.5 tonnes and more above that. Check your schedule.',
    deductibles: [{ value: 500, hint: 'Often, up to 7.5 tonnes' }],
  },
  passenger: {
    label: 'Auto or bus', hint: 'Carries passengers', noun: 'vehicle', imt21: true,
    deductibleNote: 'Printed on your policy schedule. Counted as ₹0 until you enter it.',
    deductibles: [],
  },
};

export const KIND_IDS = Object.keys(KINDS) as VehicleKind[];

const USAGE: Record<VehicleKind, string> = { car: 'PERSONAL', bike: 'TWO_WHEELER', taxi: 'TAXI', goods: 'GOODS_CARRIER', passenger: 'PASSENGER_COMMERCIAL' };
/** The `usage_type` a vehicle of this kind is saved with. */
export const usageOf = (kind: VehicleKind) => USAGE[kind];

interface Described {
  usage_type?: string | null;
  make?: string;
  model?: string;
}

export function kindOf(v: Described): VehicleKind {
  if (v.usage_type === 'BUS') return 'passenger';
  const found = KIND_IDS.find((k) => USAGE[k] === v.usage_type);
  if (found) return found;
  if (v.usage_type !== 'OTHER_COMMERCIAL') return 'car';
  // Saved before the kinds were asked for, as "taxi, delivery or fleet". The model tells them apart.
  const body = bodyTypeOf(v);
  if (body === 'pickup' || body === 'minitruck' || body === 'truck') return 'goods';
  return body === 'auto' || body === 'bus' ? 'passenger' : 'taxi';
}

/** The drawings to choose from when the model isn't known. The first is the default. */
export const BODIES: Record<VehicleKind, BodyType[]> = {
  car: ['hatchback'],
  bike: ['motorcycle', 'scooter'],
  taxi: ['sedan'],
  goods: ['truck', 'pickup'],
  passenger: ['auto', 'bus'],
};

/** Commercial vehicles carry yellow plates. */
export const isCommercial = (v: Described) => !['car', 'bike'].includes(kindOf(v));
