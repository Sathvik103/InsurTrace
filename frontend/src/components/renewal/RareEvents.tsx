'use client';

import React, { useState } from 'react';
import { MoneyField } from './fields';
import { rupees } from '@/lib/claimCheck';

const EVENTS = [
  { id: 'engine', label: 'Engine protection', what: 'Engine damage from flood water or leaking oil, which the basic policy usually leaves out.', cost: 'Cost of an engine repair' },
  { id: 'roadside', label: 'Roadside assistance', what: 'Towing, a flat battery or a puncture. Check whether your manufacturer already includes it.', cost: 'Cost of one tow or call-out' },
  { id: 'invoice', label: 'Return to invoice', what: 'After theft or a total loss, tops up the insured value to the price you paid. Check the age limit.', cost: 'Price paid, less the insured value' },
];

/** Add-ons for rare events. How often they happen is the owner's call, so there is no verdict. */
export function RareEvents({ noun }: { noun: string }) {
  const [v, setV] = useState<Record<string, { price: number; cost: number }>>({});
  return (
    <>
      <p className="max-w-2xl text-sm text-ink-600">We can’t know how likely these are for you, so we don’t give a verdict. Enter both figures to see how rare the event would have to be before the add-on stops paying off.</p>
      <ul className="mt-5 space-y-6">
        {EVENTS.map((e) => {
          const { price = 0, cost = 0 } = v[e.id] ?? {};
          const years = price > 0 && cost > 0 ? cost / price : null;
          return (
            <li key={e.id} className="grid gap-4 md:grid-cols-[1fr_14rem_14rem]">
              <div>
                <h4 className="font-semibold text-ink-950">{e.label}</h4>
                <p className="mt-0.5 text-sm text-ink-600">{e.what}</p>
                {years !== null && (
                  <p className="tabular mt-1.5 text-sm font-medium text-ink-900">
                    {years < 1 ? 'It costs more each year than the event would.' : `Pays off if it would happen to your ${noun} at least once in ${Math.floor(years)} ${Math.floor(years) === 1 ? 'year' : 'years'}. By then you’d have paid ${rupees(price * Math.floor(years))}.`}
                  </p>
                )}
              </div>
              <MoneyField label={`${e.label}, per year`} value={price} onChange={(n) => setV({ ...v, [e.id]: { price: n, cost } })} />
              <MoneyField label={e.cost} value={cost} onChange={(n) => setV({ ...v, [e.id]: { price, cost: n } })} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
