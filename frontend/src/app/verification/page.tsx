'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { DUR, EASE, SPRING } from '@/lib/motion';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { toast } from 'sonner';
import { Clock, FlaskConical, RefreshCw, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { AppShell } from '@/components/layout/Shell';
import { apiFetch, describeApiError } from '@/lib/api';
import { useSystemStatus } from '@/lib/useSystemStatus';
import { useAuth } from '@/context/AuthContext';
import { useVehicle } from '@/context/VehicleContext';
import { useAssistant } from '@/context/AssistantContext';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Disclosure, DisclosureGroup } from '@/components/common/Disclosure';
import { rupees } from '@/lib/claimCheck';


interface VerifyResponse {
  status: string;
  network_mode?: string;
  message?: string;
  transaction_id?: string | null;
  hash?: string;
  database_hash?: string;
  ledger_hash?: string | null;
  original_cost?: number;
  error?: string;
}

interface ClaimOption {
  id: string;
  claim_number?: string;
  vehicle_id?: string;
  estimated_repair_cost: number;
  created_at?: string;
  ledger?: { sync_status: string };
}

export default function VerificationPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="vs-shimmer mx-auto h-96 max-w-3xl rounded-2xl" />}>
        <VerifyContent />
      </Suspense>
    </AppShell>
  );
}

function VerifyContent() {
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const { role } = useAuth();
  const { vehicles } = useVehicle();
  const { open } = useAssistant();
  const { status: system } = useSystemStatus();

  const [claims, setClaims] = useState<ClaimOption[]>([]);
  const [claimId, setClaimId] = useState(params.get('claimId') || '');
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [originalCost, setOriginalCost] = useState<number | null>(null);

  const verify = async (id: string) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [data] = await Promise.all([
        apiFetch<VerifyResponse>(`/api/v1/admin/verify-claim/${encodeURIComponent(id)}`, { timeoutMs: 60000 }),
        new Promise((r) => setTimeout(r, reduce ? 0 : 700)),
      ]);
      setResult(data);
      if (data.original_cost && data.status === 'VERIFIED') setOriginalCost(data.original_cost);
    } catch (e) {
      setResult(null);
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiFetch<ClaimOption[]>('/api/v1/claims')
      .then((rows) => {
        setClaims(rows);
        const initial = params.get('claimId') || rows.find((r) => r.ledger?.sync_status === 'COMMITTED')?.id || rows[0]?.id;
        if (initial) {
          setClaimId(initial);
          verify(initial);
        }
      })
      .catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tamperDemoAllowed = role?.toLowerCase() === 'admin' && system?.environment !== 'production';

  const simulate = async (kind: 'tamper' | 'restore') => {
    setActing(true);
    try {
      const path =
        kind === 'tamper'
          ? `/api/v1/admin/tamper-claim/${encodeURIComponent(claimId)}`
          : `/api/v1/admin/restore-claim/${encodeURIComponent(claimId)}?original_cost=${originalCost ?? 0}`;
      await apiFetch(path, { method: 'POST' });
      await verify(claimId);
    } catch (e) {
      toast.error('Simulation unavailable', { description: describeApiError(e).message });
    } finally {
      setActing(false);
    }
  };

  const label = (c: ClaimOption) => {
    const v = vehicles.find((x) => x.id === c.vehicle_id);
    return `${v ? `${v.make} ${v.model}` : 'Vehicle'} · ${c.claim_number || c.id.slice(0, 8)} · ${rupees(c.estimated_repair_cost)}`;
  };

  const seal = async () => {
    setActing(true);
    try {
      const r = await apiFetch<{ ledger?: { sync_status?: string } }>(`/api/v1/claims/${encodeURIComponent(claimId)}/ledger/retry`, { method: 'POST', timeoutMs: 60000 });
      if (r.ledger?.sync_status === 'COMMITTED') toast.success('Sealed.');
      else toast.message('Still not reachable.', { description: 'Your record is safe. Try again later.' });
      await verify(claimId);
    } catch (e) {
      toast.error(describeApiError(e).title, { description: describeApiError(e).message });
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <h1 className="font-display text-4xl font-bold leading-[0.95] tracking-[-0.01em] text-ink-950 sm:text-5xl">Has this record been changed?</h1>
        <p className="mt-3 max-w-xl text-lg text-ink-500">Every check you save is sealed with a fingerprint. If anyone edits it later, it shows here.</p>
      </header>

      <div className="flex flex-col gap-2 sm:flex-row">
        {claims.length > 0 ? (
          <select
            aria-label="Record to check"
            value={claimId}
            onChange={(e) => {
              setClaimId(e.target.value);
              verify(e.target.value);
            }}
            className="vs-input flex-1"
          >
            {claims.map((c) => <option key={c.id} value={c.id}>{label(c)}</option>)}
          </select>
        ) : (
          <input aria-label="Record ID" value={claimId} onChange={(e) => setClaimId(e.target.value.trim())} placeholder="Record ID" className="vs-input flex-1" />
        )}
        <button type="button" onClick={() => verify(claimId)} disabled={!claimId || loading} className="vs-btn-primary">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Check again
        </button>
      </div>

      {error != null && <ApiErrorNotice error={error} onRetry={() => verify(claimId)} />}

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div key="checking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="vs-surface flex flex-col items-center gap-4 p-12 text-center" role="status">
            <motion.div animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }} className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-ink-100 border-t-ink-900" />
            <p className="font-medium text-ink-800">Checking the seal</p>
          </motion.div>
        ) : result ? (
          <motion.div key={`${claimId}-${result.status}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="space-y-5">
            <Verdict result={result} onSeal={seal} sealing={acting} />
            {(result.database_hash || result.hash) && (
              <DisclosureGroup>
                <Disclosure title="See the fingerprints">
                  <HashCompare current={result.database_hash || result.hash!} anchored={result.ledger_hash ?? null} receipt={result.transaction_id} />
                </Disclosure>
              </DisclosureGroup>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <p className="text-ink-500">
        A seal shows a record hasn’t been edited. It can’t show that the damage happened the way it says.{' '}
        <button type="button" onClick={() => open('How does sealing a record work?')} className="font-semibold text-ink-950 underline underline-offset-4">How it works</button>
      </p>

      {tamperDemoAllowed && claimId && (
        <section className="rounded-2xl border border-dashed border-ink-200 p-6">
          <p className="flex items-center gap-2 font-semibold text-ink-900"><FlaskConical className="h-5 w-5 text-ink-500" /> Tamper demonstration (development only)</p>
          <p className="mt-1 text-sm text-ink-600">Changes the repair cost directly in the database, without touching the integrity log, to show that the check catches it. Hidden in production.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => simulate('tamper')} disabled={acting} className="vs-btn-secondary py-2.5 text-loss">Alter the record</button>
            <button type="button" onClick={() => simulate('restore')} disabled={acting || originalCost === null} className="vs-btn-secondary py-2.5">Restore original</button>
          </div>
        </section>
      )}
    </div>
  );
}

const UNSEALED = ['PENDING', 'FAILED', 'NO_LEDGER_RECORD', 'RETRY'];

function describe(r: VerifyResponse) {
  if (r.status === 'VERIFIED') return { Icon: ShieldCheck, tone: 'bg-gain-soft', color: 'text-gain', title: 'Nobody has changed it', body: 'The record is exactly as it was when you saved it.' };
  if (r.status === 'MOCK_VERIFIED') return { Icon: ShieldCheck, tone: 'bg-white', color: 'text-ink-600', title: 'Unchanged (sample data)', body: 'This is a sample record, so its fingerprint isn’t in the real log.' };
  if (r.status === 'INTEGRITY_VERIFICATION_FAILED') return { Icon: ShieldAlert, tone: 'bg-loss-soft', color: 'text-loss', title: 'This record was changed', body: 'It no longer matches the fingerprint taken when it was saved. Don’t rely on its figures.' };
  if (r.status === 'LOG_ALTERED') return { Icon: ShieldAlert, tone: 'bg-loss-soft', color: 'text-loss', title: 'The integrity log itself was altered', body: 'An entry in the log doesn’t match the ones around it, so no seal can be trusted until that is looked into.' };
  if (UNSEALED.includes(r.status)) return { Icon: Clock, tone: 'bg-signal/15', color: 'text-signal-700', title: 'Saved, but not sealed yet', body: 'The integrity log didn’t answer when you saved this. Seal it now and changes from here on will show.' };
  return { Icon: ShieldQuestion, tone: 'bg-white', color: 'text-ink-600', title: 'Can’t check right now', body: 'The integrity log isn’t answering. That doesn’t mean anything was changed.' };
}

function Verdict({ result, onSeal, sealing }: { result: VerifyResponse; onSeal: () => void; sealing: boolean }) {
  const reduce = useReducedMotion();
  const c = describe(result);
  return (
    <div className={`flex items-start gap-5 rounded-2xl p-6 sm:p-8 ${c.tone}`} role="status">
      <motion.span initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING} className={`shrink-0 ${c.color}`}>
        <c.Icon className="h-12 w-12" strokeWidth={1.75} aria-hidden="true" />
      </motion.span>
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight text-ink-900">{c.title}</h2>
        <p className="mt-1.5 text-lg text-ink-700">{c.body}</p>
        {UNSEALED.includes(result.status) && (
          <button type="button" onClick={onSeal} disabled={sealing} className="vs-btn-primary mt-5">
            <RefreshCw className={`h-4 w-4 ${sealing ? 'animate-spin' : ''}`} aria-hidden="true" /> Seal it now
          </button>
        )}
      </div>
    </div>
  );
}

/** Both fingerprints, with any characters that differ marked. */
function HashCompare({ current, anchored, receipt }: { current: string; anchored: string | null; receipt?: string | null }) {
  return (
    <dl className="space-y-4">
      {[
        { label: 'The record now', value: current },
        { label: 'When it was saved', value: anchored },
      ].map((row) => (
        <div key={row.label}>
          <dt className="text-sm text-ink-500">{row.label}</dt>
          <dd className="mt-1 break-all font-mono text-sm leading-relaxed text-ink-800">
            {row.value
              ? row.value.split('').map((ch, i) => (anchored && current[i] !== anchored[i] ? <mark key={i} className="bg-loss/15 text-loss">{ch}</mark> : ch))
              : 'Not in the log'}
          </dd>
        </div>
      ))}
      {receipt && (
        <div>
          <dt className="text-sm text-ink-500">Receipt. Keep a copy and you can prove which log entry is yours.</dt>
          <dd className="mt-1 break-all font-mono text-sm leading-relaxed text-ink-800">{receipt}</dd>
        </div>
      )}
    </dl>
  );
}
