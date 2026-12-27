'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DUR, EASE, STAGGER } from '@/lib/motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ArrowRight, Clock, Plus, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/Shell';
import { useVehicle, Vehicle } from '@/context/VehicleContext';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import { rupees } from '@/lib/claimCheck';
import { isElectric } from '@/lib/bodyType';
import { isCommercial } from '@/lib/vehicleKind';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { CarSilhouette } from '@/components/vehicle/CarSilhouette';
import { NumberPlate } from '@/components/vehicle/NumberPlate';


interface ClaimRow {
  id: string;
  claim_number?: string;
  vehicle_id?: string;
  status: string;
  estimated_repair_cost: number;
  calculated_payout?: number | null;
  recommendation?: string | null;
  created_at?: string;
  ledger?: { sync_status: string; network_mode?: string | null; blockchain_tx_id?: string | null };
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function daysUntil(date?: string) {
  if (!date) return null;
  const d = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
  return Number.isFinite(d) ? d : null;
}

function SealState({ ledger }: { ledger?: ClaimRow['ledger'] }) {
  if (ledger?.network_mode === 'MOCK') return <span className="text-sm text-ink-500">Sample</span>;
  return ledger?.sync_status === 'COMMITTED' ? (
    <span className="flex items-center gap-1.5 text-sm font-medium text-gain"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Sealed</span>
  ) : (
    <span className="flex items-center gap-1.5 text-sm font-medium text-signal-700"><Clock className="h-4 w-4" aria-hidden="true" /> Not sealed yet</span>
  );
}

export default function VehiclesPage() {
  const reduce = useReducedMotion();
  const router = useRouter();
  const { vehicles, setSelectedVehicleId } = useVehicle();
  const { activePersona, user } = useAuth();
  const [claims, setClaims] = useState<ClaimRow[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [claimsError, setClaimsError] = useState<unknown>(null);

  const fetchClaims = useCallback(
    () =>
      apiFetch<ClaimRow[]>('/api/v1/claims')
        .then((rows) => {
          setClaimsError(null);
          setClaims(rows);
        })
        .catch((e) => {
          setClaimsError(e);
          setClaims([]);
        }),
    []
  );
  useEffect(() => {
    fetchClaims();
  }, [fetchClaims]);

  const firstName = (activePersona?.name || user?.email || '').replace(/\(.*\)/, '').split(/[\s@]/)[0];
  const go = (v: Vehicle, href: string) => {
    setSelectedVehicleId(v.id);
    router.push(href);
  };
  const vehicleName = (id?: string) => {
    const v = vehicles.find((x) => x.id === id);
    return v ? `${v.make} ${v.model}` : 'Vehicle';
  };

  const shown = showAll ? claims : claims?.slice(0, 3);

  return (
    <AppShell>
      <div className="space-y-14">
        <header className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-4xl font-bold leading-none tracking-[-0.01em] text-ink-950 sm:text-5xl">{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
            <p className="mt-3 text-lg text-ink-500">Got a dent or a quote? Check before you claim.</p>
          </div>
          <Link href="/onboarding" className="vs-btn-secondary shrink-0 self-start sm:self-auto"><Plus className="h-4 w-4" aria-hidden="true" /> Add a vehicle</Link>
        </header>

        {vehicles.length === 0 ? (
          <Link href="/onboarding" className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-2xl bg-white p-8 text-center transition-colors hover:bg-ink-50">
            <span className="font-display text-3xl font-bold text-ink-950">Add your first vehicle</span>
            <span className="text-ink-600">It takes about a minute.</span>
          </Link>
        ) : (
          <section aria-label="Your vehicles" className={`grid gap-5 ${vehicles.length > 1 ? 'sm:grid-cols-2' : ''} ${vehicles.length > 2 && vehicles.length !== 4 ? 'xl:grid-cols-3' : ''}`}>
            {vehicles.map((v, i) => {
              const days = daysUntil(v.policy_expiry);
              return (
                <motion.article
                  key={v.id}
                  initial={reduce ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * STAGGER, duration: DUR.base, ease: EASE }}
                  className="group flex flex-col rounded-2xl bg-white p-6"
                >
                  <CarSilhouette vehicle={v} className="h-32 w-full transition-transform duration-300 ease-out-expo group-hover:translate-x-2" />
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <h2 className="min-w-0 truncate font-display text-2xl font-bold text-ink-950">{v.make} {v.model}</h2>
                    <NumberPlate value={v.registration_number} commercial={isCommercial(v)} electric={isElectric(v)} />
                  </div>
                  {(v.is_demo || v.is_local_only) && <p className="mt-1 text-sm text-ink-500">{v.is_demo ? 'Sample vehicle' : 'Kept in this browser only'}</p>}
                  {days !== null && days < 30 && (
                    <p className="mt-1 text-sm font-medium text-loss">{days < 0 ? `Policy expired ${Math.abs(days)} days ago` : `Policy renews in ${days} days`}</p>
                  )}
                  <div className="mt-auto flex items-center gap-2 pt-6">
                    <button type="button" onClick={() => go(v, `/decision?vehicle_id=${v.id}`)} className="vs-btn-primary flex-1">Check a claim</button>
                    <button type="button" onClick={() => go(v, `/vehicles/${v.id}`)} className="rounded-lg px-4 py-3 text-sm font-semibold text-ink-700 transition-colors hover:bg-ink-100">Details</button>
                  </div>
                </motion.article>
              );
            })}
          </section>
        )}

        {(claims === null || claims.length > 0 || claimsError != null) && (
          <section>
            <h2 className="font-display text-2xl font-bold text-ink-950">Saved checks</h2>
            {claimsError != null && <ApiErrorNotice error={claimsError} onRetry={fetchClaims} className="mt-4" />}
            {claims === null ? (
              <div className="mt-4 space-y-2">{[0, 1].map((k) => <div key={k} className="vs-shimmer h-16 rounded-lg" />)}</div>
            ) : (
              <ul className="mt-3 divide-y divide-ink-100">
                {shown?.map((c) => (
                  <li key={c.id}>
                    <Link href={`/verification?claimId=${encodeURIComponent(c.id)}`} className="group -mx-3 flex items-center gap-4 rounded-lg px-3 py-4 transition-colors hover:bg-white">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink-900">{vehicleName(c.vehicle_id)}, {rupees(c.estimated_repair_cost)} repair</span>
                        {c.created_at && <span className="text-sm text-ink-500">{new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}</span>}
                      </span>
                      <SealState ledger={c.ledger} />
                      <ArrowRight className="hidden h-4 w-4 text-ink-400 transition-transform duration-300 ease-out-expo group-hover:translate-x-1 sm:block" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!!claims && claims.length > 3 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-3 text-sm font-semibold text-ink-950 underline-offset-4 hover:underline">
                {showAll ? 'Show fewer' : `Show all ${claims.length}`}
              </button>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
