/**
 * The story behind the "small claim" animation. Every figure comes from the real
 * claim engine; the captions are built from those figures, so they can't drift.
 */

import { calculateDecision, RULE_VERSION } from '@/lib/engine';
import { rupees } from '@/lib/claimCheck';

/** The fictional example shared by the animation and the slider under it. */
export const EXAMPLE = { bill: 12000, category: 'plastic', ageYears: 2, ncb: 35, idv: 600000, deductible: 1000, premium: 14000 } as const;

export function smallClaimStory(example: Omit<typeof EXAMPLE, 'bill'> & { bill: number } = EXAMPLE) {
  const r = calculateDecision({
    vehicle: { age_years: example.ageYears },
    policy: { idv: example.idv, deductible: example.deductible, ncb_percentage: example.ncb, zero_depreciation_addon: false, rule_version: RULE_VERSION },
    repair_items: [{ category: example.category, cost: example.bill }],
    estimated_base_premium_next_year: example.premium,
  });
  const nextYear = r.simulation_3_year[0];
  const wear = Math.round((r.depreciation_deduction / r.total_estimate) * 100);
  const extra = r.effective_claim_cost - r.self_pay_cost;
  return {
    bill: r.total_estimate,
    depreciation: r.depreciation_deduction,
    deductible: r.deductible_deduction,
    insurerPays: r.estimated_payout,
    youPayNow: r.immediate_out_of_pocket,
    bonusLost: r.future_ncb_impact,
    claimCost: r.effective_claim_cost,
    payCost: r.self_pay_cost,
    extra,
    steps: [
      { title: `The workshop quotes ${rupees(r.total_estimate)}`, body: 'For a new front bumper.' },
      {
        title: `The insurer pays ${rupees(r.estimated_payout)}`,
        body: `It takes ${wear}% off plastic parts for wear, then your ${rupees(r.deductible_deduction)} deductible. You still pay ${rupees(r.immediate_out_of_pocket)}.`,
      },
      {
        title: 'Then you lose your discount',
        body: `Without a claim, your No-Claim Bonus would be ${nextYear.self_pay_ncb}% next year. Now it’s ${nextYear.claim_ncb}%, so your premium is ${rupees(r.future_ncb_impact)} higher.`,
      },
      { title: `Claiming costs ${rupees(r.effective_claim_cost)}`, body: `That’s ${rupees(extra)} more than just paying the workshop.` },
    ],
    assumptions: `An example, not a quote: a ${example.ageYears}-year-old car with a ${example.ncb}% bonus, a ${rupees(example.premium)} premium and no zero-dep cover.`,
  };
}
