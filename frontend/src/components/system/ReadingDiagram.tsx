'use client';

import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Heading } from './Heading';

const FIELDS = [
  { id: 'idv', name: 'Car’s insured value', line: ['Insured Declared Value (IDV)', '6,40,000'], value: '₹6,40,000' },
  { id: 'ncb', name: 'No-Claim Bonus', line: ['No Claim Bonus', '35%'], value: '35%' },
  { id: 'ded', name: 'Deductible', line: ['Compulsory Deductible', 'Rs. 1,000'], value: '₹1,000' },
  { id: 'zd', name: 'Zero depreciation', line: ['Zero Depreciation Cover', 'Not Opted'], value: 'No' },
  { id: 'prem', name: 'Own-damage premium', line: ['Own Damage Premium', '15,200.00'], value: '₹15,200' },
] as const;

const SOURCES = {
  pdf: { label: 'Digital PDF', reader: 'pdfplumber reads the text', note: 'The text is already inside the file, so digits come out exactly as printed.' },
  photo: { label: 'Photo or scan', reader: 'Tesseract reads the picture', note: 'Reading a picture can mistake a digit, so these values are marked for a closer look.' },
} as const;

/** A sample policy page and what the reader takes from it. Pick a value to see its line. */
export function ReadingDiagram() {
  const [source, setSource] = useState<keyof typeof SOURCES>('pdf');
  const [field, setField] = useState<string>('idv');
  const photo = source === 'photo';

  return (
    <section id="reading" className="scroll-mt-24 bg-white px-5 py-20 text-ink-950 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="Every value comes with its page.">Fixed rules find the figures in your policy or quote. You check them before anything is calculated. Pick a value to see where it was found on this sample.</Heading>

        <div className="mt-10 flex flex-wrap gap-2" role="group" aria-label="Kind of file">
          {(Object.keys(SOURCES) as (keyof typeof SOURCES)[]).map((s) => (
            <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${source === s ? 'bg-ink-950 text-white' : 'bg-paper text-ink-800 hover:bg-ink-100'}`}>
              {SOURCES[s].label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <div className="overflow-hidden rounded-xl bg-ink-950 px-5 py-8 sm:px-12 sm:py-10">
            <div className={`bg-white px-5 py-6 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6)] transition-transform duration-500 ease-out-expo sm:px-7 ${photo ? '-rotate-2 scale-[0.97]' : ''}`}>
              <p className="border-b-2 border-ink-950 pb-3 font-display text-lg font-bold">Private Car Package Policy</p>
              <dl className="mt-2">
                {FIELDS.map((f) => (
                  <div key={f.id} className={`flex justify-between gap-4 rounded-sm px-2 py-2.5 text-sm transition-colors duration-300 ${field === f.id ? 'bg-signal text-ink-950' : 'text-ink-700'}`}>
                    <dt>{f.line[0]}</dt>
                    <dd className="tabular font-semibold">{f.line[1]}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 border-t border-ink-100 pt-3 text-xs text-ink-500">Sample page 1. Not a real policy.</p>
            </div>
          </div>

          <div>
            <ul className="divide-y divide-ink-100 border-y border-ink-100">
              {FIELDS.map((f) => (
                <li key={f.id}>
                  <button type="button" aria-pressed={field === f.id} onClick={() => setField(f.id)} onMouseEnter={() => setField(f.id)} onFocus={() => setField(f.id)} className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-4 px-3 py-3 text-left transition-colors ${field === f.id ? 'bg-paper' : ''}`}>
                    <span>
                      <span className="block font-semibold">{f.name}</span>
                      <span className="text-sm text-ink-600">Page 1{photo && ', check this one'}</span>
                    </span>
                    <span className="tabular font-display text-2xl font-bold">{f.value}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-5 leading-relaxed text-ink-700">{SOURCES[source].note}</p>
          </div>
        </div>

        <ol className="mt-10 flex flex-col gap-2 text-sm font-semibold sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          {['File type and size checked', SOURCES[source].reader, 'Rules find each figure', 'You review', 'Claim check'].map((t, i) => (
            <li key={i} className="flex items-center gap-3">
              {i > 0 && <ArrowRight className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />}
              {t}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-ink-600">The file is read in memory and never stored. For scans, only the first three pages are read.</p>
      </div>
    </section>
  );
}
