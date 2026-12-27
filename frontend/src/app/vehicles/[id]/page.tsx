'use client';

import React, { useEffect, useState } from 'react';
import { DUR, EASE, STAGGER } from '@/lib/motion';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { Car, Clock, FileCheck2, KeyRound, Scale, ShieldCheck, UserRound } from 'lucide-react';
import { AppShell } from '@/components/layout/Shell';
import { useVehicle } from '@/context/VehicleContext';
import { apiFetch } from '@/lib/api';
import { rupees } from '@/lib/claimCheck';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { CarSilhouette } from '@/components/vehicle/CarSilhouette';
import { NumberPlate } from '@/components/vehicle/NumberPlate';
import { isElectric } from '@/lib/bodyType';
import { isCommercial } from '@/lib/vehicleKind';


interface TimelineEvent {
  date: string;
  event_type: string;
  title: string;
  description: string;
  provenance_type: string;
  actor: string;
  blockchain_verified: boolean;
  blockchain_tx_id?: string | null;
  claim_id?: string;
  ledger_sync_status?: string;
}

interface TimelineResponse {
  total_events: number;
  timeline: TimelineEvent[];
  integrity_notice: string;
}

const EVENT_ICON: Record<string, typeof Car> = {
  REGISTRATION: Car,
  OWNERSHIP: UserRound,
  POLICY_ISSUED: FileCheck2,
  CLAIM_FILED: Scale,
  CONSENT_GRANTED: KeyRound,
};

function daysUntil(date?: string) {
  if (!date) return null;
  const d = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
  return Number.isFinite(d) ? d : null;
}

export default function VehicleHistoryPage() {
  const reduce = useReducedMotion();
  const params = useParams();
  const id = String(params?.id || '');
  const { vehicles, setSelectedVehicleId } = useVehicle();
  const vehicle = vehicles.find((v) => v.id === id);
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = () => {
    setError(null);
    apiFetch<TimelineResponse>(`/api/v1/vehicles/${encodeURIComponent(id)}/timeline`)
      .then(setData)
      .catch(setError);
  };
  useEffect(() => {
    if (!id) return;
    setSelectedVehicleId(id);
    apiFetch<TimelineResponse>(`/api/v1/vehicles/${encodeURIComponent(id)}/timeline`)
      .then(setData)
      .catch(setError);
  }, [id, setSelectedVehicleId]);

  const events = data?.timeline ?? [];
  const days = daysUntil(vehicle?.policy_expiry);
  const commercial = !!vehicle && isCommercial(vehicle);

  if (!vehicle && !data && error == null) {
    return (
      <AppShell>
        <div className="vs-shimmer h-64 rounded-2xl" />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-12">
        <motion.section initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="rounded-2xl bg-ink-950 p-6 text-white sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div className="min-w-0">
              <h1 className="font-display text-4xl font-bold leading-none sm:text-6xl">{vehicle ? `${vehicle.make} ${vehicle.model}` : 'Your vehicle'}</h1>
              <div className="mt-5 flex flex-wrap items-center gap-3 text-white/75">
                {vehicle?.registration_number && <NumberPlate value={vehicle.registration_number} commercial={commercial} electric={isElectric(vehicle)} />}
                <span>{vehicle?.manufacture_year}{vehicle?.is_demo ? ', sample car' : ''}</span>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={`/decision?vehicle_id=${encodeURIComponent(id)}`} className="vs-btn-signal">Check a claim</Link>
                <Link href="/reports" className="vs-btn-ghost-dark">Passport</Link>
                <Link href="/decision/consent" className="vs-btn-ghost-dark">Share</Link>
              </div>
            </div>
            {vehicle && <CarSilhouette vehicle={vehicle} className="w-full" />}
          </div>
          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4 border-t border-white/15 pt-6">
            {[
              { label: 'Insured for', value: vehicle?.idv ? rupees(vehicle.idv) : 'Not added' },
              { label: 'No-Claim Bonus', value: vehicle?.ncb_percentage != null ? `${vehicle.ncb_percentage}%` : 'Not added' },
              { label: 'Policy', value: days === null ? 'No date added' : days < 0 ? `Expired ${-days} days ago` : `Renews in ${days} days`, warn: days !== null && days < 30 },
            ].map((s) => (
              <div key={s.label}>
                <dt className="text-sm text-white/75">{s.label}</dt>
                <dd className={`tabular mt-0.5 text-lg font-semibold ${s.warn ? 'text-ember' : ''}`}>{s.value}</dd>
              </div>
            ))}
          </dl>
        </motion.section>

        <section className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-ink-950">History</h2>
          {error != null && <ApiErrorNotice error={error} onRetry={load} className="mt-4" />}
          {!data && error == null && <div className="mt-4 space-y-3">{[0, 1, 2].map((k) => <div key={k} className="vs-shimmer h-16 rounded-lg" />)}</div>}
          {data && events.length === 0 && <p className="mt-3 text-ink-500">Nothing yet. Checks you save will show up here.</p>}
          <ol className="mt-3 divide-y divide-ink-100">
            {events.map((e, i) => {
              const Icon = EVENT_ICON[e.event_type] || Clock;
              return (
                <motion.li key={`${e.event_type}-${i}`} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * STAGGER, duration: DUR.base, ease: EASE }} className="flex gap-4 py-5">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-ink-500" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-900">{e.title}</p>
                    <p className="text-ink-600">{e.description}</p>
                    {e.claim_id && (
                      <Link href={`/verification?claimId=${encodeURIComponent(e.claim_id)}`} className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-950 underline-offset-4 hover:underline">
                        {e.blockchain_verified && <ShieldCheck className="h-4 w-4 text-gain" aria-hidden="true" />} {e.blockchain_verified ? 'Sealed. Check it' : 'Not sealed yet'}
                      </Link>
                    )}
                  </div>
                  {e.date && <time className="shrink-0 text-sm text-ink-500">{new Date(e.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</time>}
                </motion.li>
              );
            })}
          </ol>
        </section>
      </div>
    </AppShell>
  );
}
