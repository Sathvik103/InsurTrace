'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { EASE, SplitWords } from '@/components/home/fx';

/**
 * Dark hero shared by the public pages, matching the homepage. Pair it with
 * <PublicNavbar tone="dark" />. `accent` is the headline's second line.
 */
export function PageHero({
  title,
  accent,
  body,
  actions,
  aside,
  compact = false,
}: {
  title: string;
  accent?: string;
  body?: React.ReactNode;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const fade = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay, ease: EASE },
  });

  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">

      <div className={`mx-auto grid max-w-6xl items-center gap-12 px-5 ${compact ? 'pb-16 pt-32 lg:pb-20 lg:pt-40' : 'pb-20 pt-32 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-40'}`}>
        <div>
          <h1 className="font-display text-[clamp(2.6rem,6.5vw,5rem)] font-bold leading-[0.95] tracking-[-0.01em]">
            <SplitWords text={title} delay={0.1} stagger={0.04} />
            {accent && (
              <>
                <br />
                <SplitWords text={accent} delay={0.3} stagger={0.04} />
              </>
            )}
          </h1>
          {body && (
            <motion.div {...fade(0.5)} className="mt-7 max-w-xl text-lg leading-relaxed text-white/75">
              {body}
            </motion.div>
          )}
          {actions && (
            <motion.div {...fade(0.65)} className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              {actions}
            </motion.div>
          )}
        </div>
        {aside && !compact && (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 1, delay: 0.35, ease: EASE }}
          >
            {aside}
          </motion.div>
        )}
      </div>
    </section>
  );
}
