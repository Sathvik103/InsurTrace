'use client';

import React, { useMemo, useState } from 'react';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { calculateDecision, metalDepreciation, RULE_VERSION } from '@/lib/engine';
import { NCB_STEPS, rupees } from '@/lib/claimCheck';
import { Heading } from './Heading';

const PREMIUM = 18000;
const IDV = 600000;
const DEDUCTIBLE = 1000;
const MATERIALS = ['plastic', 'metal', 'glass', 'mixed'] as const;
type Material = (typeof MATERIALS)[number];
type Part = { label: string; value: number; color: string; note?: string };

/** One amount as a bar, cut into the parts that make it up. All bars share a scale. */
function Bar({ title, total, parts, max }: { title: string; total: number; parts: Part[]; max: number }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-4">
        <span className="font-semibold text-ink-950">{title}</span>
        <AnimatedNumber value={total} duration={0.4} className="font-display text-2xl font-bold text-ink-950" />
      </p>
      <div className="mt-2 flex h-11 gap-0.5 overflow-hidden rounded-md" aria-hidden="true">
        {parts.map((p) => (
          <div key={p.label} className={`h-full transition-[width] duration-500 ease-out-expo ${p.color}`} style={{ width: `${(p.value / max) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-ink-600">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className={`h-3 w-3 shrink-0 rounded-sm ${p.color}`} aria-hidden="true" />
            <span>{p.label} <span className="tabular font-semibold text-ink-950">{rupees(p.value)}</span>{p.note && <span className="text-ink-500"> ({p.note})</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Choice<T extends string | number>({ label, options, value, onChange, format = String }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void; format?: (v: T) => string }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-ink-950">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => onChange(o)} aria-pressed={value === o} className={`min-h-9 rounded-md px-2.5 text-sm font-medium capitalize transition-colors ${value === o ? 'bg-ink-950 text-white' : 'bg-white text-ink-700 hover:bg-ink-100'}`}>
            {format(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Range({ label, shown, ...input }: { label: string; shown: string; min: number; max: number; step: number; value: number; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm font-semibold text-ink-950">{label} <span className="tabular">{shown}</span></span>
      <input type="range" {...input} className="mt-3 w-full accent-ink-950" />
    </label>
  );
}

/** Where a saving falls on the rule line, in %. The close-call band is stretched so it can be seen. */
function rulePosition(saving: number): number {
  if (saving < -1000) return 30 - 27 * Math.min(1, (-1000 - saving) / 15000);
  if (saving > 2000) return 70 + 27 * Math.min(1, (saving - 2000) / 40000);
  return 30 + (40 * (saving + 1000)) / 3000;
}

/** Change the inputs and watch the real engine split the bill and reach a verdict. */
export function CalcDiagram() {
  const [bill, setBill] = useState(12000);
  const [material, setMaterial] = useState<Material>('plastic');
  const [age, setAge] = useState(3);
  const [ncb, setNcb] = useState(35);

  const r = useMemo(
    () =>
      calculateDecision({
        vehicle: { age_years: age },
        policy: { idv: IDV, deductible: DEDUCTIBLE, ncb_percentage: ncb, zero_depreciation_addon: false, rule_version: RULE_VERSION },
        repair_items: material === 'mixed' ? [{ category: 'metal', cost: bill / 2 }, { category: 'plastic', cost: bill / 2 }] : [{ category: material, cost: bill }],
        estimated_base_premium_next_year: PREMIUM,
      }),
    [bill, material, age, ncb],
  );
  const metal = `${Math.round(metalDepreciation(age) * 100)}%`;
  const wear = { plastic: '50% on plastic', metal: `${metal} on metal at ${age} years`, glass: 'none on glass', mixed: `50% on plastic, ${metal} on metal` }[material];
  const max = Math.max(bill, r.effective_claim_cost);
  const verdict = r.recommendation === 'CLAIM' ? 'Claim it' : r.recommendation === 'SELF-PAY' ? 'Pay it yourself' : 'Close call';

  return (
    <section id="working" className="scroll-mt-24 bg-white px-5 py-20 text-ink-950 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="How a bill becomes a verdict.">Change anything. This runs the same engine as the claim check, in your browser.</Heading>

        <div className="mt-12 grid gap-10 lg:grid-cols-[300px_1fr] lg:gap-14">
          <div className="space-y-7 self-start rounded-xl bg-paper p-5">
            <Range label="Repair bill" shown={rupees(bill)} min={2000} max={100000} step={1000} value={bill} onChange={(e) => setBill(Number(e.target.value))} />
            <Choice label="Mostly" options={MATERIALS} value={material} onChange={setMaterial} />
            <Range label="Car age" shown={`${age} years`} min={0} max={10} step={1} value={age} onChange={(e) => setAge(Number(e.target.value))} />
            <Choice label="No-Claim Bonus now" options={NCB_STEPS} value={ncb} onChange={setNcb} format={(n) => `${n}%`} />
            <p className="text-sm leading-relaxed text-ink-500">Fixed here: IDV {rupees(IDV)}, deductible {rupees(DEDUCTIBLE)}, renewal premium {rupees(PREMIUM)}, no zero-dep cover.</p>
          </div>

          <div className="space-y-9">
            <Bar
              title="The repair bill"
              total={r.total_estimate}
              max={max}
              parts={[
                { label: 'Insurer pays', value: r.estimated_payout, color: 'bg-forest-500' },
                { label: 'Depreciation', value: r.depreciation_deduction, color: 'bg-loss', note: wear },
                { label: 'Deductible', value: Math.max(0, r.total_estimate - r.estimated_payout - r.depreciation_deduction), color: 'bg-ember' },
              ]}
            />
            <Bar
              title="If you claim, it costs you"
              total={r.effective_claim_cost}
              max={max}
              parts={[
                { label: 'Your share of the bill', value: r.immediate_out_of_pocket, color: 'bg-loss' },
                { label: 'Bonus lost next year', value: r.future_ncb_impact, color: 'bg-signal' },
              ]}
            />
            <Bar title="If you pay yourself, it costs you" total={r.self_pay_cost} max={max} parts={[{ label: 'The whole bill, bonus kept', value: r.self_pay_cost, color: 'bg-ink-950' }]} />

            <div className="border-t border-ink-100 pt-7">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-display text-3xl font-bold" aria-live="polite">{verdict}</span>
                <span className="text-ink-600">Claiming {r.estimated_saving < 0 ? 'costs' : 'saves'} <span className="tabular font-semibold text-ink-950">{rupees(Math.abs(r.estimated_saving))}</span></span>
              </p>
              <div className="relative mt-6" aria-hidden="true">
                <div className="absolute -top-1.5 z-10 h-7 w-3 -translate-x-1/2 rounded-sm border-2 border-white bg-ink-950 transition-[left] duration-500 ease-out-expo" style={{ left: `${rulePosition(r.estimated_saving)}%` }} />
                <div className="flex h-4 gap-0.5 overflow-hidden rounded-md">
                  <div className="w-[30%] bg-ink-300" />
                  <div className="w-[40%] bg-signal" />
                  <div className="w-[30%] bg-forest-500" />
                </div>
              </div>
              <div className="mt-2.5 grid grid-cols-[30%_40%_30%] text-sm leading-snug text-ink-600">
                <p>Costs over ₹1,000: pay yourself</p>
                <p className="text-center">In between: close call</p>
                <p className="text-right">Saves over ₹2,000: claim</p>
              </div>
              <p className="mt-5 text-sm text-ink-500">This compares one year. Your insurer and surveyor decide the real settlement.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
