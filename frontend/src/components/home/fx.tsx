'use client';

/** Small motion primitives shared by the public pages. All respect reduced motion. */

import React, { useEffect, useRef } from 'react';
import { animate, motion, useInView, useMotionValue, useTransform } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { rupees } from '@/lib/claimCheck';

export const EASE = [0.16, 1, 0.3, 1] as const;

/** Section wrapper. Content is always visible: motion is kept for the scanner, the charts and user actions. */
export function Reveal({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

/** Headline that rises word by word. Pure CSS, so it is readable before any script loads. */
export function SplitWords({ text, delay = 0, stagger = 0.05, inView = false }: { text: string; delay?: number; stagger?: number; inView?: boolean }) {
  if (inView) return <>{text}</>; // below the fold: no entrance
  return (
    <>
      {text.split(' ').map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 && ' '}
          <span className="vs-rise" style={{ animationDelay: `${delay + i * stagger}s` }}>{w}</span>
        </React.Fragment>
      ))}
    </>
  );
}

/** Counts up to a rupee value when it scrolls into view (or immediately when `start`). */
export function CountUp({ value, start, duration = 1.2, format = rupees, className = '' }: { value: number; start?: boolean; duration?: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  const go = start ?? seen;
  useEffect(() => {
    if (!go) return;
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration, ease: EASE });
    return () => c.stop();
  }, [go, value, duration, reduce, mv]);
  return <motion.span ref={ref} className={`tabular ${className}`}>{text}</motion.span>;
}
