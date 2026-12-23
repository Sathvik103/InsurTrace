'use client';

import React from 'react';
import { SplitWords } from '@/components/home/fx';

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
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">

      <div className={`mx-auto grid max-w-6xl items-center gap-12 px-5 ${compact ? 'pb-16 pt-32 lg:pb-20 lg:pt-40' : 'pb-20 pt-32 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-40'}`}>
        <div>
          <h1 className="font-display text-[clamp(2.6rem,6.5vw,5rem)] font-bold leading-[0.95] tracking-[-0.01em]">
            <SplitWords text={title} delay={0} stagger={0.04} />
            {accent && (
              <>
                <br />
                <SplitWords text={accent} delay={0.1} stagger={0.04} />
              </>
            )}
          </h1>
          {body && (
            <div className="mt-7 max-w-xl text-lg leading-relaxed text-white/75">
              {body}
            </div>
          )}
          {actions && (
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              {actions}
            </div>
          )}
        </div>
        {aside && !compact && (
          <div>
            {aside}
          </div>
        )}
      </div>
    </section>
  );
}
