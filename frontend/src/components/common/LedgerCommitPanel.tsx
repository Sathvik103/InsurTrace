'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { DUR, EASE, SPRING } from '@/lib/motion';
import { apiFetch, describeApiError } from '@/lib/api';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';

export type LedgerSyncStatus = 'COMMITTED' | 'PENDING' | 'FAILED' | 'RETRY' | 'NOT_COMMITTED';

export interface LedgerView {
  sync_status: LedgerSyncStatus;
  blockchain_tx_id: string | null;
  network_mode: 'HASH_CHAIN' | 'REAL_FABRIC' | 'MOCK' | 'UNAVAILABLE' | null;
  canonical_hash?: string;
  last_error?: string | null;
}

export interface SavedClaim {
  id: string;
  claim_number: string;
  vehicle_id: string;
  ledger: LedgerView;
}

interface LedgerCommitPanelProps {
  /** Builds the POST /api/v1/claims body from the analysis on screen. */
  buildPayload: () => Record<string, unknown>;
  disabled?: boolean;
  /** Save as soon as this appears, because the user has already asked to. */
  autoSave?: boolean;
  /** Called whenever the saved claim or its ledger status changes. */
  onSaved?: (claim: SavedClaim) => void;
}

/**
 * Saves the reviewed analysis as a claim record, then shows whether its
 * fingerprint was sealed. A ledger outage never hides that the record was saved.
 */
export function LedgerCommitPanel({ buildPayload, disabled, autoSave, onSaved }: LedgerCommitPanelProps) {
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [claim, setClaim] = useState<SavedClaim | null>(null);
  // Kept across retries: if an earlier try did get through, the API returns that record instead of a second one.
  const [requestId] = useState(() => crypto.randomUUID());

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await apiFetch<SavedClaim>('/api/v1/claims', { method: 'POST', body: { ...buildPayload(), request_id: requestId }, timeoutMs: 60000 });
      setClaim(saved);
      onSaved?.(saved);
    } catch (e) {
      setError(e);
      toast.error(describeApiError(e).title);
    } finally {
      setSaving(false);
    }
  };

  const started = useRef(false);
  useEffect(() => {
    if (!autoSave || started.current) return;
    started.current = true;
    save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave]);

  const retry = async () => {
    if (!claim) return;
    setRetrying(true);
    try {
      const res = await apiFetch<{ ledger: LedgerView }>(`/api/v1/claims/${claim.id}/ledger/retry`, { method: 'POST', timeoutMs: 60000 });
      const updated = { ...claim, ledger: res.ledger };
      setClaim(updated);
      onSaved?.(updated);
      if (res.ledger.sync_status === 'COMMITTED') toast.success('Sealed.');
      else toast.message('Still not reachable.', { description: 'Your record is safe. Try again later.' });
    } catch (e) {
      toast.error(describeApiError(e).title, { description: describeApiError(e).message });
    } finally {
      setRetrying(false);
    }
  };

  if (claim) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="rounded-xl border border-ink-100 bg-white p-5 sm:px-6" role="status">
        <LedgerStatusRow ledger={claim.ledger} onRetry={retry} retrying={retrying} />
        <Link href={`/verification?claimId=${claim.id}`} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-950 underline-offset-2 hover:underline">
          Open record {claim.claim_number} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </motion.div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-ink-100 bg-white p-5 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-semibold text-ink-900">Keep this result</h3>
          <p className="mt-0.5 text-sm text-ink-500">Goes in your vehicle’s history, sealed so any later edit shows. Never sent to an insurer.</p>
        </div>
        <button type="button" onClick={save} disabled={saving || disabled} className="vs-btn-primary shrink-0">
          {saving ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
          {saving ? 'Saving' : 'Save it'}
        </button>
      </div>
      {error != null && <ApiErrorNotice error={error} onRetry={save} retrying={saving} />}
    </div>
  );
}

const SEALED_IN: Record<string, string> = {
  HASH_CHAIN: 'Its fingerprint is in the integrity log, so any later edit will show.',
  REAL_FABRIC: 'Its fingerprint is on the Hyperledger Fabric ledger, so any later edit will show.',
  MOCK: 'This is sample data, so it is not sealed.',
};

/** Whether a saved record is sealed, in one line. The hashes live on the Verify page. */
export function LedgerStatusRow({ ledger, onRetry, retrying }: { ledger: LedgerView; onRetry?: () => void; retrying?: boolean }) {
  const sealed = ledger.sync_status === 'COMMITTED';
  const Icon = sealed ? ShieldCheck : Clock;
  return (
    <div className="flex items-start gap-3">
      <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={SPRING} className={sealed ? 'text-gain' : 'text-signal-700'}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </motion.span>
      <div className="flex-1">
        <p className="font-semibold text-ink-900">{sealed ? 'Saved and sealed' : 'Saved, not sealed yet'}</p>
        <p className="text-sm text-ink-500">
          {sealed ? SEALED_IN[ledger.network_mode || 'HASH_CHAIN'] : 'The record is safe. The integrity log didn’t answer, so its fingerprint isn’t in yet.'}
        </p>
      </div>
      {!sealed && onRetry && (
        <button type="button" onClick={onRetry} disabled={retrying} className="vs-btn-secondary shrink-0 py-2">
          <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" /> Seal it now
        </button>
      )}
    </div>
  );
}
