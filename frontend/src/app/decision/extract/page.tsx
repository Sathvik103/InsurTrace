'use client';

import React, { useCallback, useRef, useState } from 'react';
import { DUR, EASE, SPRING } from '@/lib/motion';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ArrowRight, FileCheck2, FileText, FileUp, Lock, Plus, RotateCcw, ScanLine, Trash2, Wrench } from 'lucide-react';
import { AppShell } from '@/components/layout/Shell';
import { apiFetch, ApiError } from '@/lib/api';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { PartCategory, rupees } from '@/lib/claimCheck';
import { saveHandoff } from '@/lib/extractHandoff';
import { gstRate, withGst } from '@/lib/quoteGst';
import { useAssistant } from '@/context/AssistantContext';
import { useVehicle } from '@/context/VehicleContext';
import { XRay } from '@/components/xray/XRay';
import { XCategory } from '@/lib/xray';
import { defaultDeductible } from '@/lib/fleet';
import { KINDS, kindOf } from '@/lib/vehicleKind';

type DocType = 'POLICY' | 'ESTIMATE';

interface ExtractedField {
  value: string | number | null;
  confidence?: number;
  source_page?: number | null;
}

interface ExtractResponse {
  document_type: DocType;
  filename: string;
  is_scanned: boolean;
  ocr_used?: boolean;
  total_pages: number;
  extracted_fields: Record<string, ExtractedField> & {
    line_items?: { part_name: string; category: string; estimated_cost: number; source_page?: number }[];
    gst?: number | null;
    /** Null when the quote's total doesn't settle it. */
    items_include_gst?: boolean | null;
    total_parts?: number;
    total_labour?: number;
    document_total?: number | null;
    grand_total?: number | null;
  };
}

const POLICY_FIELDS: { key: string; label: string; money?: boolean; help?: string }[] = [
  { key: 'idv_amount', label: 'IDV (Insured Declared Value)', money: true, help: 'What is IDV?' },
  { key: 'ncb_percentage', label: 'No-Claim Bonus (%)', help: 'How does No-Claim Bonus (NCB) work?' },
  { key: 'compulsory_deductible', label: 'Compulsory deductible', money: true, help: 'What is a deductible?' },
  { key: 'policy_number', label: 'Policy number' },
  { key: 'registration_number', label: 'Registration number' },
  { key: 'insurer', label: 'Insurer' },
  { key: 'valid_from', label: 'Cover starts' },
  { key: 'valid_to', label: 'Cover ends' },
];

const CATEGORIES: { value: PartCategory; label: string }[] = [
  { value: 'metal', label: 'Metal part' },
  { value: 'plastic', label: 'Plastic / rubber part' },
  { value: 'glass', label: 'Glass' },
  { value: 'fiberglass', label: 'Fibreglass' },
  { value: 'labour', label: 'Labour / painting' },
];

const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png'];

const SAMPLES: Record<DocType, { file: string; name: string }> = {
  POLICY: { file: '/samples/sample-policy-schedule.pdf', name: 'sample-policy-schedule.pdf' },
  ESTIMATE: { file: '/samples/sample-workshop-estimate.pdf', name: 'sample-workshop-estimate.pdf' },
};

interface LineItem {
  label: string;
  category: PartCategory;
  cost: string;
  page?: number;
  edited?: boolean;
}

export default function DocumentsPage() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { open } = useAssistant();
  const { selectedVehicle } = useVehicle();
  const inputRef = useRef<HTMLInputElement>(null);

  const [docType, setDocType] = useState<DocType>('ESTIMATE');
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [isSample, setIsSample] = useState(false);

  const [values, setValues] = useState<Record<string, string>>({});
  const [edited, setEdited] = useState<Record<string, boolean>>({});
  const [items, setItems] = useState<LineItem[]>([]);
  const [addGst, setAddGst] = useState(false);

  const run = useCallback(
    async (f: File, type: DocType, sample = false) => {
      setFile(f);
      setIsSample(sample);
      setLoading(true);
      setError(null);
      setResult(null);
      try {
        const fd = new FormData();
        fd.append('file', f);
        fd.append('document_type', type);
        const [data] = await Promise.all([
          apiFetch<ExtractResponse>('/api/v1/documents/extract', { method: 'POST', body: fd, timeoutMs: 90000 }),
          new Promise((r) => setTimeout(r, reduce ? 0 : 1100)),
        ]);
        setResult(data);
        setEdited({});
        if (type === 'POLICY') {
          const v: Record<string, string> = {};
          for (const fdef of POLICY_FIELDS) {
            const raw = data.extracted_fields[fdef.key]?.value;
            v[fdef.key] = raw === null || raw === undefined ? '' : String(raw);
          }
          setValues(v);
        } else {
          setItems(
            (data.extracted_fields.line_items || []).map((i) => ({
              label: i.part_name,
              category: (CATEGORIES.some((c) => c.value === i.category) ? i.category : 'metal') as PartCategory,
              cost: String(Math.round(i.estimated_cost)),
              page: i.source_page,
            }))
          );
          setAddGst(data.extracted_fields.items_include_gst === false);
          setValues({ total: data.extracted_fields.document_total ? String(data.extracted_fields.document_total) : '' });
        }
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [reduce]
  );

  const pick = (f?: File | null) => {
    if (!f) return;
    if (f.type && !ACCEPTED.includes(f.type)) {
      setError(new ApiError('validation', 'Unsupported file', { detail: 'Please choose a PDF, or a JPEG or PNG photo of the document.' }));
      return;
    }
    run(f, docType);
  };

  const trySample = async () => {
    const s = SAMPLES[docType];
    const blob = await fetch(s.file).then((r) => r.blob());
    run(new File([blob], s.name, { type: 'application/pdf' }), docType, true);
  };

  const reset = () => {
    setResult(null);
    setFile(null);
    setError(null);
    setItems([]);
    setValues({});
  };

  const itemsTotal = items.reduce((s, i) => s + (parseFloat(i.cost) || 0), 0);
  // GST follows the prices if the user edits them.
  const extracted = result?.extracted_fields;
  const rate = extracted?.items_include_gst === true ? null : gstRate((extracted?.total_parts || 0) + (extracted?.total_labour || 0), extracted?.gst);
  const gstAdded = addGst && rate !== null;
  const pricedItems = items
    .filter((i) => parseFloat(i.cost) > 0)
    .map((i) => ({ label: i.label || 'Repair item', category: i.category, cost: parseFloat(i.cost) }));
  const billItems = gstAdded ? withGst(pricedItems, rate) : pricedItems;
  const num = (k: string) => {
    const n = parseFloat((values[k] || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  };

  const continueToCheck = () => {
    if (!result) return;
    if (result.document_type === 'POLICY') {
      saveHandoff({
        policy: {
          idv: num('idv_amount'),
          ncb: num('ncb_percentage'),
          deductible: num('compulsory_deductible'),
          policyNumber: values.policy_number || undefined,
          registrationNumber: values.registration_number?.replace(/[\s-]/g, '').toUpperCase() || undefined,
        },
      });
    } else {
      saveHandoff({
        items: billItems,
        gstAdded,
        total: items.length ? undefined : num('total'),
      });
    }
    router.push('/decision?from_extract=true');
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="relative overflow-hidden rounded-2xl bg-ink-950 p-7 text-white sm:p-10">
          <h1 className="relative mt-4 font-display text-4xl font-bold leading-[0.95] tracking-[-0.01em] sm:text-5xl">
            Drop in a PDF.
            <br />
            Check the numbers.
          </h1>
          <p className="relative mt-4 max-w-lg text-white/75">Faisla picks out the figures that matter from a policy or a workshop estimate. You review every one before it is used.</p>
        </header>

        <AnimatePresence mode="wait">
          {!result && !loading && (
            <motion.section key="upload" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: DUR.base, ease: EASE }} className="space-y-6 rounded-2xl border border-ink-100 bg-white p-6 sm:p-8">
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ['ESTIMATE', 'Workshop estimate', 'The repair quote with parts and labour', Wrench],
                  ['POLICY', 'Policy schedule', 'The page with your IDV, NCB and deductible', FileCheck2],
                ] as const).map(([t, title, body, Icon]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDocType(t)}
                    aria-pressed={docType === t}
                    className={`group flex items-center gap-4 rounded-xl border p-4 text-left transition duration-300 ${docType === t ? 'border-ink-950 bg-ink-950 text-white shadow-[0_20px_40px_-20px_rgba(19,27,51,0.6)]' : 'border-ink-100 bg-white hover:-translate-y-0.5 hover:border-ink-300'}`}
                  >
                    <MiniDoc kind={t} active={docType === t} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-semibold"><Icon className={`h-4 w-4 ${docType === t ? 'text-signal' : 'text-ink-400'}`} /> {title}</span>
                      <span className={`mt-0.5 block text-xs ${docType === t ? 'text-white/75' : 'text-ink-500'}`}>{body}</span>
                    </span>
                  </button>
                ))}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  pick(e.dataTransfer.files?.[0]);
                }}
                className={`relative flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition duration-300 ${dragging ? 'border-signal-600 bg-signal/10' : 'border-ink-200 bg-paper'}`}
              >
                <motion.span animate={dragging ? { y: -8, rotate: -4, scale: 1.08 } : { y: 0, rotate: 0, scale: 1 }} transition={{ ...SPRING }} className={`flex h-16 w-16 items-center justify-center rounded-full transition-colors ${dragging ? 'bg-signal text-ink-950' : 'bg-ink-950 text-signal'}`}>
                  <FileUp className="h-6 w-6" />
                </motion.span>
                <p className="font-display text-xl font-bold text-ink-950">{dragging ? 'Let go to read it' : 'Drop a PDF or photo here'}</p>
                <p className="text-sm text-ink-500">PDFs or photos (JPEG, PNG) up to 10 MB. Scanned pages and photos are read with OCR.</p>
                <button type="button" onClick={() => inputRef.current?.click()} className="vs-btn-primary mt-2">Choose a file</button>
                <input ref={inputRef} type="file" accept={ACCEPTED.join(',')} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} aria-label="Choose a PDF or photo" />
              </div>

              {error != null && <ApiErrorNotice error={error} onRetry={file ? () => run(file, docType, isSample) : undefined} />}

              <div className="flex flex-col gap-3 border-t border-ink-100 pt-5 text-sm sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-ink-500"><Lock className="h-4 w-4" /> Read on the Faisla server and not stored.</p>
                <button type="button" onClick={trySample} className="font-semibold text-forest-700 hover:underline">
                  No document handy? Try a sample {docType === 'POLICY' ? 'policy' : 'estimate'} →
                </button>
              </div>
            </motion.section>
          )}

          {loading && (
            <motion.section key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative flex flex-col items-center gap-8 overflow-hidden rounded-2xl bg-ink-950 p-10 text-center text-white sm:flex-row sm:text-left" role="status">
              <div className="relative h-44 w-32 shrink-0 overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)]">
                {[16, 30, 44, 58, 72, 86, 100, 114, 128, 142].map((y, i) => (
                  <span key={y} className={`absolute left-3 h-1.5 rounded-md ${i === 3 || i === 6 ? 'bg-signal-600' : 'bg-ink-100'}`} style={{ top: y, width: i % 3 === 0 ? 60 : 92 }} />
                ))}
                <motion.span className="absolute inset-x-0 h-10 bg-gradient-to-b from-signal/0 via-signal/60 to-signal/0" animate={{ top: [-40, 176] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }} />
              </div>
              <div className="min-w-0">
                <p className="flex items-center justify-center gap-2 font-display text-2xl font-bold sm:justify-start"><ScanLine className="h-5 w-5 text-signal" /> Reading the PDF</p>
                <p className="mt-1 truncate font-mono text-xs text-white/65">{file?.name}</p>
                <ul className="mt-5 space-y-2 text-sm">
                  {(docType === 'POLICY' ? ['IDV', 'No-Claim Bonus', 'Deductible', 'Policy dates'] : ['Parts and materials', 'Labour and paint', 'Totals and GST']).map((f, i) => (
                    <motion.li key={f} initial={{ opacity: 0.25 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 + i * 0.22 }} className="flex items-center justify-center gap-2 text-white/80 sm:justify-start">
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.22, ...SPRING }} className="h-1.5 w-1.5 rounded-full bg-signal" />
                      Looking for {f === 'IDV' ? 'IDV' : f.toLowerCase().replace('no-claim bonus', 'No-Claim Bonus')}
                    </motion.li>
                  ))}
                </ul>
              </div>
            </motion.section>
          )}

          {result && !loading && (
            <motion.section key="review" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="space-y-5">
              <div className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-5 sm:flex-row sm:items-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink-950 text-signal"><FileCheck2 className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink-900">{result.filename}</p>
                  <p className="text-sm text-ink-500">{result.total_pages} page{result.total_pages > 1 ? 's' : ''} read{isSample ? ' · fictional sample document' : ''}. Check each value below.</p>
                </div>
                <button type="button" onClick={reset} className="vs-btn-secondary py-2"><RotateCcw className="h-4 w-4" /> Different file</button>
              </div>

              {result.ocr_used && (
                <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Read from an image with OCR. OCR can misread digits, so compare each value with your document.</p>
              )}
              {result.is_scanned && !result.ocr_used && (
                <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">We couldn’t read any text from this file. Please enter the values yourself.</p>
              )}

              {result.document_type === 'POLICY' ? (
                <div className="divide-y divide-ink-50 overflow-hidden rounded-2xl border border-ink-100 bg-white">
                  {POLICY_FIELDS.map((f, i) => {
                    const src = result.extracted_fields[f.key];
                    const found = src?.value !== null && src?.value !== undefined;
                    return (
                      <motion.div key={f.key} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="grid gap-2 p-4 sm:grid-cols-[1fr_220px] sm:items-center">
                        <div>
                          <p className="flex items-center gap-2 text-sm font-medium text-ink-900">
                            {f.label}
                            {f.help && <button type="button" onClick={() => open(f.help)} className="text-xs font-normal text-forest-700 hover:underline">What’s this?</button>}
                          </p>
                          <FieldBadge found={found} edited={!!edited[f.key]} page={src?.source_page} />
                        </div>
                        <input
                          value={values[f.key] ?? ''}
                          onChange={(e) => {
                            setValues((v) => ({ ...v, [f.key]: e.target.value }));
                            setEdited((x) => ({ ...x, [f.key]: true }));
                          }}
                          placeholder={found ? '' : 'Not found: please enter'}
                          className={`vs-input py-2.5 text-sm ${f.money ? 'tabular' : ''} ${!found && !values[f.key] ? 'border-amber-300 bg-amber-50/40' : ''}`}
                          aria-label={f.label}
                        />
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-ink-100 bg-white p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold tracking-tight text-ink-950">Repair items</h2>
                    <p className="text-sm text-ink-500">Material decides how much insurers deduct.</p>
                  </div>
                  {items.length === 0 && (
                    <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                      No itemised table was found.{' '}
                      {values.total ? `The document shows a total of ${rupees(parseFloat(values.total))}.` : 'Add the items from your quote below.'} For the most accurate estimate, add each part.
                    </p>
                  )}
                  <ul className="mt-4 space-y-2">
                    <AnimatePresence initial={false}>
                      {items.map((it, idx) => (
                        <motion.li key={idx} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ delay: reduce ? 0 : idx * 0.04 }} className="grid gap-2 rounded-2xl border border-ink-100 p-3 sm:grid-cols-[1fr_170px_130px_auto] sm:items-center">
                          <div>
                            <input value={it.label} onChange={(e) => setItems((all) => all.map((x, k) => (k === idx ? { ...x, label: e.target.value, edited: true } : x)))} className="w-full bg-transparent text-sm font-medium text-ink-900 focus:outline-none" aria-label="Item description" />
                            <FieldBadge found={it.page !== undefined} edited={!!it.edited} page={it.page} />
                          </div>
                          <select value={it.category} onChange={(e) => setItems((all) => all.map((x, k) => (k === idx ? { ...x, category: e.target.value as PartCategory, edited: true } : x)))} className="vs-input py-2 text-sm" aria-label="Material">
                            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                          </select>
                          <span className="relative block">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-400">₹</span>
                            <input
                              value={it.cost ? new Intl.NumberFormat('en-IN').format(Number(it.cost)) : ''}
                              inputMode="numeric"
                              onChange={(e) => setItems((all) => all.map((x, k) => (k === idx ? { ...x, cost: e.target.value.replace(/[^\d]/g, '').slice(0, 9), edited: true } : x)))}
                              className="vs-input tabular py-2 pl-7 text-right text-sm"
                              aria-label="Cost in rupees"
                            />
                          </span>
                          <button type="button" onClick={() => setItems((all) => all.filter((_, k) => k !== idx))} className="justify-self-end rounded-md p-2 text-ink-300 hover:bg-ink-50 hover:text-loss" aria-label={`Remove ${it.label}`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                  <button type="button" onClick={() => setItems((all) => [...all, { label: '', category: 'metal', cost: '', edited: true }])} className="vs-btn-secondary mt-3 py-2"><Plus className="h-4 w-4" /> Add an item</button>
                  <div className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-sm">
                    <p className="flex justify-between gap-4">
                      <span className="text-ink-600">Total of items</span>
                      <span className="tabular font-semibold text-ink-900">{rupees(itemsTotal)}</span>
                    </p>
                    {rate !== null && (
                      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
                        <span className="flex items-center gap-2.5 text-ink-600">
                          <input type="checkbox" checked={addGst} onChange={(e) => setAddGst(e.target.checked)} className="h-5 w-5 shrink-0 accent-ink-950" />
                          Add GST ({Math.round(rate * 1000) / 10}%)
                        </span>
                        <span className={`tabular font-semibold ${addGst ? 'text-ink-900' : 'text-ink-500 line-through'}`}>{rupees(itemsTotal * rate)}</span>
                      </label>
                    )}
                    <p className="flex justify-between gap-4 border-t border-ink-100 pt-2">
                      <span className="font-semibold text-ink-900">Bill used in the claim check</span>
                      <span className="tabular text-lg font-semibold text-ink-900">{rupees(billItems.reduce((s, i) => s + i.cost, 0))}</span>
                    </p>
                    <p className="text-xs text-ink-500">
                      {extracted?.items_include_gst === true
                        ? 'These prices already include GST: they add up to the total on your quote.'
                        : rate === null
                          ? 'We found no GST amount. If the workshop adds GST, enter prices that include it.'
                          : extracted?.items_include_gst === false
                            ? 'The items plus GST match the total on your quote.'
                            : 'We’re not sure whether these prices already include GST. Tick the box if it is added on top.'}
                    </p>
                  </div>

                  {items.some((i) => parseFloat(i.cost) > 0) && (
                    <div className="mt-6 border-t border-ink-100 pt-5">
                      <h3 className="mb-3 font-display text-xl font-bold tracking-tight text-ink-950">Who pays for what</h3>
                      <XRay
                        editable={false}
                        compact
                        lines={billItems.map((it, k) => ({ id: `x${k}`, label: it.label, category: it.category as XCategory, cost: it.cost }))}
                        policy={{
                          ageYears: selectedVehicle ? Math.max(0, new Date().getFullYear() - selectedVehicle.manufacture_year) : 3,
                          deductible: selectedVehicle ? defaultDeductible(selectedVehicle) : 1000,
                          kind: selectedVehicle ? kindOf(selectedVehicle) : 'car',
                          zeroDep: !!selectedVehicle?.has_zero_dep,
                          idv: selectedVehicle?.idv || 1_000_000,
                        }}
                      />
                      <p className="mt-2 text-xs text-ink-500">Based on {selectedVehicle ? `your ${selectedVehicle.make} ${selectedVehicle.model}` : 'a 3-year-old car'} with a {rupees(selectedVehicle ? defaultDeductible(selectedVehicle) : 1000)} deductible{selectedVehicle && KINDS[kindOf(selectedVehicle)].imt21 ? ' and no IMT 23 add-on' : ''}. Use the claim check for your exact policy.</p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink-500">Values you change are marked “Edited by you” so it stays clear where each number came from.</p>
                <button type="button" onClick={continueToCheck} disabled={result.document_type === 'ESTIMATE' && itemsTotal <= 0 && !num('total')} className="vs-btn-primary shrink-0">
                  Use in a claim check <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}

/** Where a value came from. Kept visible so every number stays traceable. */
function FieldBadge({ found, edited, page }: { found: boolean; edited: boolean; page?: number | null }) {
  const base = 'mt-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-semibold';
  if (edited) return <span className={`${base} bg-amber-100 text-amber-900`}><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Edited by you</span>;
  if (!found) return <span className={`${base} border border-dashed border-loss/40 text-loss`}>Not found</span>;
  return <span className={`${base} bg-ink-950 text-signal`}><span className="h-1.5 w-1.5 rounded-full bg-signal" />{page ? `Page ${page}` : 'From document'}</span>;
}

/** Tiny drawing of the document type, with the fields we read highlighted. */
function MiniDoc({ kind, active }: { kind: DocType; active: boolean }) {
  const hi = active ? 'bg-signal' : 'bg-signal-600/60';
  const lo = active ? 'bg-white/20' : 'bg-ink-100';
  return (
    <span className={`relative h-16 w-12 shrink-0 overflow-hidden rounded-md p-1.5 transition-transform duration-300 group-hover:-rotate-3 ${active ? 'bg-white/10' : 'bg-paper'}`}>
      {kind === 'POLICY'
        ? [0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={`mb-1 block h-1 rounded-md ${i === 2 || i === 3 ? hi : lo}`} style={{ width: i % 2 ? '70%' : '100%' }} />)
        : [0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className="mb-1 flex gap-0.5">
              <span className={`h-1 flex-1 rounded-md ${i > 0 && i < 5 ? hi : lo}`} />
              <span className={`h-1 w-2 rounded-full ${lo}`} />
            </span>
          ))}
    </span>
  );
}
