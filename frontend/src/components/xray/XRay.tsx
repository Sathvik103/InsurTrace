'use client';

import React, { useMemo, useState } from 'react';
import { EASE, SPRING } from '@/lib/motion';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { AlertTriangle, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { Imt21Tick } from '@/components/vehicle/Imt21Tick';
import { KindPicker } from '@/components/vehicle/KindPicker';
import { KINDS, type VehicleKind } from '@/lib/vehicleKind';
import { CATEGORY_LABEL, newLine, xray, XCategory, XLine, XPolicy } from '@/lib/xray';
import { metalDepreciation } from '@/lib/engine';
import { rupees } from '@/lib/claimCheck';
import { TOTAL_LOSS_RATIO } from '@/lib/repairOrSell';

const CATS = Object.keys(CATEGORY_LABEL) as XCategory[];
const SHORT: Record<XCategory, string> = { metal: 'Metal', plastic: 'Plastic', glass: 'Glass', fiberglass: 'Fibre', labour: 'Labour', consumables: 'Consumable' };

/** Editable quote lines + live X-ray. Fully on-device. */
export function XRay({
  lines,
  onLinesChange,
  policy,
  onPolicyChange,
  editable = true,
  compact = false,
}: {
  lines: XLine[];
  onLinesChange?: (l: XLine[]) => void;
  policy: XPolicy;
  onPolicyChange?: (p: XPolicy) => void;
  editable?: boolean;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const r = useMemo(() => xray(lines, policy), [lines, policy]);
  const priced = r.lines.filter((l) => l.cost > 0);
  const topIds = new Set([...priced].sort((a, b) => b.youShare - a.youShare).filter((l) => l.youShare > 0).slice(0, 2).map((l) => l.id));
  const insurerPct = r.total ? (r.insurerPays / r.total) * 100 : 0;
  const share = policy.idv > 0 ? r.total / policy.idv : 0;
  const kind = policy.kind ?? 'car';
  const { noun, imt21: limitedKind, deductibles, deductibleNote } = KINDS[kind];
  const usual = deductibles.map((d) => d.value);
  const pickKind = (next: VehicleKind) => {
    const was = KINDS[kind].deductible ?? 0;
    onPolicyChange?.({ ...policy, kind: next, deductible: policy.deductible === was ? (KINDS[next].deductible ?? 0) : policy.deductible });
  };
  const update = (id: string, patch: Partial<XLine>) => onLinesChange?.(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  return (
    <div className="space-y-5">
      {/* Summary */}
      <section className="relative overflow-hidden rounded-2xl bg-ink-950 p-6 text-white sm:p-8">
        <div className="relative grid gap-6 sm:grid-cols-3">
          <Stat label="Repair quote" value={r.total} />
          <Stat label="Insurer would pay" value={r.insurerPays} tone="text-signal" />
          <Stat label="You would pay" value={r.youPay} tone="text-ember" />
        </div>

        {/* One bar, one segment per line, each split insurer | you */}
        <div className="relative mt-7">
          <div className="flex h-12 gap-1 overflow-hidden rounded-2xl" role="group" aria-label={`Insurer pays ${Math.round(insurerPct)} percent of the quote`}>
            {priced.length === 0 && <div className="flex-1 rounded-2xl bg-white/[0.06]" />}
            {priced.map((l) => {
              const youPct = l.youRate * 100;
              const dim = hover && hover !== l.id;
              return (
                <motion.button
                  type="button"
                  key={l.id}
                  layout
                  onMouseEnter={() => setHover(l.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(l.id)}
                  onBlur={() => setHover(null)}
                  aria-label={`${l.label || CATEGORY_LABEL[l.category]}: insurer ${rupees(l.insurerShare)}, you ${rupees(l.youShare)}`}
                  className="relative flex h-full overflow-hidden rounded-lg transition-opacity duration-300"
                  style={{ flexGrow: l.cost, flexBasis: 0, opacity: dim ? 0.35 : 1 }}
                  transition={{ duration: reduce ? 0 : 0.5, ease: EASE }}
                >
                  <motion.span className="h-full bg-signal" initial={false} animate={{ width: `${100 - youPct}%` }} transition={{ duration: reduce ? 0 : 0.6, ease: EASE }} />
                  <motion.span className="h-full bg-ember" initial={false} animate={{ width: `${youPct}%` }} transition={{ duration: reduce ? 0 : 0.6, ease: EASE }} />
                </motion.button>
              );
            })}
          </div>
          <div className="mt-3 flex min-h-5 flex-wrap items-center justify-between gap-2 text-xs text-white/75">
            {hover && priced.find((l) => l.id === hover) ? (
              (() => {
                const l = priced.find((x) => x.id === hover)!;
                return (
                  <span className="font-medium text-white">
                    {l.label || CATEGORY_LABEL[l.category]}: insurer {rupees(l.insurerShare)}, you {rupees(l.youShare)}
                    {l.limited ? (policy.imt23 ? ' (IMT 23 pays half after depreciation)' : ' (not covered without IMT 23)') : l.youRate ? ` (${Math.round(l.youRate * 100)}% depreciation)` : ' (not depreciated)'}
                  </span>
                );
              })()
            ) : (
              <>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-signal" /> Insurer {Math.round(insurerPct)}%</span>
                <span className="flex items-center gap-1.5">
                  You: depreciation {rupees(r.depreciation)}{r.notCovered > 0 ? ` + ${policy.imt23 ? 'half of IMT 23 parts' : 'parts not covered'} ${rupees(r.notCovered)}` : ''} + deductible {rupees(r.deductible)}{r.idvCapped ? ' + amount above IDV' : ''}
                  <span className="h-2 w-2 rounded-full bg-ember" />
                </span>
              </>
            )}
          </div>
        </div>

        {r.youPayWithImt23 !== undefined && r.youPay - r.youPayWithImt23 > 0 && (
          <p className="relative mt-5 rounded-2xl border border-white/10 px-4 py-3 text-sm text-white/75">
            With the IMT 23 add-on you’d pay about <strong className="tabular text-white">{rupees(r.youPayWithImt23)}</strong> on this quote,{' '}
            <strong className="tabular text-signal">{rupees(r.youPay - r.youPayWithImt23)}</strong> less. Check whether your policy has it.
          </p>
        )}
        {r.youPayWithImt23 === undefined && r.youPayWithZeroDep !== undefined && r.youPay - r.youPayWithZeroDep > 0 && (
          <p className="relative mt-5 rounded-2xl border border-white/10 px-4 py-3 text-sm text-white/75">
            With zero-depreciation cover you’d pay about <strong className="tabular text-white">{rupees(r.youPayWithZeroDep)}</strong> on this quote,{' '}
            <strong className="tabular text-signal">{rupees(r.youPay - r.youPayWithZeroDep)}</strong> less. Worth checking at your next renewal.
          </p>
        )}
      </section>

      {share >= TOTAL_LOSS_RATIO && (
        <div className="flex flex-col gap-3 rounded-xl border border-ember/40 bg-loss-soft p-5 sm:flex-row sm:items-center">
          <AlertTriangle className="h-5 w-5 shrink-0 text-loss" />
          <p className="flex-1 text-sm text-ink-800">
            <span className="font-semibold">This quote is {Math.round(share * 100)}% of the IDV.</span> Many policies treat repairs above about 75% of the IDV as a total loss, and selling it as it is might also beat repairing.
          </p>
          <Link href="/decision" className="vs-btn-primary shrink-0 py-2.5">Compare repair vs sell <ArrowRight className="h-4 w-4" /></Link>
        </div>
      )}

      {/* Policy controls */}
      {onPolicyChange && (
        <section className="space-y-6 rounded-2xl border border-ink-100 bg-white p-6">
          <KindPicker value={kind} onChange={pickKind} className="sm:grid-cols-3 xl:grid-cols-5" />
          <div className="grid gap-5 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-ink-800">Age of the {noun}</span>
              <span className="tabular text-xs text-ink-500">
                {policy.ageYears} yr{policy.ageYears === 1 ? '' : 's'} · metal {Math.round(metalDepreciation(policy.ageYears) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={policy.ageYears}
              onChange={(e) => onPolicyChange({ ...policy, ageYears: Number(e.target.value) })}
              aria-label={`Age of the ${noun} in years`}
              className="mt-4 w-full accent-ink-950"
            />
            <p className="mt-1 text-xs text-ink-400">Metal parts lose more with age. Plastic is always 50%.</p>
          </div>
          <div>
            <span className="text-sm font-medium text-ink-800">Deductible</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {usual.map((d) => (
                <button key={d} type="button" onClick={() => onPolicyChange({ ...policy, deductible: d })} aria-pressed={policy.deductible === d} className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${policy.deductible === d ? 'bg-ink-950 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'}`}>
                  {rupees(d)}
                </button>
              ))}
              <MoneyBox label="Deductible amount" value={usual.includes(policy.deductible) ? 0 : policy.deductible} onChange={(v) => onPolicyChange({ ...policy, deductible: v })} placeholder={usual.length ? 'Other' : 'Amount'} small />
            </div>
            {kind !== 'car' && <p className="mt-2 text-xs text-ink-500">{deductibleNote}</p>}
          </div>
          <div className="space-y-3">
            <label className="block">
              <span className="text-sm font-medium text-ink-800">IDV</span>
              <MoneyBox value={policy.idv} onChange={(v) => onPolicyChange({ ...policy, idv: v })} placeholder="e.g. 6,00,000" />
            </label>
            <Switch label="Zero-dep cover" on={policy.zeroDep} onChange={(zeroDep) => onPolicyChange({ ...policy, zeroDep })} />
            {limitedKind && <Switch label="IMT 23 add-on" on={!!policy.imt23} onChange={(imt23) => onPolicyChange({ ...policy, imt23 })} />}
          </div>
          </div>
        </section>
      )}

      {/* Lines */}
      <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
        <ul className="divide-y divide-ink-50">
          <AnimatePresence initial={false}>
            {r.lines.map((l) => {
              const youPct = l.cost ? l.youRate * 100 : 0;
              const top = topIds.has(l.id);
              const lit = hover === l.id;
              return (
                <motion.li
                  key={l.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  onMouseEnter={() => setHover(l.id)}
                  onMouseLeave={() => setHover(null)}
                  className={`grid gap-3 px-5 py-4 transition-colors duration-300 md:grid-cols-[1fr_120px_1fr] md:items-start md:gap-5 ${lit ? 'bg-paper' : ''}`}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      {editable ? (
                        <input value={l.label} onChange={(e) => update(l.id, { label: e.target.value })} placeholder="Item, e.g. front bumper" aria-label="Item description" className="w-full bg-transparent font-medium text-ink-950 placeholder:text-ink-300 focus:outline-none" />
                      ) : (
                        <p className="font-medium text-ink-950">{l.label || 'Item'}</p>
                      )}
                      {top && <span className="shrink-0 rounded-md bg-loss/10 px-2 py-0.5 text-[10px] font-semibold text-loss">Big cost to you</span>}
                    </div>
                    {editable ? (
                      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Material">
                        {CATS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={l.category === c}
                            onClick={() => update(l.id, { category: c })}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${l.category === c ? 'bg-ink-950 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}
                          >
                            {SHORT[c]}
                          </button>
                        ))}
                        {limitedKind && <Imt21Tick checked={l.limited} onChange={(imt21) => update(l.id, { imt21 })} />}
                      </div>
                    ) : (
                      <p className="text-xs text-ink-500">{CATEGORY_LABEL[l.category]}{l.limited ? ' · needs IMT 23' : ''}</p>
                    )}
                  </div>
                  {editable ? (
                    <MoneyBox value={l.cost} onChange={(v) => update(l.id, { cost: v })} placeholder="Cost" />
                  ) : (
                    <p className="tabular text-right font-medium text-ink-950">{rupees(l.cost)}</p>
                  )}
                  <div className="space-y-1.5">
                    <div className="flex h-2.5 overflow-hidden rounded-md bg-ink-50">
                      <motion.span className="h-full bg-signal-600" initial={false} animate={{ width: l.cost ? `${100 - youPct}%` : '0%' }} transition={{ duration: reduce ? 0 : 0.5, ease: EASE }} />
                      <motion.span className="h-full bg-ember" initial={false} animate={{ width: `${youPct}%` }} transition={{ duration: reduce ? 0 : 0.5, ease: EASE }} />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="tabular font-medium text-signal-700">Insurer {rupees(l.insurerShare)}</span>
                      <span className="tabular font-medium text-loss">You {rupees(l.youShare)}{l.youRate ? ` · ${Math.round(l.youRate * 100)}%` : ''}</span>
                      {editable && (
                        <button type="button" onClick={() => onLinesChange?.(lines.filter((x) => x.id !== l.id))} className="ml-2 rounded-md p-1 text-ink-300 transition hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${l.label || 'item'}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {!compact && l.tip && <p className="text-xs leading-relaxed text-ink-500">{l.tip}</p>}
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        {editable && (
          <button type="button" onClick={() => onLinesChange?.([...lines, newLine()])} className="flex w-full items-center gap-2 border-t border-ink-100 px-5 py-3.5 text-sm font-medium text-ink-500 transition hover:bg-paper hover:text-ink-950">
            <Plus className="h-4 w-4" /> Add a line
          </button>
        )}
      </section>
      <p className="text-xs leading-relaxed text-ink-500">
        Uses the standard depreciation schedule insurers commonly apply. Your policy wording, add-ons and the surveyor’s assessment decide the actual settlement.{limitedKind && ` We guess which lines need IMT 23 from their names${editable ? ', so check each tick. If one line mixes labour and paint, split it in two.' : '. The claim check lets you correct them.'}`}
      </p>
    </div>
  );
}

function Stat({ label, value, tone = 'text-white' }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <p className="text-xs text-white/65">{label}</p>
      <AnimatedNumber value={value} duration={0.5} className={`mt-1 block font-display text-4xl font-bold tracking-tight ${tone}`} />
    </div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between rounded-2xl border border-ink-100 px-4 py-2.5 text-sm font-medium text-ink-800">
      {label}
      <span className={`relative h-6 w-11 rounded-full transition-colors ${on ? 'bg-ink-950' : 'bg-ink-200'}`}>
        <motion.span layout className={`absolute top-1 h-4 w-4 rounded-full ${on ? 'right-1 bg-signal' : 'left-1 bg-white'}`} transition={{ ...SPRING }} />
      </span>
    </button>
  );
}

function MoneyBox({ value, onChange, placeholder, small, label }: { label?: string; value: number; onChange: (v: number) => void; placeholder?: string; small?: boolean }) {
  return (
    <span className={`relative block ${small ? 'w-28' : 'mt-1.5'}`}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-400">₹</span>
      <input
        inputMode="numeric"
        aria-label={label}
        value={value ? new Intl.NumberFormat('en-IN').format(value) : ''}
        placeholder={placeholder}
        onChange={(e) => onChange(Number(e.target.value.replace(/[^\d]/g, '').slice(0, 9)) || 0)}
        className={`vs-input tabular pl-7 text-right text-sm ${small ? 'py-1.5' : 'py-2'}`}
      />
    </span>
  );
}

export { newLine };
export type { XLine, XPolicy };
