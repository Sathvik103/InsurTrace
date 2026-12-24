'use client';

import React, { useEffect, useRef } from 'react';
import { DUR, EASE } from '@/lib/motion';
import { animate, useInView } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

const defaultFormat = (n: number) => inr.format(Math.round(n));

/** Counts smoothly from the previous value to `value`. Formats as Indian rupees by default. */
export function AnimatedNumber({
  value,
  prefix = '₹',
  suffix = '',
  duration = DUR.slow,
  className = '',
  format = defaultFormat,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    // With reduced motion there is no count-up to wait for: show the value at once.
    if (!node || (!inView && !reduce)) return;
    const sign = value < 0 ? '−' : '';
    if (reduce) {
      node.textContent = `${sign}${prefix}${format(Math.abs(value))}${suffix}`;
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration,
      ease: EASE,
      onUpdate: (v) => {
        from.current = v; // an interrupted count resumes from what is on screen
        node.textContent = `${v < 0 ? '−' : ''}${prefix}${format(Math.abs(v))}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [value, inView, reduce, prefix, suffix, duration, format]);

  return (
    <span ref={ref} className={`tabular ${className}`} aria-label={`${prefix}${format(Math.abs(value))}${suffix}`}>
      {prefix}0{suffix}
    </span>
  );
}

export function formatRupees(n: number) {
  return `${n < 0 ? '−' : ''}₹${inr.format(Math.round(Math.abs(n)))}`;
}
