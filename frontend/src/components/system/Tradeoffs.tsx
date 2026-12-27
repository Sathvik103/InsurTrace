import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { TRADEOFFS } from '@/content/system';
import { Heading } from './Heading';

/** Each decision with what it bought and what it cost, side by side. */
export function Tradeoffs() {
  return (
    <section id="tradeoffs" className="scroll-mt-24 bg-paper px-5 py-20 text-ink-950 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="Every choice cost something.">What we chose, what it bought, and what we gave up for it.</Heading>
        <ul className="mt-12">
          {TRADEOFFS.map((t) => (
            <li key={t.title} className="grid gap-x-10 gap-y-4 border-t border-ink-200 py-7 lg:grid-cols-[1fr_1fr_1fr]">
              <h3 className="font-display text-xl font-bold leading-snug">{t.title}</h3>
              <p className="flex gap-3 leading-relaxed text-ink-700">
                <Plus className="mt-1 h-4 w-4 shrink-0 text-gain" strokeWidth={3} aria-label="Gain:" />
                <span>{t.gain}</span>
              </p>
              <p className="flex gap-3 leading-relaxed text-ink-700">
                <Minus className="mt-1 h-4 w-4 shrink-0 text-loss" strokeWidth={3} aria-label="Cost:" />
                <span>{t.cost}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
