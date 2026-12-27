'use client';

import React, { useRef, useState } from 'react';
import { FileCheck2, FileUp, Lock, RefreshCw, RotateCcw, X } from 'lucide-react';
import { AppShell } from '@/components/layout/Shell';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { CompareResult } from '@/components/compare/CompareResult';
import { apiFetch, ApiError } from '@/lib/api';
import { CompareResponse, DOC_NAME, DocKind } from '@/lib/compareDocs';

const SLOTS: { kind: DocKind; hint: string; sample: string }[] = [
  { kind: 'policy', hint: 'The schedule with your IDV and deductible', sample: 'sample-policy-schedule.pdf' },
  { kind: 'quote', hint: 'The repair estimate or bill', sample: 'sample-workshop-estimate.pdf' },
  { kind: 'settlement', hint: 'What the insurer says it will pay, and why', sample: 'sample-settlement-letter.pdf' },
];
const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_BYTES = 10 * 1024 * 1024;

type Files = Partial<Record<DocKind, File>>;

function Slot({ kind, hint, file, disabled, onPick, onClear }: { kind: DocKind; hint: string; file?: File; disabled: boolean; onPick: (f: File) => void; onClear: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <li
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped && !disabled) onPick(dropped);
      }}
      className={`flex items-center gap-4 p-5 transition-colors sm:px-6 ${over ? 'bg-signal/15' : ''}`}
    >
      {file ? <FileCheck2 className="h-6 w-6 shrink-0 text-forest-700" aria-hidden="true" /> : <FileUp className="h-6 w-6 shrink-0 text-ink-500" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink-950">{DOC_NAME[kind]}</p>
        <p className={`text-sm text-ink-600 ${file ? 'truncate' : ''}`}>{file ? file.name : hint}</p>
      </div>
      {file ? (
        <button type="button" disabled={disabled} onClick={onClear} aria-label={`Remove the ${DOC_NAME[kind].toLowerCase()}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-600 hover:bg-ink-50 hover:text-ink-950">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : (
        <button type="button" disabled={disabled} onClick={() => input.current?.click()} aria-label={`Choose the ${DOC_NAME[kind].toLowerCase()}`} className="vs-btn-secondary shrink-0 py-2.5">Choose</button>
      )}
      <input
        ref={input}
        type="file"
        accept={ACCEPTED.join(',')}
        className="hidden"
        aria-label={`${DOC_NAME[kind]} file`}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = ''; // so the same file can be chosen again after removing it
          if (picked) onPick(picked);
        }}
      />
    </li>
  );
}

export default function ComparePage() {
  const [files, setFiles] = useState<Files>({});
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<CompareResponse | null>(null);
  const count = Object.values(files).filter(Boolean).length;

  const pick = (kind: DocKind, file: File) => {
    if (!ACCEPTED.includes(file.type)) return setError(new ApiError('validation', 'Unsupported file', { detail: 'Please choose a PDF, or a JPEG or PNG photo.' }));
    if (file.size > MAX_BYTES) return setError(new ApiError('validation', 'File too large', { detail: 'Each file can be up to 10 MB.' }));
    setError(null);
    setSample(false);
    setFiles((f) => ({ ...f, [kind]: file }));
  };

  const run = async (given: Files) => {
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      for (const { kind } of SLOTS) if (given[kind]) body.append(kind, given[kind]);
      // Three scans on a small server can take a while.
      setResult(await apiFetch<CompareResponse>('/api/v1/documents/compare', { method: 'POST', body, timeoutMs: 240000 }));
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const trySamples = async () => {
    setBusy(true);
    setError(null);
    try {
      const loaded = await Promise.all(
        SLOTS.map(async ({ kind, sample: name }) => {
          const res = await fetch(`/samples/${name}`);
          if (!res.ok) throw new ApiError('network', 'Sample not available');
          return [kind, new File([await res.blob()], name, { type: 'application/pdf' })] as const;
        })
      );
      const given: Files = Object.fromEntries(loaded);
      setFiles(given);
      setSample(true);
      await run(given);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  const reset = () => {
    setResult(null);
    setFiles({});
    setSample(false);
    setError(null);
  };

  if (result) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-600">{sample ? 'Fictional sample documents, with mistakes put in on purpose.' : `${count} documents compared.`}</p>
            <button type="button" onClick={reset} className="vs-btn-secondary py-2.5"><RotateCcw className="h-4 w-4" aria-hidden="true" /> Compare others</button>
          </div>
          <CompareResult result={result} />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="space-y-3">
          <h1 className="font-display text-4xl font-bold tracking-[-0.01em] text-ink-950 sm:text-5xl">Do your papers agree?</h1>
          <p className="max-w-prose text-ink-700">Add your policy, the workshop’s quote and the insurer’s letter. We’ll point out where they differ and show you the line in each.</p>
        </header>

        <div className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
          <ul className="divide-y divide-ink-100">
            {SLOTS.map(({ kind, hint }) => (
              <Slot
                key={kind}
                kind={kind}
                hint={hint}
                file={files[kind]}
                disabled={busy}
                onPick={(f) => pick(kind, f)}
                onClear={() => setFiles((all) => ({ ...all, [kind]: undefined }))}
              />
            ))}
          </ul>
        </div>

        {error != null && <ApiErrorNotice error={error} onRetry={count >= 2 ? () => run(files) : undefined} retrying={busy} />}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-600" role="status">
            {busy ? 'Reading your documents. Photos can take up to a minute each.' : count < 2 ? 'Add at least two. PDFs or photos, up to 10 MB each.' : 'Ready to compare.'}
          </p>
          <button type="button" disabled={count < 2 || busy} onClick={() => run(files)} className="vs-btn-primary shrink-0">
            {busy && <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {busy ? 'Comparing' : 'Compare them'}
          </button>
        </div>

        <div className="flex flex-col gap-3 border-t border-ink-200 pt-5 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-ink-600"><Lock className="h-4 w-4 shrink-0" aria-hidden="true" /> Read on our server and not stored.</p>
          <button type="button" disabled={busy} onClick={trySamples} className="text-left font-semibold text-forest-700 underline-offset-2 hover:underline">Try it with sample documents</button>
        </div>
      </div>
    </AppShell>
  );
}
