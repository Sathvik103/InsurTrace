'use client';

import React, { useState } from 'react';
import { LogIn, RefreshCw, Save } from 'lucide-react';
import { useVehicle, Vehicle } from '@/context/VehicleContext';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { MAKES } from '@/components/vehicle/AddCarFlow';

const CARD = 'rounded-xl border border-ink-100 bg-white p-5 sm:px-6';

/** Shown to guests under their answer. The answer itself never needs an account. */
export function SignInToSave({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className={`${CARD} flex flex-col justify-between gap-4 sm:flex-row sm:items-center`}>
      <div>
        <h3 className="text-base font-semibold text-ink-900">Keep this result</h3>
        <p className="mt-0.5 text-sm text-ink-600">Sign in or create a free account to save it to your car’s history. Your answers come with you.</p>
      </div>
      <button type="button" onClick={onSignIn} className="vs-btn-primary shrink-0">
        <LogIn className="h-4 w-4" aria-hidden="true" /> Sign in to save
      </button>
    </div>
  );
}

/**
 * A saved result belongs to a car. Asks which one, then hands it back so the result can be
 * saved in the same press. Only cars of the year used in the sum are offered: for any other
 * year the figures would be wrong.
 */
export function ChooseCarToSave({ year, details, onChosen }: { year: number; details: Partial<Vehicle>; onChosen: (car: Vehicle) => void }) {
  const { vehicles, addVehicle } = useVehicle();
  const mine = vehicles.filter((v) => v.manufacture_year === year && !v.is_local_only);
  const [reg, setReg] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [requestId] = useState(() => crypto.randomUUID()); // the same on every try, so a retry never adds the car twice
  const ready = reg.length >= 6 && make.trim() && model.trim();

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      onChosen(await addVehicle({ ...details, registration_number: reg, make: make.trim(), model: model.trim(), manufacture_year: year, is_demo: false }, { requestId, serverOnly: true }));
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-5`}>
      <div>
        <h3 className="text-base font-semibold text-ink-900">Which car is this for?</h3>
        <p className="mt-0.5 text-sm text-ink-600">The result goes in that car’s history. Never sent to an insurer.</p>
      </div>

      {mine.length > 0 && (
        <div>
          <p className="text-sm font-medium text-ink-800">Your {year} {mine.length > 1 ? 'cars' : 'car'}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {mine.map((v) => (
              <button key={v.id} type="button" disabled={busy} onClick={() => onChosen(v)} className="vs-btn-secondary py-2.5 text-sm">
                <Save className="h-4 w-4" aria-hidden="true" /> Save to {v.make} {v.model}, {v.registration_number}
              </button>
            ))}
          </div>
          <p className="mt-5 text-sm font-medium text-ink-800">Or add a car</p>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) add();
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium text-ink-800">
            Registration number
            <input value={reg} onChange={(e) => setReg(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))} placeholder="e.g. KA01AB1234" autoComplete="off" className="vs-input mt-1.5 font-normal" />
          </label>
          <label className="text-sm font-medium text-ink-800">
            Make
            <input value={make} onChange={(e) => setMake(e.target.value)} list="save-makes" placeholder="e.g. Hyundai" className="vs-input mt-1.5 font-normal" />
            <datalist id="save-makes">{MAKES.map((m) => <option key={m} value={m} />)}</datalist>
          </label>
          <label className="text-sm font-medium text-ink-800">
            Model
            <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. i20" className="vs-input mt-1.5 font-normal" />
          </label>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-600">Made in {year}. We’ll also keep the policy details you entered.</p>
          <button type="submit" disabled={!ready || busy} className="vs-btn-primary shrink-0">
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Saving' : 'Save car and result'}
          </button>
        </div>
      </form>
      {error != null && <ApiErrorNotice error={error} onRetry={add} retrying={busy} />}
    </div>
  );
}

/** Reading a document happens on the server, so it needs an account. Typing the figures does not. */
export function SignInToUpload({ onSignIn, children }: { onSignIn: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onSignIn} className="text-left text-sm font-medium text-forest-700 underline-offset-2 hover:underline">
      {children}
    </button>
  );
}
