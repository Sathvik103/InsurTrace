'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DUR, EASE, SPRING } from '@/lib/motion';
import Link from 'next/link';
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ArrowRight } from 'lucide-react';
import { calculateDecision, lineDepreciation, RULE_VERSION } from '@/lib/engine';
import { rupees, verdictFor } from '@/lib/claimCheck';
import { VerdictPlate } from '@/components/common/VerdictPlate';
import { SplitWords } from './fx';

/* ---------------------------------------------------------------- example */
// A fictional example, run through the same engine as a real check.
const AGE = 3;
const POLICY = { idv: 650000, deductible: 1000, ncb_percentage: 35, zero_depreciation_addon: false, rule_version: RULE_VERSION };
const PREMIUM = 22000;

type Part = { name: string; category: 'metal' | 'plastic' | 'glass'; cost: number; x: number; y: number };
const PARTS: Part[] = [
  { name: 'Rear door', category: 'metal', cost: 14500, x: 262, y: 138 },
  { name: 'Windshield', category: 'glass', cost: 11200, x: 452, y: 92 },
  { name: 'Bonnet', category: 'metal', cost: 16800, x: 540, y: 116 },
  { name: 'Headlamp', category: 'plastic', cost: 6400, x: 588, y: 130 },
  { name: 'Front bumper', category: 'plastic', cost: 9800, x: 600, y: 156 },
];
const LABOUR = 7400;

/* ---------------------------------------------------------------- car art */
const BODY =
  'M36 168 C34 150 40 133 64 127 L156 112 C188 84 224 66 284 62 L404 60 C446 60 474 78 506 104 L566 115 C594 120 606 136 606 156 L606 168 C606 174 602 178 596 178 L522 178 A44 44 0 0 0 438 178 L198 178 A44 44 0 0 0 114 178 L46 178 C40 178 36 174 36 168 Z';
const WINDOWS = ['M188 110 C210 88 238 76 284 74 L330 73 L332 110 Z', 'M346 73 L402 72 C434 72 458 86 480 108 L348 110 Z'];
const SKELETON = [
  'M64 127 L566 115', // waistline
  'M338 73 L338 172', // B-pillar / door seam
  'M196 112 L198 172', // rear door seam
  'M480 108 L486 172', // A-pillar / front door
  'M506 104 L512 132 L600 136', // bonnet line
  'M60 150 L110 150 M530 150 L604 150', // bumper lines
];

function Wheel({ cx }: { cx: number }) {
  return (
    <g>
      <circle cx={cx} cy={178} r={34} />
      <circle cx={cx} cy={178} r={14} />
      {[0, 60, 120].map((a) => (
        <line key={a} x1={cx + 14 * Math.cos((a * Math.PI) / 180)} y1={178 + 14 * Math.sin((a * Math.PI) / 180)} x2={cx + 30 * Math.cos((a * Math.PI) / 180)} y2={178 + 30 * Math.sin((a * Math.PI) / 180)} />
      ))}
    </g>
  );
}

function CarLines({ skeleton }: { skeleton?: boolean }) {
  return (
    <>
      <path d={BODY} />
      {WINDOWS.map((d) => <path key={d} d={d} />)}
      <path d="M576 124 C588 124 598 128 602 136 L584 138 C578 134 576 130 576 124 Z" />
      <path d="M40 136 L58 132 L60 146 L40 148 Z" />
      <path d="M300 118 L322 118 M440 118 L462 118" strokeLinecap="round" />
      <Wheel cx={156} />
      <Wheel cx={480} />
      {skeleton && SKELETON.map((d) => <path key={d} d={d} strokeDasharray="4 5" />)}
      {skeleton && <rect x={520} y={122} width={58} height={34} rx={6} strokeDasharray="3 4" />}
    </>
  );
}

/* ---------------------------------------------------------------- scanner */
function Scanner() {
  const reduce = useReducedMotion();
  const beam = useMotionValue(-60);
  const [passed, setPassed] = useState(0);
  const seen = reduce ? PARTS.length : passed;
  const maskX = useTransform(beam, (v) => v - 90);
  const glowX = useTransform(beam, (v) => v - 40);

  const result = useMemo(
    () =>
      calculateDecision({
        vehicle: { age_years: AGE },
        policy: POLICY,
        repair_items: [...PARTS.map((p) => ({ category: p.category, cost: p.cost })), { category: 'labour', cost: LABOUR }],
        estimated_base_premium_next_year: PREMIUM,
      }),
    []
  );

  useMotionValueEvent(beam, 'change', (v) => {
    const n = PARTS.filter((p) => p.x < v).length;
    setPassed((prev) => (prev === n ? prev : n));
  });

  useEffect(() => {
    if (reduce) return;
    const c = animate(beam, [-60, 700], { duration: 3.4, ease: 'easeInOut', delay: 0.9, repeat: Infinity, repeatDelay: 5.5 });
    return () => c.stop();
  }, [beam, reduce]);

  const done = seen === PARTS.length;
  const verdict = verdictFor(result);
  const current = seen > 0 ? PARTS[seen - 1] : null;
  const currentShare = current ? Math.round((lineDepreciation(current.category, current.cost, AGE, false) / current.cost) * 100) : 0;

  return (
    <div className="relative p-0">
      {/* Car */}
      <svg viewBox="0 20 640 210" className="mt-3 w-full" role="img" aria-label="A car being scanned part by part">
        <defs>
          <linearGradient id="beam" x1="0" x2="1">
            <stop offset="0" stopColor="#ffc81e" stopOpacity="0" />
            <stop offset="0.5" stopColor="#ffc81e" stopOpacity="0.35" />
            <stop offset="1" stopColor="#ffc81e" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="reveal" x1="0" x2="1">
            <stop offset="0" stopColor="white" stopOpacity="0" />
            <stop offset="0.5" stopColor="white" stopOpacity="1" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="scan">
            <motion.rect x={maskX} y={0} width={180} height={260} fill="url(#reveal)" />
          </mask>
        </defs>

        <g fill="rgba(255,255,255,0.035)" stroke="rgba(255,255,255,0.35)" strokeWidth={1.4} strokeLinejoin="round">
          <CarLines />
        </g>
        <g mask="url(#scan)" fill="rgba(255,200,30,0.07)" stroke="#ffc81e" strokeWidth={1.6} strokeLinejoin="round">
          <CarLines skeleton />
        </g>
        <line x1={20} x2={620} y1={214} y2={214} stroke="rgba(255,255,255,0.08)" />

        {!reduce && (
          <>
            <motion.rect x={glowX} y={30} width={80} height={190} fill="url(#beam)" />
            <motion.rect x={beam} y={30} width={1.5} height={190} fill="#ffc81e" />
          </>
        )}

        {PARTS.map((p, i) => (
          <g key={p.name}>
            {i < seen && (
              <>
                <motion.circle cx={p.x} cy={p.y} r={5} fill="#ffc81e" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...SPRING }} />
                {!reduce && (
                  <motion.circle cx={p.x} cy={p.y} r={5} fill="none" stroke="#ffc81e" initial={{ r: 5, opacity: 0.9 }} animate={{ r: 18, opacity: 0 }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />
                )}
              </>
            )}
          </g>
        ))}
      </svg>

      {/* The part under the beam, then the answer */}
      <AnimatePresence mode="wait">
        {done ? (
          <motion.div key="v" initial={reduce ? false : { opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.base, delay: 0.4, ease: EASE }} className="mt-5 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2">
            <VerdictPlate tone={verdict.tone} className="text-2xl" />
            <span className="text-lg font-medium text-white">saves about {rupees(Math.abs(result.estimated_saving))}</span>
          </motion.div>
        ) : (
          <motion.p key={seen} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast }} className="mt-5 flex min-h-12 items-center justify-between gap-4 text-lg">
            <span className="font-semibold">{current ? current.name : 'Reading the quote'}</span>
            {current && <span className="tabular text-white/75">{currentShare ? `you pay ${currentShare}% of it` : 'fully covered'}</span>}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------------------------------------------------------- hero */
export function Hero({ checkHref }: { checkHref: string }) {
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">

      <div className="mx-auto grid min-h-[100svh] max-w-6xl items-center gap-12 px-5 pb-16 pt-28 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pt-24">
        <div>
          <h1 className="font-display text-[clamp(3.6rem,10.5vw,8rem)] font-bold leading-[0.88] tracking-[-0.015em]">
            <SplitWords text="Claim it," delay={0} />
            <br />
            <SplitWords text="or pay it" delay={0.06} />
            <br />
            <SplitWords text="yourself?" delay={0.12} />
          </h1>

          <p className="mt-8 max-w-xl text-xl leading-relaxed text-white/75">
            Losing your No-Claim Bonus can cost more than the repair. Give us the workshop’s quote and we’ll tell you which way is cheaper.
          </p>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href={checkHref} className="vs-btn-signal w-full px-7 py-4 sm:w-auto">
                Check my claim
              </Link>
            <Link href="/xray" className="vs-btn-ghost-dark py-4">
              X-ray a repair quote <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <p className="mt-6 text-sm text-white/75">Free. We’re not an insurer or a broker.</p>
        </div>

        <div>
          <Scanner />
        </div>
      </div>
    </section>
  );
}
