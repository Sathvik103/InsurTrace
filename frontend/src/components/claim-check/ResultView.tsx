'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DUR, EASE, STAGGER } from '@/lib/motion';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { MessagesSquare } from 'lucide-react';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { nextNcb } from '@/lib/engine';
import {
  analyzeClaim,
  costsMoreOverThreeYears,
  EngineResult,
  PolicyInputs,
  reasoningSteps,
  RepairLine,
  rupees,
  threeYearBreakEven,
  threeYearPremiumImpact,
  threeYearSaving,
  verdictFor,
} from '@/lib/claimCheck';
import { useAssistant } from '@/context/AssistantContext';
import { VerdictPlate } from '@/components/common/VerdictPlate';
import { Disclosure, DisclosureGroup } from '@/components/common/Disclosure';
import { RepairOrSell } from './RepairOrSell';

/**
 * The answer first: which way to go, and what each way costs. Everything that
 * backs it up is one tap away and closed to begin with.
 */
export function ResultView({ result, policy, items }: { result: EngineResult; policy: PolicyInputs; items: RepairLine[] }) {
  const reduce = useReducedMotion();
  const { open } = useAssistant();
  const verdict = verdictFor(result);
  const threeYear = threeYearPremiumImpact(result);
  // When next year and the next three years disagree, compare over three.
  const longRun = costsMoreOverThreeYears(result);
  const bonusLost = longRun ? threeYear : result.future_ncb_impact;
  const claimTotal = result.immediate_out_of_pocket + bonusLost;
  const payTotal = result.self_pay_cost;
  const saving = longRun ? threeYearSaving(result) : result.estimated_saving;
  const max = Math.max(claimTotal, payTotal, 1);

  return (
    <div className="space-y-4">
      <motion.section
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DUR.base, ease: EASE }}
        className="rounded-2xl bg-ink-950 p-6 text-white sm:p-10"
      >
        <motion.div initial={reduce ? false : { scale: 1.12, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.12, duration: DUR.base, ease: EASE }} className="origin-left">
          <VerdictPlate tone={verdict.tone} size="lg" />
        </motion.div>
        <h2 className="mt-7 max-w-xl font-display text-2xl font-semibold leading-snug sm:text-3xl">
          {verdict.tone === 'close' && !longRun
            ? `There is only about ${rupees(Math.abs(saving))} in it.`
            : `${saving > 0 ? 'Claiming' : 'Paying yourself'} leaves you about ${rupees(Math.abs(saving))} better off${longRun ? ' over three years' : ''}.`}
        </h2>

        <dl className="mt-8 space-y-6">
          {[
            { label: 'If you claim', total: claimTotal, win: claimTotal < payTotal },
            { label: 'If you pay yourself', total: payTotal, win: payTotal <= claimTotal },
          ].map((o, i) => (
            <div key={o.label}>
              <div className="flex items-baseline justify-between gap-4">
                <dt className={o.win ? 'font-semibold text-white' : 'text-white/75'}>{o.label}</dt>
                <dd><AnimatedNumber value={o.total} className={`font-display text-3xl font-bold sm:text-4xl ${o.win ? 'text-signal' : 'text-white/75'}`} /></dd>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-md bg-white/10" aria-hidden="true">
                <motion.div
                  className={`h-full w-full origin-left rounded-md ${o.win ? 'bg-signal' : 'bg-white/35'}`}
                  initial={reduce ? false : { scaleX: 0 }}
                  animate={{ scaleX: o.total / max }}
                  style={{ originX: 0 }}
                  transition={{ delay: 0.2 + i * STAGGER, duration: DUR.slow, ease: EASE }}
                />
              </div>
            </div>
          ))}
        </dl>
        <button type="button" onClick={() => open(verdict.tone === 'claim' ? 'Argue the other side' : 'Convince me to claim')} className="vs-btn-ghost-dark mt-9 py-3 text-sm">
          <MessagesSquare className="h-4 w-4" aria-hidden="true" /> Not convinced? Argue with me
        </button>
      </motion.section>

      <DisclosureGroup>
        <Disclosure title="What the insurer would pay" value={rupees(result.estimated_payout)}>
          <PayoutSteps result={result} policy={policy} />
        </Disclosure>
        <Disclosure title="What claiming does to your bonus" value={bonusLost > 0 ? `${rupees(bonusLost)} lost` : 'No loss'}>
          <BonusChart result={result} policy={policy} threeYear={threeYear} />
        </Disclosure>
        <Disclosure title="What if the bill changes?">
          <WhatIf policy={policy} items={items} base={result} />
        </Disclosure>
        <RepairOrSell
          repairBill={result.total_estimate}
          idv={policy.idv}
          deductible={policy.deductible}
          yourRepairCost={Math.min(result.effective_claim_cost, result.self_pay_cost)}
          ncbLoss={result.future_ncb_impact}
        />
      </DisclosureGroup>

      <p className="px-1 text-sm text-ink-500">An estimate from standard rules and the numbers you gave. Your insurer and surveyor decide the settlement.</p>
    </div>
  );
}

function PayoutSteps({ result, policy }: { result: EngineResult; policy: PolicyInputs }) {
  return (
    <ol className="divide-y divide-ink-100">
      {reasoningSteps(result, policy).map((s) => (
        <li key={s.label} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-baseline justify-between gap-4">
            <span className={s.kind === 'result' ? 'font-semibold text-ink-900' : 'text-ink-700'}>{s.label}</span>
            <span className={`tabular font-semibold ${s.kind === 'minus' ? 'text-loss' : s.kind === 'result' ? 'text-gain' : 'text-ink-900'}`}>
              {s.kind === 'minus' ? '−' : ''}{rupees(Math.abs(s.amount))}
            </span>
          </div>
          {s.kind === 'minus' && <p className="mt-1 max-w-lg text-sm leading-relaxed text-ink-500">{s.detail}</p>}
        </li>
      ))}
    </ol>
  );
}

/** Renewal premium for each of the next three years, both ways. */
function BonusChart({ result, policy, threeYear }: { result: EngineResult; policy: PolicyInputs; threeYear: number }) {
  const reduce = useReducedMotion();
  const years = result.simulation_3_year;
  const max = Math.max(...years.flatMap((y) => [y.claim_premium, y.self_pay_premium]), 1);
  return (
    <div>
      <p className="max-w-lg text-ink-600">
        Your {nextNcb(policy.ncbPercentage, false)}% discount for next year goes to 0% and builds up again slowly. Over three renewals that adds about{' '}
        <span className="tabular font-semibold text-loss">{rupees(threeYear)}</span>.
      </p>
      <div className="mt-6 grid grid-cols-3 gap-4 sm:gap-8">
        {years.map((y, i) => (
          <div key={y.year}>
            <div className="flex h-36 items-end gap-2">
              {[
                { v: y.claim_premium, c: 'bg-loss/75', label: 'If you claim' },
                { v: y.self_pay_premium, c: 'bg-forest-500', label: 'If you pay yourself' },
              ].map((b) => (
                <div key={b.label} className="flex h-full flex-1 flex-col justify-end">
                  <span className="tabular mb-1 text-center text-xs font-semibold text-ink-700">{rupees(b.v)}</span>
                  <motion.div
                    className={`w-full rounded-t-md ${b.c}`}
                    initial={reduce ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    style={{ originY: 1, height: `${(b.v / max) * 82}%` }}
                    transition={{ delay: i * STAGGER, duration: DUR.slow, ease: EASE }}
                    role="img"
                    aria-label={`${b.label}, year ${y.year}: ${rupees(b.v)}`}
                  />
                </div>
              ))}
            </div>
            <p className="mt-2 text-center text-sm text-ink-500">Year {y.year}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-5 text-sm text-ink-600">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-loss/75" /> If you claim</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-forest-500" /> If you pay yourself</span>
      </div>
    </div>
  );
}

/** Live re-calculation through the real engine as the user drags the repair bill. */
function WhatIf({ policy, items, base }: { policy: PolicyInputs; items: RepairLine[]; base: EngineResult }) {
  const [factor, setFactor] = useState(1);
  const [live, setLive] = useState<EngineResult>(base);
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    if (factor === 1) return;
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      setBusy(true);
      try {
        const scaled = items.map((i) => ({ ...i, cost: Math.round(i.cost * factor) }));
        setLive(await analyzeClaim(policy, scaled, c.signal));
      } catch {
        /* keep the last good result */
      } finally {
        if (!c.signal.aborted) setBusy(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [factor, items, policy, base]);

  const shown = factor === 1 ? base : live;
  const verdict = useMemo(() => verdictFor(shown), [shown]);
  const total = shown.total_estimate;
  const breakEven = threeYearBreakEven(base, policy.deductible);

  return (
    <div>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="flex-1">
          <input
            type="range"
            min={0.05}
            max={3}
            step={0.05}
            value={factor}
            onChange={(e) => setFactor(parseFloat(e.target.value))}
            className="w-full accent-ink-950"
            aria-label="Repair bill"
            aria-valuetext={rupees(total)}
          />
          <div className="mt-1 flex justify-between text-xs text-ink-400">
            <span>Smaller bill</span>
            <button type="button" onClick={() => setFactor(1)} className="font-medium text-forest-700 hover:underline">
              Reset to your bill
            </button>
            <span>Bigger bill</span>
          </div>
        </div>
        <div className={`w-full rounded-lg bg-ink-50 p-5 transition-opacity sm:w-72 ${busy ? 'opacity-60' : ''}`}>
          <p className="text-xs text-ink-500">Repair bill</p>
          <AnimatedNumber value={total} className="block text-2xl font-semibold text-ink-900" duration={0.4} />
          <motion.p key={verdict.tone} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-2 text-sm font-semibold text-ink-800">
            {verdict.headline}
          </motion.p>
        </div>
      </div>
      {breakEven > 0 && Number.isFinite(breakEven) && (
        <p className="mt-5 text-sm text-ink-600">
          On your policy, claiming starts to pay off above a bill of about <span className="tabular font-semibold text-ink-900">{rupees(breakEven)}</span>, counting three years of lost bonus.
        </p>
      )}
    </div>
  );
}
