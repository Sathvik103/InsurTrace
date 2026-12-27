/**
 * Claim-check domain model shared by the guided flow, the homepage preview and
 * the assistant. All money figures come from the deterministic backend engine
 * (lib/engine.ts, verified against the Python engine); this module shapes inputs and
 * turns the engine's output into plain language. It never invents numbers.
 */

import { breakEvenBill, calculateDecision, type EngineInput, IMT_RULE_VERSION, RULE_VERSION } from '@/lib/engine';
import { KINDS, type VehicleKind } from '@/lib/vehicleKind';

export type PartCategory = 'metal' | 'plastic' | 'glass' | 'fiberglass' | 'labour';

export interface DamagePart {
  id: string;
  label: string;
  hint: string;
  category: PartCategory;
  /** Position on the drawing (percent of width/height). Negative: listed, not drawn. */
  x: number;
  y: number;
  /** On the IMT 21 list, so a commercial policy leaves it out without IMT 23. */
  imt21?: boolean;
}

/** Common damaged parts of a car, mapped to the depreciation category the engine applies. */
export const DAMAGE_PARTS: DamagePart[] = [
  { id: 'front_bumper', label: 'Front bumper', hint: 'Plastic part', category: 'plastic', x: 50, y: 7 },
  { id: 'headlights', label: 'Headlight', hint: 'Plastic housing', category: 'plastic', x: 26, y: 12 },
  { id: 'bonnet', label: 'Bonnet', hint: 'Metal panel', category: 'metal', x: 50, y: 22 },
  { id: 'windshield', label: 'Windshield', hint: 'Glass', category: 'glass', x: 50, y: 36 },
  { id: 'front_door', label: 'Front door', hint: 'Metal panel', category: 'metal', x: 17, y: 46 },
  { id: 'rear_door', label: 'Rear door', hint: 'Metal panel', category: 'metal', x: 17, y: 62 },
  { id: 'side_mirror', label: 'Side mirror', hint: 'Plastic part', category: 'plastic', x: 85, y: 40 },
  { id: 'fender', label: 'Fender / quarter panel', hint: 'Metal panel', category: 'metal', x: 83, y: 74 },
  { id: 'boot', label: 'Boot / tailgate', hint: 'Metal panel', category: 'metal', x: 50, y: 84 },
  { id: 'rear_bumper', label: 'Rear bumper', hint: 'Plastic part', category: 'plastic', x: 50, y: 94 },
  { id: 'labour', label: 'Labour & painting', hint: 'Workshop charges', category: 'labour', x: -1, y: -1 },
];

export const NCB_STEPS = [0, 20, 25, 35, 45, 50] as const;

export interface PolicyInputs {
  vehicleAgeYears: number;
  idv: number;
  deductible: number;
  ncbPercentage: number;
  zeroDep: boolean;
  nextYearPremium: number;
  /** Left out means a car. */
  kind?: VehicleKind;
  /** Has the IMT 23 add-on. Only matters for goods vehicles, autos and buses. */
  imt23?: boolean;
}

export interface EngineResult {
  rule_version: string;
  total_estimate: number;
  admissible_amount: number;
  depreciation_deduction: number;
  deductible_deduction: number;
  not_covered_deduction: number;
  imt23_payment: number;
  estimated_payout: number;
  immediate_out_of_pocket: number;
  future_ncb_impact: number;
  effective_claim_cost: number;
  self_pay_cost: number;
  estimated_saving: number;
  recommendation: 'CLAIM' | 'SELF-PAY' | 'BORDERLINE';
  break_even_threshold: number;
  explanations: string[];
  simulation_3_year: {
    year: number;
    claim_ncb: number;
    self_pay_ncb: number;
    claim_premium: number;
    self_pay_premium: number;
    difference: number;
  }[];
}

export interface RepairLine {
  category: PartCategory;
  cost: number;
  /** On the IMT 21 list. Ignored unless the policy's kind is one IMT 21 applies to. */
  imt21?: boolean;
}

/** One place that turns our own types into engine input, so every screen applies IMT 21 alike. */
export function engineInput(policy: PolicyInputs, items: (Omit<RepairLine, 'category'> & { category: EngineInput['repair_items'][number]['category'] })[]): EngineInput {
  const limited = KINDS[policy.kind ?? 'car'].imt21;
  return {
    vehicle: { age_years: Math.max(0, policy.vehicleAgeYears) },
    policy: {
      idv: policy.idv,
      deductible: policy.deductible,
      ncb_percentage: policy.ncbPercentage,
      zero_depreciation_addon: policy.zeroDep,
      ...(limited && { imt23_addon: !!policy.imt23 }),
      rule_version: limited ? IMT_RULE_VERSION : RULE_VERSION,
    },
    repair_items: items.map((i) => ({ category: i.category, cost: i.cost, ...(limited && i.imt21 && { imt21_part: true }) })),
    estimated_base_premium_next_year: policy.nextYearPremium,
  };
}

export type TotalMaterial = 'metal' | 'plastic' | 'mixed';

/**
 * Lines for a bill known only as a total. For goods vehicles, autos and buses, "plastic"
 * stands for the parts IMT 21 leaves out, taken as half metal and half plastic.
 */
export function totalLines(kind: VehicleKind, total: number, material: TotalMaterial): RepairLine[] {
  const half = total / 2;
  if (!KINDS[kind].imt21) return material === 'mixed' ? [{ category: 'metal', cost: half }, { category: 'plastic', cost: half }] : [{ category: material, cost: total }];
  if (material === 'metal') return [{ category: 'metal', cost: total }];
  return [{ category: 'metal', cost: half, imt21: material === 'plastic' }, { category: 'plastic', cost: half, imt21: true }];
}

/**
 * Runs the claim engine on the user's device (lib/engine.ts, kept identical to
 * the Python engine by golden tests). Instant and free: no server round-trip.
 * The server engine remains the reference implementation behind
 * /api/v1/financial/analyze-claim.
 */
export async function analyzeClaim(policy: PolicyInputs, items: RepairLine[], signal?: AbortSignal): Promise<EngineResult> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return calculateDecision(engineInput(policy, items.filter((i) => i.cost > 0)));
}

/** Extra premium you would pay over the 3 simulated years if you claim (from the engine's simulation). */
export function threeYearPremiumImpact(r: EngineResult): number {
  return r.simulation_3_year.reduce((sum, y) => sum + Math.max(0, y.difference), 0);
}

/**
 * Net benefit of claiming over the 3 simulated years: the insurer's payout minus
 * every year of lost No-Claim Bonus. Negative means claiming costs more overall.
 * Assumes a steady premium and no other claims in those years.
 */
export function threeYearSaving(r: EngineResult): number {
  return r.estimated_payout - threeYearPremiumImpact(r);
}

/**
 * True when claiming does not lose next year but costs clearly more over three.
 * A bonus takes years to rebuild, so next year alone understates its cost. Uses
 * the engine's own "pay yourself" margin (more than 1,000 worse off).
 */
export function costsMoreOverThreeYears(r: EngineResult): boolean {
  return r.recommendation !== 'SELF-PAY' && threeYearSaving(r) < -1000;
}

/** The engine's one-year recommendation, tempered by the three-year cost. */
export function overallRecommendation(r: EngineResult): EngineResult['recommendation'] {
  if (!costsMoreOverThreeYears(r)) return r.recommendation;
  return r.recommendation === 'CLAIM' ? 'BORDERLINE' : 'SELF-PAY';
}

/** The bill, with the same mix of parts, at which the payout covers `lostBonus`. */
export function breakEvenFor(r: Pick<EngineResult, 'total_estimate' | 'depreciation_deduction' | 'not_covered_deduction' | 'imt23_payment'>, deductible: number, lostBonus: number): number {
  const share = (n: number) => (r.total_estimate > 0 ? n / r.total_estimate : 0);
  return breakEvenBill(share(r.depreciation_deduction + r.not_covered_deduction), share(r.imt23_payment), deductible, lostBonus);
}

/** Repair bill (same mix of parts) above which claiming pays off once three years of lost bonus are counted. */
export function threeYearBreakEven(r: EngineResult, deductible: number): number {
  return breakEvenFor(r, deductible, threeYearPremiumImpact(r));
}

export interface Verdict {
  tone: 'claim' | 'selfpay' | 'close';
  headline: string;
  summary: string;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const rupees = (n: number) => `₹${inr.format(Math.round(Math.max(0, n)))}`;

/** Plain-language verdict derived strictly from engine output. */
export function verdictFor(r: EngineResult): Verdict {
  const saving = Math.abs(r.estimated_saving);
  if (costsMoreOverThreeYears(r)) {
    const extra = rupees(Math.abs(threeYearSaving(r)));
    if (r.recommendation === 'CLAIM') {
      return {
        tone: 'close',
        headline: 'Claiming is cheaper now, but costs more over 3 years',
        summary: `Claiming leaves you about ${rupees(saving)} better off in the first year. But your No-Claim Bonus takes years to rebuild, so over three years claiming is estimated to cost about ${extra} more. If you can afford the repair, paying yourself works out cheaper.`,
      };
    }
    return {
      tone: 'selfpay',
      headline: 'Paying yourself looks better',
      summary: `The first year is close, but your No-Claim Bonus takes years to rebuild. Over three years, claiming is estimated to cost about ${extra} more than paying the workshop yourself.`,
    };
  }
  if (r.recommendation === 'CLAIM') {
    return {
      tone: 'claim',
      headline: 'Claiming looks better for you',
      summary: `Claiming is estimated to leave you about ${rupees(saving)} better off than paying for the repair yourself, even after losing your No-Claim Bonus next year.`,
    };
  }
  if (r.recommendation === 'SELF-PAY') {
    if (r.estimated_payout <= 0) {
      return {
        tone: 'selfpay',
        headline: 'Paying yourself looks better',
        summary: `${r.not_covered_deduction > 0 ? 'After the parts your policy leaves out, depreciation' : 'After depreciation'} and your deductible, the insurer would pay nothing on this repair, and claiming could still cost you about ${rupees(saving)} in lost No-Claim Bonus.`,
      };
    }
    return {
      tone: 'selfpay',
      headline: 'Paying yourself looks better',
      summary: `Paying the workshop yourself is estimated to cost about ${rupees(saving)} less than claiming, because claiming would cost you your No-Claim Bonus discount.`,
    };
  }
  return {
    tone: 'close',
    headline: 'It’s close: both options cost about the same',
    summary: `The difference is only about ${rupees(saving)}. Many people pay small repairs themselves to keep a clean claim history, but either choice is reasonable.`,
  };
}

/** Step-by-step reasoning, each line traceable to an engine figure. */
export function reasoningSteps(r: EngineResult, p: PolicyInputs) {
  const limited = r.not_covered_deduction > 0;
  return [
    {
      label: 'Total repair bill',
      amount: r.total_estimate,
      kind: 'base' as const,
      detail: 'The sum of the repair costs you entered.',
    },
    {
      label: 'Depreciation on parts',
      amount: -r.depreciation_deduction,
      kind: 'minus' as const,
      detail: p.zeroDep
        ? `You have zero-depreciation cover, so most parts are paid in full. ${limited && p.imt23 ? 'We don’t assume it covers the IMT 23 parts.' : 'Consumables may still be deducted.'}`
        : `Insurers pay less for parts on a ${p.vehicleAgeYears}-year-old ${KINDS[p.kind ?? 'car'].noun}: metal parts lose value with age, plastic and rubber parts are reduced by 50%, glass and labour are not reduced.`,
    },
    ...(limited
      ? [
          {
            label: p.imt23 ? 'Your half of the IMT 23 parts' : 'Not covered without IMT 23',
            amount: -r.not_covered_deduction,
            kind: 'minus' as const,
            detail: p.imt23
              ? 'For lamps, tyres, mudguards, bumpers, bonnet, side parts and paint, standard IMT 23 pays half of what is left after depreciation. Some insurers sell a fuller version.'
              : 'A commercial policy leaves out lamps, tyres, mudguards, bumpers, bonnet, side parts and paint, unless the vehicle is a total loss.',
          },
        ]
      : []),
    {
      label: 'Your deductible',
      amount: -r.deductible_deduction,
      kind: 'minus' as const,
      detail: `The fixed amount you always pay yourself on every claim (the “compulsory excess”).${r.imt23_payment > 0 ? ' It isn’t taken off the IMT 23 parts.' : ''}`,
    },
    {
      label: 'Insurer would pay (estimate)',
      amount: r.estimated_payout,
      kind: 'result' as const,
      detail: 'What your insurer could pay after these rules. The insurer and surveyor make the final decision.',
    },
  ];
}
