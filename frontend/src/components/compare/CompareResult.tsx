'use client';

import React from 'react';
import { AlertTriangle, Check, ChevronDown, CircleHelp, FileSearch, type LucideIcon } from 'lucide-react';
import { CheckStatus, CompareCheck, CompareResponse, CompareSide, DOC_NAME, GROUPS, headline, readingNotes } from '@/lib/compareDocs';

const ICON: Record<CheckStatus, { icon: LucideIcon; className: string }> = {
  differs: { icon: AlertTriangle, className: 'text-loss' },
  unsure: { icon: CircleHelp, className: 'text-amber-700' },
  missing: { icon: FileSearch, className: 'text-ink-500' },
  agrees: { icon: Check, className: 'text-forest-700' },
};

/** One document's answer: the value we read, then the line it came from, word for word. */
function Side({ side }: { side: CompareSide }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-600">{DOC_NAME[side.document]}</dt>
      <dd>
        {side.value && <p className="tabular mt-0.5 break-words text-lg font-semibold text-ink-950">{side.value}</p>}
        {side.lines.length === 0 && <p className="mt-0.5 text-sm text-ink-500">Not found</p>}
        {side.lines.map((l, i) => (
          <blockquote key={i} className="mt-1.5 break-words font-mono text-[13px] leading-relaxed text-ink-800">
            “{l.text}” <span className="whitespace-nowrap font-sans text-xs text-ink-500">page {l.page}</span>
          </blockquote>
        ))}
      </dd>
    </div>
  );
}

function CheckRow({ check }: { check: CompareCheck }) {
  return (
    <li className="space-y-4 p-5 sm:p-6">
      <div>
        <h3 className="text-base font-semibold text-ink-950">{check.title}</h3>
        <p className="mt-1 max-w-prose text-sm text-ink-700">{check.summary}</p>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2 sm:gap-8">
        {check.sides.map((s) => <Side key={s.document} side={s} />)}
      </dl>
    </li>
  );
}

export function CompareResult({ result }: { result: CompareResponse }) {
  const notes = readingNotes(result.documents);
  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl" role="status">{headline(result.checks)}</h2>
      {notes.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          {notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
      {GROUPS.map(({ status, title }) => {
        const checks = result.checks.filter((c) => c.status === status);
        if (!checks.length) return null;
        const { icon: Icon, className } = ICON[status];
        return (
          // What needs attention starts open; the rest is one tap away.
          <details key={status} open={status === 'differs' || status === 'unsure'} className="group overflow-hidden rounded-2xl border border-ink-100 bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 sm:px-6 [&::-webkit-details-marker]:hidden">
              <Icon className={`h-5 w-5 shrink-0 ${className}`} aria-hidden="true" />
              <span className="font-display text-xl font-bold text-ink-950">{title}</span>
              <span className="tabular text-sm text-ink-600">{checks.length}</span>
              <ChevronDown className="ml-auto h-5 w-5 text-ink-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <ul className="divide-y divide-ink-100 border-t border-ink-100">
              {checks.map((c) => <CheckRow key={c.id} check={c} />)}
            </ul>
          </details>
        );
      })}
      <p className="text-sm text-ink-600">This shows where the papers differ, not who is right. Your insurer and surveyor decide the settlement, so ask them about anything listed here.</p>
    </div>
  );
}
