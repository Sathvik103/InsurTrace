'use client';

import React, { useState } from 'react';
import { TABLES } from '@/content/system';
import { Heading } from './Heading';

const W = 1120;
const H = 430;
const BOX = { w: 176, h: 50 };
/** Table centres. Laid out so no line crosses another or runs behind a table. */
const AT: Record<string, [number, number]> = {
  audit_logs: [90, 40], profiles: [340, 40], organizations: [790, 40],
  consents: [565, 130], ownership_history: [340, 235], policies: [790, 215],
  vehicles: [565, 285], claims: [790, 385], documents: [565, 400],
  ledger_references: [1030, 315], integrity_log: [1030, 400],
};
const LINKS = [...new Set(TABLES.flatMap((t) => t.links.map((l) => [t.name, l].sort().join(' '))))].map((k) => k.split(' '));

/** The database as a diagram. Pick a table to see what it holds and connects to. */
export function DataModel() {
  const [sel, setSel] = useState('claims');
  const table = TABLES.find((t) => t.name === sel)!;
  const near = new Set(LINKS.filter((l) => l.includes(sel)).flat());
  const tone = (name: string) => (name === sel ? 'border-ink-950 bg-ink-950 text-white' : near.has(name) ? 'border-ink-950 bg-signal text-ink-950' : 'border-ink-200 bg-white text-ink-950 hover:border-ink-950');

  return (
    <section id="data" className="scroll-mt-24 bg-paper px-5 py-20 text-ink-950 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="Where the data lives.">Eleven tables do the work. Pick one to light up what it connects to.</Heading>

        <div className="relative mt-12 hidden lg:block" style={{ aspectRatio: `${W} / ${H}` }}>
          <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
            {LINKS.map(([a, b]) => {
              const on = a === sel || b === sel;
              return <line key={`${a}-${b}`} x1={AT[a][0]} y1={AT[a][1]} x2={AT[b][0]} y2={AT[b][1]} stroke={on ? '#12296f' : '#93a0bb'} strokeWidth={on ? 3 : 1.5} style={{ transition: 'stroke 300ms' }} />;
            })}
          </svg>
          {TABLES.map((t) => (
            <button
              key={t.name}
              type="button"
              aria-pressed={t.name === sel}
              onClick={() => setSel(t.name)}
              className={`absolute rounded-lg border-2 font-mono text-sm font-semibold transition-colors duration-300 ${tone(t.name)}`}
              style={{ left: `${((AT[t.name][0] - BOX.w / 2) / W) * 100}%`, top: `${((AT[t.name][1] - BOX.h / 2) / H) * 100}%`, width: `${(BOX.w / W) * 100}%`, height: `${(BOX.h / H) * 100}%` }}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="mt-10 grid grid-cols-2 gap-2 lg:hidden">
          {TABLES.map((t) => (
            <button key={t.name} type="button" aria-pressed={t.name === sel} onClick={() => setSel(t.name)} className={`min-h-12 rounded-lg border-2 px-2 font-mono text-[13px] font-semibold transition-colors duration-300 ${tone(t.name)}`}>
              {t.name}
            </button>
          ))}
        </div>

        <p className="mt-8 text-lg leading-relaxed" aria-live="polite">
          <span className="font-mono text-base font-semibold">{table.name}</span>: {table.holds.charAt(0).toLowerCase() + table.holds.slice(1)}.
        </p>
        <p className="mt-2 text-sm text-ink-600">Six more tables (accidents, repairs, repair items, service events, policy add-ons and model outputs) exist but today’s screens barely use them.</p>
      </div>
    </section>
  );
}
