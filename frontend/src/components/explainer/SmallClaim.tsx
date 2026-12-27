'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { VerdictPlate } from '@/components/common/VerdictPlate';
import { rupees } from '@/lib/claimCheck';
import { smallClaimStory } from '@/lib/explainer';
import { DUR, EASE } from '@/lib/motion';
import { useReducedMotion } from '@/lib/useReducedMotion';

const story = smallClaimStory();
const LAST = story.steps.length - 1;
const STEP_MS = [2600, 4600, 4800]; // time to read each caption before the next scene

const HEIGHT = 300; // px for the taller stack; both share one scale
const px = (amount: number) => (amount / story.claimCost) * HEIGHT;

interface BlockProps {
  label: string;
  amount: number;
  /** Rupees already stacked below this block. */
  from?: number;
  shown: boolean;
  /** Where it comes from and goes to, in px above its place. */
  away?: number;
  lift?: number;
  still: boolean;
  className: string;
}

/** One amount of money, drawn to scale. */
function Block({ label, amount, from = 0, shown, away = 0, lift = 0, still, className }: BlockProps) {
  const height = px(amount);
  const tall = height > 48;
  return (
    <motion.div
      initial={false}
      animate={{ opacity: shown ? 1 : 0, y: shown ? -lift : -away }}
      transition={{ duration: still ? 0 : DUR.slow, ease: EASE }}
      style={{ height, bottom: px(from) }}
      className={`absolute inset-x-0 flex overflow-hidden px-2.5 sm:px-3 ${tall ? 'flex-col justify-center' : 'items-center justify-between gap-2'} ${className}`}
    >
      <span className={tall ? 'text-sm leading-tight' : 'text-xs leading-none'}>{label}</span>
      <span className={`tabular font-semibold ${tall ? 'text-xl leading-tight' : 'text-xs leading-none'}`}>{rupees(amount)}</span>
    </motion.div>
  );
}

function Stage({ step, still }: { step: number; still: boolean }) {
  const claimTotal = [story.bill, story.youPayNow, story.claimCost, story.claimCost][step];
  return (
    // The captions beside it say the same in words, so screen readers skip the drawing.
    <div aria-hidden="true">
      {/* On small screens the list sits below the fold, so the current caption goes above the drawing. */}
      <div className="mb-3 min-h-32 lg:hidden">
        <p className="font-display text-2xl font-bold text-ink-950">{story.steps[step].title}</p>
        <p className="mt-1 text-ink-700">{story.steps[step].body}</p>
      </div>
      <div className="relative" style={{ height: HEIGHT + 24 }}>
        <div className="absolute inset-x-0 bottom-0 grid grid-cols-2 gap-4 border-b-2 border-ink-950 sm:gap-10" style={{ height: HEIGHT }}>
          <div className="relative">
            <Block label="Workshop bill" amount={story.bill} shown still={still} className="bg-ink-950 text-white" />
          </div>
          <div className="relative">
            <Block label="Depreciation" amount={story.depreciation} shown={step >= 1} still={still} className="bg-ink-700 text-white" />
            <Block label="Deductible" amount={story.deductible} from={story.depreciation} shown={step >= 1} still={still} className="bg-ink-500 text-white" />
            <Block label="Insurer pays" amount={story.insurerPays} from={story.youPayNow} shown={step === 1} lift={12} away={step > 1 ? 48 : 0} still={still} className="bg-gain-soft text-gain" />
            <Block label="Lost bonus" amount={story.bonusLost} from={story.youPayNow} shown={step >= 2} away={64} still={still} className="bg-loss text-white" />
            <Block label="Workshop bill" amount={story.bill} shown={step === 0} still={still} className="bg-ink-950 text-white" />
          </div>
        </div>
        {/* The repair's own cost, carried across so the overshoot is visible. */}
        <motion.div
          initial={false}
          animate={{ opacity: step >= 2 ? 1 : 0 }}
          transition={{ duration: still ? 0 : DUR.base, ease: EASE }}
          style={{ bottom: px(story.bill) }}
          className="absolute inset-x-0 border-t-2 border-dashed border-signal"
        />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-4 sm:gap-10">
        {[
          { name: 'Pay it yourself', total: story.payCost, strong: step === LAST },
          { name: 'Claim it', total: claimTotal, strong: false },
        ].map((c) => (
          <div key={c.name}>
            <p className="text-sm text-ink-600">{c.name}</p>
            <p className={`tabular font-display text-2xl font-bold sm:text-3xl ${c.strong ? 'text-gain' : 'text-ink-950'}`}>{rupees(c.total)}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 h-11">
        <motion.div initial={false} animate={{ opacity: step === LAST ? 1 : 0 }} transition={{ duration: still ? 0 : DUR.base, ease: EASE }}>
          <VerdictPlate tone="selfpay" className="text-xl" />
        </motion.div>
      </div>
    </div>
  );
}

/**
 * Four short scenes showing how a small claim can cost more than the repair.
 * Plays once when it scrolls into view and can be paused, replayed or stepped
 * through. With reduced motion it opens on the finished picture and nothing moves.
 */
export function SmallClaim() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const [chosen, setChosen] = useState<number | null>(null); // null until the first scene change
  const [playing, setPlaying] = useState(true);
  const step = chosen ?? (reduce ? LAST : 0);
  const running = playing && !reduce && step < LAST;

  useEffect(() => {
    if (!running || !inView) return;
    const t = setTimeout(() => setChosen(step + 1), STEP_MS[step]);
    return () => clearTimeout(t);
  }, [running, inView, step]);

  const toggle = () => {
    if (step === LAST) {
      setChosen(0);
      setPlaying(true);
    } else setPlaying((p) => !p);
  };
  const [Icon, label] = step === LAST ? ([RotateCcw, 'Play again'] as const) : running ? ([Pause, 'Pause'] as const) : ([Play, 'Play'] as const);

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-16">
      <div ref={ref}>
        <Stage step={step} still={reduce} />
      </div>
      <div>
        <ol className="space-y-1">
          {story.steps.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                aria-current={i === step ? 'step' : undefined}
                onClick={() => {
                  setPlaying(false);
                  setChosen(i);
                }}
                className={`grid w-full grid-cols-[1.75rem_1fr] rounded-lg px-3 py-3 text-left transition-colors ${i === step ? 'bg-paper' : 'hover:bg-ink-50'}`}
              >
                <span className={`tabular font-display text-lg font-bold ${i === step ? 'text-ink-950' : 'text-ink-500'}`}>{i + 1}</span>
                <span>
                  <span className={`block font-display text-lg font-bold ${i === step ? 'text-ink-950' : 'text-ink-600'}`}>{s.title}</span>
                  <span className="sr-only text-ink-600 lg:not-sr-only lg:mt-0.5 lg:block">{s.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 px-3">
          {!reduce && (
            <button type="button" onClick={toggle} className="vs-btn-secondary py-2.5">
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          )}
          <p className="max-w-sm flex-1 basis-60 text-sm text-ink-500">{story.assumptions}</p>
        </div>
      </div>
    </div>
  );
}
