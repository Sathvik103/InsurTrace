'use client';

import React, { useEffect, useRef, useState } from 'react';
import { DUR } from '@/lib/motion';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { analyzeClaim, EngineResult, NCB_STEPS, rupees, verdictFor } from '@/lib/claimCheck';
import { VerdictPlate } from '@/components/common/VerdictPlate';
import { describeApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

const AGES = [
  { label: 'Under 1 yr', years: 0.8 },
  { label: '1–3 yrs', years: 2 },
  { label: '3–5 yrs', years: 4 },
  { label: '5+ yrs', years: 7 },
];

// Stated example assumptions; the full check uses the user's own policy.
const EXAMPLE = { idv: 600000, deductible: 1000, premium: 14000 };

/** Live, sign-in-free preview of the claim check, computed by the real engine. */
export function QuickCheck() {
  const [bill, setBill] = useState(12000);
  const { status: authStatus } = useAuth();
  const checkHref = authStatus === 'authenticated' ? '/decision' : '/login?next=%2Fdecision';
  const [ncb, setNcb] = useState(35);
  const [age, setAge] = useState(2);
  const [plastic, setPlastic] = useState(true);
  const [result, setResult] = useState<EngineResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      setBusy(true);
      try {
        const r = await analyzeClaim(
          { vehicleAgeYears: age, idv: EXAMPLE.idv, deductible: EXAMPLE.deductible, ncbPercentage: ncb, zeroDep: false, nextYearPremium: EXAMPLE.premium },
          [{ category: plastic ? 'plastic' : 'metal', cost: bill }],
          c.signal
        );
        setResult(r);
        setError(null);
      } catch (e) {
        if (!c.signal.aborted) setError(describeApiError(e).title);
      } finally {
        if (!c.signal.aborted) setBusy(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [bill, ncb, age, plastic]);

  const verdict = result ? verdictFor(result) : null;

  return (
    <div className="vs-surface relative p-6 sm:p-7">
      <div className="space-y-6">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="qc-bill" className="text-sm font-medium text-ink-600">Repair bill</label>
            <span className="tabular font-display text-3xl font-bold text-ink-950">{rupees(bill)}</span>
          </div>
          <input id="qc-bill" type="range" min={3000} max={100000} step={1000} value={bill} onChange={(e) => setBill(Number(e.target.value))} className="mt-2 w-full accent-ink-950" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[true, false].map((p) => (
            <button key={String(p)} type="button" onClick={() => setPlastic(p)} aria-pressed={plastic === p} className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${plastic === p ? 'border-ink-950 bg-ink-950 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-ink-300'}`}>
              {p ? 'Bumper / plastic part' : 'Door / metal panel'}
            </button>
          ))}
        </div>

        <div>
          <p className="text-sm font-medium text-ink-600">Your No-Claim Bonus</p>
          <div className="mt-2 grid grid-cols-6 gap-1.5">
            {NCB_STEPS.map((n) => (
              <button key={n} type="button" onClick={() => setNcb(n)} aria-pressed={ncb === n} className={`rounded-lg py-2 text-sm font-semibold transition ${ncb === n ? 'bg-ink-950 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-100 hover:ring-ink-300'}`}>
                {n}%
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-ink-600">Car age</p>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {AGES.map((a) => (
              <button key={a.label} type="button" onClick={() => setAge(a.years)} aria-pressed={age === a.years} className={`rounded-lg py-2 text-sm font-semibold transition ${age === a.years ? 'bg-ink-950 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-100 hover:ring-ink-300'}`}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={`mt-7 border-t border-ink-100 pt-6 transition-opacity ${busy && result ? 'opacity-60' : ''}`}>
        {error && !result ? (
          <p className="text-ink-600">{error}. Try moving the slider again.</p>
        ) : result && verdict ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={verdict.tone} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: DUR.fast }} className="flex min-h-24 flex-col items-start gap-3">
              <VerdictPlate tone={verdict.tone} className="text-3xl" />
              <p className="text-ink-700">{verdict.headline}</p>
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="vs-shimmer h-24 w-full rounded-lg" />
        )}
      </div>

      <Link href={checkHref} className="vs-btn-primary mt-4 w-full">
        Use my own policy <ArrowRight className="h-4 w-4" />
      </Link>
      <p className="mt-3 text-sm text-ink-500">Assumes a ₹1,000 deductible, a ₹14,000 premium and no zero-dep cover.</p>
    </div>
  );
}
