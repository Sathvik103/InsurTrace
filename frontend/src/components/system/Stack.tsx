import React from 'react';
import { STACK } from '@/content/system';
import { Heading } from './Heading';

/** Every tool, with the reason it is there. */
export function Stack() {
  return (
    <section id="stack" className="scroll-mt-24 bg-white px-5 py-20 text-ink-950 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="What it’s made of, and why." />
        <div className="mt-12">
          {STACK.map((g) => (
            <div key={g.group} className="grid gap-x-12 gap-y-5 border-t border-ink-200 py-8 lg:grid-cols-[220px_1fr]">
              <h3 className="font-display text-2xl font-bold">{g.group}</h3>
              <dl className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
                {g.items.map((it) => (
                  <div key={it.name}>
                    <dt className="font-semibold">{it.name}{it.version && <span className="tabular ml-2 text-sm font-normal text-ink-500">{it.version}</span>}</dt>
                    <dd className="mt-0.5 text-sm leading-relaxed text-ink-600">{it.why}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
