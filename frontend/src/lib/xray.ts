/**
 * Repair-quote X-ray: splits every line of a workshop quote into what the
 * insurer would pay and what the owner pays, using the same deterministic
 * rules as the claim engine (lib/engine.ts). Runs on-device.
 */

import { engineInput } from '@/lib/claimCheck';
import { needsImt23 } from '@/lib/damageParts';
import { calculateDecision, lineDepreciation, metalDepreciation, splitImt21Part } from '@/lib/engine';
import { KINDS, type VehicleKind } from '@/lib/vehicleKind';

export type XCategory = 'metal' | 'plastic' | 'glass' | 'fiberglass' | 'labour' | 'consumables';

export interface XLine {
  id: string;
  label: string;
  category: XCategory;
  cost: number;
  /** Whether it is on the IMT 21 list, when the user has said. Otherwise the label decides. */
  imt21?: boolean;
}

export interface XPolicy {
  ageYears: number;
  deductible: number;
  zeroDep: boolean;
  idv: number;
  /** Left out means a car. */
  kind?: VehicleKind;
  imt23?: boolean;
}

export interface XLineResult extends XLine {
  /** On the IMT 21 list, for a vehicle it applies to. */
  limited: boolean;
  /** Yours before the deductible: depreciation, plus anything the policy leaves out. */
  youShare: number;
  youRate: number;
  insurerShare: number;
  tip?: string;
}

export interface XRayResult {
  lines: XLineResult[];
  total: number;
  depreciation: number;
  /** Parts the policy leaves out, or your half of them with IMT 23. */
  notCovered: number;
  deductible: number;
  insurerPays: number;
  youPay: number;
  idvCapped: boolean;
  /** What the owner would pay with zero-depreciation cover (undefined if they already have it). */
  youPayWithZeroDep?: number;
  /** What the owner would pay with IMT 23 (undefined if they have it, or it wouldn't matter). */
  youPayWithImt23?: number;
}

export const CATEGORY_LABEL: Record<XCategory, string> = {
  metal: 'Metal part',
  plastic: 'Plastic / rubber',
  glass: 'Glass',
  fiberglass: 'Fibreglass',
  labour: 'Labour / paint',
  consumables: 'Consumables',
};

function tipFor(line: XLine, limited: boolean, rate: number, policy: XPolicy): string | undefined {
  if (line.cost <= 0) return undefined;
  if (limited)
    return policy.imt23
      ? 'IMT 23 pays half of what is left after depreciation. The deductible isn’t taken off this line.'
      : 'A standard commercial policy leaves this out. The IMT 23 add-on would pay half of it, after depreciation.';
  if (line.category === 'glass') return 'Glass isn’t depreciated, so the insurer would cover this line in full (before the deductible).';
  if (line.category === 'labour') return 'Labour isn’t depreciated, so the insurer would cover this line in full (before the deductible).';
  if (line.category === 'consumables') return 'Consumables (oil, clips, nuts and bolts) lose 50% even with zero-dep cover.';
  if (policy.zeroDep) return undefined;
  if (line.category === 'plastic')
    return 'Plastic parts lose 50% on replacement. Ask the workshop whether it can be repaired instead: repair work is mostly labour, which isn’t depreciated.';
  if (line.category === 'fiberglass') return 'Fibreglass parts lose 30% on replacement.';
  if (line.category === 'metal' && rate > 0)
    return `Metal parts on a ${policy.ageYears}-year-old ${KINDS[policy.kind ?? 'car'].noun} lose ${Math.round(rate * 100)}% on replacement. A repair rather than replacement may cost you less.`;
  return undefined;
}

function totals(lines: XLine[], policy: XPolicy) {
  return calculateDecision(
    engineInput(
      { vehicleAgeYears: policy.ageYears, idv: policy.idv, deductible: policy.deductible, ncbPercentage: 0, zeroDep: policy.zeroDep, nextYearPremium: 0, kind: policy.kind, imt23: policy.imt23 },
      lines.filter((l) => l.cost > 0).map((l) => ({ category: l.category, cost: l.cost, imt21: needsImt23(policy.kind ?? 'car', l) }))
    )
  );
}

export function xray(lines: XLine[], policy: XPolicy): XRayResult {
  const r = totals(lines, policy);
  const results: XLineResult[] = lines.map((l) => {
    const limited = needsImt23(policy.kind ?? 'car', l);
    const cut = limited ? splitImt21Part(l.category, l.cost, policy.ageYears, !!policy.imt23) : { dep: lineDepreciation(l.category, l.cost, policy.ageYears, policy.zeroDep), notCovered: 0 };
    const youShare = cut.dep + cut.notCovered;
    const youRate = l.cost > 0 ? youShare / l.cost : l.category === 'metal' && !policy.zeroDep ? metalDepreciation(policy.ageYears) : 0;
    return { ...l, limited, youShare, youRate, insurerShare: Math.max(0, l.cost - youShare), tip: tipFor(l, limited, youRate, policy) };
  });
  const out: XRayResult = {
    lines: results,
    total: r.total_estimate,
    depreciation: r.depreciation_deduction,
    notCovered: r.not_covered_deduction,
    deductible: r.deductible_deduction,
    insurerPays: r.estimated_payout,
    youPay: r.immediate_out_of_pocket,
    idvCapped: r.estimated_payout >= policy.idv && r.total_estimate > 0,
  };
  if (!policy.zeroDep && r.total_estimate > 0) out.youPayWithZeroDep = totals(lines, { ...policy, zeroDep: true }).immediate_out_of_pocket;
  if (!policy.imt23 && r.not_covered_deduction > 0) out.youPayWithImt23 = totals(lines, { ...policy, imt23: true }).immediate_out_of_pocket;
  return out;
}

let seq = 0;
export const newLine = (label = '', category: XCategory = 'metal', cost = 0): XLine => ({ id: `l${Date.now().toString(36)}${seq++}`, label, category, cost });

type Sample = { idv: number; lines: Omit<XLine, 'id'>[] };
const CAR_SAMPLE: Sample = {
  idv: 600000,
  lines: [
    { label: 'Front bumper (replace)', category: 'plastic', cost: 14800 },
    { label: 'Headlamp assembly LH', category: 'plastic', cost: 9600 },
    { label: 'Bonnet panel (replace)', category: 'metal', cost: 21500 },
    { label: 'Windshield glass', category: 'glass', cost: 11200 },
    { label: 'Labour and paint', category: 'labour', cost: 7400 },
  ],
};
/** The fictional sample quotes used on the public X-ray page. */
export const SAMPLES: Record<VehicleKind, Sample> = {
  car: CAR_SAMPLE,
  taxi: CAR_SAMPLE,
  bike: {
    idv: 70000,
    lines: [
      { label: 'Front panel (replace)', category: 'plastic', cost: 2400 },
      { label: 'Headlight assembly', category: 'plastic', cost: 1800 },
      { label: 'Front fork', category: 'metal', cost: 3200 },
      { label: 'Labour and paint', category: 'labour', cost: 1500 },
    ],
  },
  goods: {
    idv: 600000,
    lines: [
      { label: 'Load body repair', category: 'metal', cost: 20000 },
      { label: 'Front bumper', category: 'metal', cost: 8000 },
      { label: 'Headlamp assembly', category: 'plastic', cost: 6000 },
      { label: 'Painting', category: 'labour', cost: 4000 },
      { label: 'Fitting labour', category: 'labour', cost: 5000 },
    ],
  },
  passenger: {
    idv: 220000,
    lines: [
      { label: 'Body frame', category: 'metal', cost: 9000 },
      { label: 'Windshield glass', category: 'glass', cost: 2600 },
      { label: 'Front mudguard', category: 'plastic', cost: 1800 },
      { label: 'Headlamp', category: 'plastic', cost: 1200 },
      { label: 'Fitting labour', category: 'labour', cost: 3000 },
    ],
  },
};
