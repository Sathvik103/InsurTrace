import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { coverCycle } from '@/content/coverCycle';
import { KINDS, type VehicleKind } from '@/lib/renewal';

/** What to settle at each point in the vehicle's life, along a road. */
export function CoverCycle({ kind }: { kind: VehicleKind }) {
  const stages = coverCycle(kind);
  return (
    <section aria-labelledby="cycle-title" className="pt-10">
      <h2 id="cycle-title" className="font-display text-4xl font-bold text-ink-950 sm:text-5xl">From buying to selling</h2>
      <p className="mt-2 max-w-2xl text-ink-600">What to check at each point, for a {KINDS[kind].label.toLowerCase()}.</p>
      <ol className="relative mt-8 space-y-10 pl-10 sm:pl-14">
        <span aria-hidden="true" className="absolute bottom-0 left-0 top-0 w-5 rounded-md bg-ink-900 sm:w-6">
          <span className="vs-lane absolute inset-y-2 left-1/2 w-0.5 -translate-x-1/2" />
        </span>
        {stages.map((s) => (
          <li key={s.id}>
            <h3 className="font-display text-2xl font-bold text-ink-950">{s.title}</h3>
            {s.points.map((p) => <p key={p} className="mt-1.5 max-w-2xl leading-relaxed text-ink-700">{p}</p>)}
            <Link href={s.link.href} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-forest-700 underline-offset-4 hover:underline">
              {s.link.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
