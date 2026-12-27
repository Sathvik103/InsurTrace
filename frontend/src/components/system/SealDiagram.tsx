'use client';

import React, { useEffect, useState } from 'react';
import { Link2, ShieldCheck, TriangleAlert, Unlink2 } from 'lucide-react';
import { rupees } from '@/lib/claimCheck';
import { Tamper, tamper } from '@/lib/sealDemo';
import { Heading } from './Heading';

type State = Awaited<ReturnType<typeof tamper>>;

const ACTIONS: { id: Tamper; label: string; result: string }[] = [
  { id: 'none', label: 'As saved', result: 'Every record matches its seal, and every entry points to the one before it.' },
  { id: 'record', label: 'Edit record 2', result: 'Record 2 no longer matches its seal, so the change shows.' },
  { id: 'seal', label: 'Edit it and its seal', result: 'Record 2 matches again, but entry 3 still points to the old entry 2. The chain is broken, so the change still shows.' },
];

function Hash({ label, value, tone = '' }: { label: string; value?: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-sm text-ink-600">{label}</dt>
      <dd className={`rounded-sm px-1.5 font-mono text-sm transition-colors duration-300 ${tone || 'text-ink-950'}`}>{value?.slice(0, 8) ?? '········'}</dd>
    </div>
  );
}

/** Tamper with a record and see the seal catch it. The hashes are computed here, by the real rule. */
export function SealDiagram() {
  const [action, setAction] = useState<Tamper>('none');
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    let alive = true;
    tamper(action).then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, [action]);

  const caught = state ? state.changed.some(Boolean) || state.broken.some(Boolean) : false;
  const Verdict = caught ? TriangleAlert : ShieldCheck;
  const bad = 'bg-loss text-white';
  const link = 'bg-signal text-ink-950';

  return (
    <section id="sealing" className="scroll-mt-24 bg-paper px-5 py-20 text-ink-950 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="Try to change a sealed record.">Saving a check also stores its fingerprint in a log, where each entry carries the hash of the one before. These three records are made up; the hashes are real.</Heading>

        <div className="mt-10 flex flex-wrap gap-2" role="group" aria-label="What happens to the record">
          {ACTIONS.map((a) => (
            <button key={a.id} type="button" aria-pressed={action === a.id} onClick={() => setAction(a.id)} className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${action === a.id ? 'bg-ink-950 text-white' : 'bg-white text-ink-800 hover:bg-ink-100'}`}>
              {a.label}
            </button>
          ))}
        </div>

        <ol className="mt-6 flex flex-col lg:flex-row lg:items-stretch">
          {[0, 1, 2].map((i) => {
            const e = state?.log[i];
            const r = state?.records[i];
            const broken = state?.broken[i];
            const LinkIcon = broken ? Unlink2 : Link2;
            return (
              <React.Fragment key={i}>
                {i > 0 && (
                  <li className="flex h-12 items-center justify-center lg:h-auto lg:w-16" aria-label={broken ? 'Link broken' : 'Linked'}>
                    <LinkIcon className={`h-7 w-7 rotate-90 transition-colors duration-300 lg:rotate-0 ${broken ? 'text-loss' : 'text-ink-400'}`} aria-hidden="true" />
                  </li>
                )}
                <li className="flex-1 rounded-xl border border-ink-200 bg-white">
                  <div className={`flex items-baseline justify-between gap-3 rounded-t-[7px] px-5 py-4 transition-colors duration-300 ${state?.changed[i] ? 'bg-loss-soft' : ''}`}>
                    <p className="font-semibold">Record {i + 1}<span className="font-normal text-ink-600">, {r?.claim.toLowerCase() ?? ''}</span></p>
                    <p className="tabular font-display text-2xl font-bold">{r ? rupees(r.amount) : ''}</p>
                  </div>
                  <dl className="space-y-2 border-t border-ink-100 px-5 py-4">
                    <Hash label="Fingerprint now" value={state?.now[i]} tone={state?.changed[i] ? bad : ''} />
                    <Hash label="Fingerprint sealed" value={e?.dataHash} tone={state?.changed[i] ? bad : ''} />
                  </dl>
                  <dl className="space-y-2 border-t border-ink-100 px-5 py-4">
                    <Hash label="Previous entry" value={e?.prevHash} tone={broken ? bad : i > 0 ? link : ''} />
                    <Hash label="This entry" value={e?.hash} tone={state?.broken[i + 1] ? bad : i < 2 ? link : ''} />
                  </dl>
                </li>
              </React.Fragment>
            );
          })}
        </ol>

        <p className="mt-6 flex max-w-3xl gap-3 text-lg leading-relaxed" aria-live="polite">
          <Verdict className={`mt-1 h-5 w-5 shrink-0 ${caught ? 'text-loss' : 'text-gain'}`} aria-hidden="true" />
          {ACTIONS.find((a) => a.id === action)!.result}
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-600">The limit: we keep this log ourselves, so someone with full control of the database could rebuild every entry. Copies kept elsewhere are what would expose that.</p>
      </div>
    </section>
  );
}
