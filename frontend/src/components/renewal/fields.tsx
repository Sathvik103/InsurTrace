'use client';

import React, { useId } from 'react';

const inr = new Intl.NumberFormat('en-IN');

/** A rupee amount with Indian digit grouping. Blank means zero. */
export function MoneyField({ label, value, onChange, hint, hideLabel = false, className = '' }: { label: string; value: number; onChange: (n: number) => void; hint?: string; hideLabel?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm font-medium text-ink-800'}>{label}</label>
      <div className={`relative ${hideLabel ? '' : 'mt-1.5'}`}>
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400">₹</span>
        <input
          id={id}
          value={value ? inr.format(value) : ''}
          onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 8)))}
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="vs-input tabular py-2.5 pl-8"
        />
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs leading-relaxed text-ink-500">{hint}</p>}
    </div>
  );
}

/** A short row of choices where one is always picked. */
export function Choice<T extends string | number | boolean | null>({ label, value, options, onChange, hint }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; hint?: string }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink-800">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`min-h-11 min-w-11 rounded-lg border px-2 text-sm sm:px-3 font-semibold transition-colors ${value === o.value ? 'border-ink-950 bg-ink-950 text-white' : 'border-ink-200 bg-white text-ink-700 hover:border-ink-400'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-ink-500">{hint}</p>}
    </fieldset>
  );
}
