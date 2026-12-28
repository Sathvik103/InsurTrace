'use client';

import { useEffect, useId, useState } from 'react';
import { ChevronDown, ExternalLink, Package } from 'lucide-react';
import type { Vehicle } from '@/context/VehicleContext';
import { ApiError, apiFetch, describeApiError } from '@/lib/api';
import { type AffectedParcels as Answer, due, explain, headline, mix, parcelsPath, TookTooLong, untilReady } from '@/lib/parcels';

const PRIORITY = { EXPRESS: 'Express', STANDARD: 'Standard', ECONOMY: 'Economy' } as const;
const GIVE_UP_MS = 2 * 60_000;

/** For a goods vehicle off the road: opens to show which parcels of a sample truck would lose their ride. */
export function AffectedParcels({ vehicle, days }: { vehicle: Vehicle; days: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="col-span-full">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-9 items-center gap-2 rounded-md text-sm font-medium text-ink-600 transition-colors hover:text-ink-950">
        <Package className="h-4 w-4" aria-hidden="true" /> See affected parcels
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div id={id} role="region" aria-label="Affected parcels" aria-live="polite" hidden={!open} className="mt-2 border-t border-ink-100 pt-4">
        {open && <Panel key={parcelsPath(vehicle, days)} path={parcelsPath(vehicle, days)} />}
      </div>
    </div>
  );
}

function Panel({ path }: { path: string }) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    (async () => {
      await pause(400); // the days may still be being typed
      if (stop.signal.aborted) return;
      const ask = () => apiFetch<Answer | { status: 'waiting' }>(path, { signal: stop.signal });
      const a = await untilReady(ask, () => pause(3000), Date.now() + GIVE_UP_MS);
      if (!stop.signal.aborted) setAnswer(a);
    })().catch((e) => {
      if (stop.signal.aborted) return;
      if (e instanceof TookTooLong) setError('The sample network is taking too long to start.');
      else setError((e instanceof ApiError && e.status === 503 && e.detail) || describeApiError(e).message);
    });
    return () => stop.abort();
  }, [path, attempt]);

  if (error) {
    return (
      <p className="text-sm text-ink-600">
        {error}{' '}
        <button type="button" onClick={() => { setError(null); setAttempt((n) => n + 1); }} className="font-semibold text-ink-950 underline underline-offset-2">Try again</button>
      </p>
    );
  }
  if (!answer) return <p className="text-sm text-ink-500">Asking the sample network. It sleeps when nobody is using it, so this can take up to a minute.</p>;

  const { parcels, truck } = answer;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <h3 className="font-display text-lg font-bold tracking-tight text-ink-950">{headline(answer)}</h3>
        <p className="mt-1 text-sm leading-relaxed text-ink-600">{explain(answer)}</p>
        {answer.past_timetable && <p className="mt-1 text-sm text-ink-600">The sample timetable ends before then, so later trips aren’t counted.</p>}
        <p className="mt-3 text-xs leading-relaxed text-ink-500">
          <span className="font-semibold text-ink-800">Sample data.</span> {truck.plate} is a made-up truck standing in for yours. Your own parcels aren’t connected, and this doesn’t change the plan. Piggyback was told only the number of days, nothing about your vehicle.
        </p>
        <a href={answer.open_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-ink-950 underline underline-offset-2">
          Open Piggyback, the sample network <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
      {parcels.total > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-ink-800">
            {parcels.total > parcels.most_urgent.length ? 'Due first' : 'All of them'}
            <span className="font-normal text-ink-500"> · {mix(parcels)}</span>
          </h4>
          <ul className="mt-2 divide-y divide-ink-100 text-sm">
            {parcels.most_urgent.map((p) => (
              <li key={p.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0 text-ink-800">{PRIORITY[p.priority]} to {p.to} <span className="text-xs text-ink-500">{p.id}</span></span>
                <span className={`shrink-0 ${p.due_in_h < 24 ? 'font-semibold text-loss' : 'text-ink-600'}`}>{due(p.due_in_h)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
