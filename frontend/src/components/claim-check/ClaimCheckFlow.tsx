'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DUR, EASE, SPRING } from '@/lib/motion';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ArrowLeft, ArrowRight, Check, FileUp, HelpCircle, Plus, Wrench, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useVehicle, Vehicle } from '@/context/VehicleContext';
import { useAssistant, useAssistantPageContext } from '@/context/AssistantContext';
import { analyzeClaim, EngineResult, NCB_STEPS, overallRecommendation, PartCategory, PolicyInputs, RepairLine, rupees, totalLines, type TotalMaterial } from '@/lib/claimCheck';
import { needsImt23, partsFor } from '@/lib/damageParts';
import { CarDiagram } from './CarDiagram';
import { ResultView } from './ResultView';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { takeHandoff } from '@/lib/extractHandoff';
import { clearDraft, type GuestDraft, readDraft, RESUME_PATH, saveDraft, SIGN_IN_TO_RESUME } from '@/lib/guestDraft';
import { ChooseCarToSave, SignInToSave, SignInToUpload } from './SaveResult';
import { LedgerCommitPanel } from '@/components/common/LedgerCommitPanel';
import { PolicyAutofill, PolicyValues } from '@/components/documents/PolicyAutofill';
import { CarSilhouette } from '@/components/vehicle/CarSilhouette';
import { Imt21Tick } from '@/components/vehicle/Imt21Tick';
import { KindPicker } from '@/components/vehicle/KindPicker';
import { BODY_LABEL, type BodyType, bodyTypeOf } from '@/lib/bodyType';
import { BODIES, KINDS, kindOf, type VehicleKind } from '@/lib/vehicleKind';

const STEPS = ['Your vehicle', 'What’s damaged', 'Your policy', 'Your answer'] as const;
const CURRENT_YEAR = new Date().getFullYear();
const OLDEST_YEAR = 1980; // matches the API's vehicle validation

const NO_CARS: Vehicle[] = [];

/** The choices for a bill known only as a total. Commercial policies split it by what IMT 21 leaves out. */
function materialChoices(kind: VehicleKind): [TotalMaterial, string, string][] {
  if (KINDS[kind].imt21) return [['metal', 'Main body', 'Frame, chassis, load body'], ['plastic', 'Outer parts', 'Lamps, tyres, bumpers, side panels, paint'], ['mixed', 'Not sure', 'We’ll assume half and half']];
  if (kind === 'bike') return [['metal', 'Metal parts', 'Tank, fork, silencer'], ['plastic', 'Plastic parts', 'Panels, lights, mirrors'], ['mixed', 'Not sure', 'We’ll assume half and half']];
  return [['metal', 'Metal panels', 'Doors, bonnet, fenders'], ['plastic', 'Plastic parts', 'Bumpers, lights, mirrors'], ['mixed', 'Not sure', 'We’ll assume half and half']];
}

const usualDeductible = (kind: VehicleKind) => String(KINDS[kind].deductible ?? '');

const toNum = (s: string) => {
  const n = parseFloat(String(s).replace(/[,₹\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export function ClaimCheckFlow() {
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const router = useRouter();
  const guest = useAuth().status !== 'authenticated';
  const garage = useVehicle();
  const { setSelectedVehicleId } = garage;
  // Cars left in this browser by an earlier account are never shown to a guest.
  const vehicles = guest ? NO_CARS : garage.vehicles;
  const selectedVehicle = guest ? null : garage.selectedVehicle;
  const { open } = useAssistant();

  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);

  // Step 1: vehicle
  const [carId, setCarId] = useState<string | 'other' | null>(guest ? 'other' : null);
  const [otherYear, setOtherYear] = useState('');
  const [idv, setIdv] = useState('');
  const [otherKind, setOtherKind] = useState<VehicleKind>('car');
  const [bodyPick, setBodyPick] = useState<BodyType | null>(null); // the drawing chosen when we don't know the model

  // Step 2: damage
  const [mode, setMode] = useState<'parts' | 'total'>('parts');
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [total, setTotal] = useState('');
  const [material, setMaterial] = useState<TotalMaterial>('mixed');
  const [docItems, setDocItems] = useState<GuestDraft['docItems']>([]);
  const [fromDocument, setFromDocument] = useState(false);
  const [gstAdded, setGstAdded] = useState(false);

  // Step 3: policy
  const [ncb, setNcb] = useState<number | null>(null);
  const [deductible, setDeductible] = useState('1000');
  const [zeroDep, setZeroDep] = useState<'yes' | 'no' | 'unsure' | null>(null);
  const [premium, setPremium] = useState('');
  const [imt23, setImt23] = useState<'yes' | 'no' | 'unsure' | null>(null);

  // Step 4: result
  const [result, setResult] = useState<EngineResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [saveNow, setSaveNow] = useState(false); // the car was just chosen for saving, so save without asking again
  const [runOnResume, setRunOnResume] = useState(false);
  const resumed = useRef(false);

  const car = carId && carId !== 'other' ? vehicles.find((v) => v.id === carId) : undefined;
  const kind = car ? kindOf(car) : otherKind;
  const { noun, imt21: limited, deductibles, deductibleNote } = KINDS[kind];
  const body = bodyPick ?? (car ? bodyTypeOf(car) : BODIES[kind][0]);
  const parts = useMemo(() => partsFor(kind, body), [kind, body]);

  // Another type of vehicle has other parts and another usual deductible. Answers that still fit are kept.
  const fitTo = (nextKind: VehicleKind, nextBody: BodyType) => {
    const ids = new Set(partsFor(nextKind, nextBody).map((p) => p.id));
    setCosts((c) => Object.fromEntries(Object.entries(c).filter(([id]) => ids.has(id))));
    setDeductible((d) => (d === usualDeductible(kind) ? usualDeductible(nextKind) : d));
  };
  const pickKind = (next: VehicleKind) => {
    setOtherKind(next);
    setBodyPick(null);
    fitTo(next, BODIES[next][0]);
  };
  const pickBody = (next: BodyType) => {
    setBodyPick(next);
    fitTo(kind, next);
  };

  // Prefill from the active vehicle and from an extracted document (?from_extract=true&...).
  // Vehicles load asynchronously, so this has to run as an effect once they arrive.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    if (resumed.current) return;
    // A confirmation email can land on the home page instead, so a plain signed-in visit picks the answers up too, once.
    const plainVisit = !guest && params.size === 0;
    const draft = params.get('resume') || plainVisit ? readDraft() : null;
    if (draft) {
      resumed.current = true;
      if (plainVisit) clearDraft();
      setCarId('other');
      setOtherKind(draft.kind ?? 'car');
      setBodyPick(draft.body ?? null);
      setImt23(draft.imt23 ?? null);
      setOtherYear(draft.year);
      setIdv(draft.idv);
      setMode(draft.mode);
      setCosts(draft.costs);
      setTotal(draft.total);
      setMaterial(draft.material);
      setDocItems(draft.docItems);
      setNcb(draft.ncb);
      setDeductible(draft.deductible);
      setZeroDep(draft.zeroDep);
      setPremium(draft.premium);
      setStep(draft.step);
      setRunOnResume(draft.step === 3);
      return;
    }
    const qVehicle = params.get('vehicle_id');
    const initial = (qVehicle && vehicles.find((v) => v.id === qVehicle)) || selectedVehicle;
    if (initial && carId === null) {
      setCarId(initial.id);
      setDeductible(usualDeductible(kindOf(initial)));
      if (initial.idv) setIdv(String(initial.idv));
      if (initial.ncb_percentage != null && (NCB_STEPS as readonly number[]).includes(initial.ncb_percentage)) setNcb(initial.ncb_percentage);
      if (initial.has_zero_dep != null) setZeroDep(initial.has_zero_dep ? 'yes' : 'no');
      if (initial.od_premium) setPremium(String(initial.od_premium));
    }
    if (params.get('idv')) setIdv(params.get('idv')!);
    if (params.get('deductible')) setDeductible(params.get('deductible')!);
    const qNcb = params.get('ncb');
    if (qNcb && (NCB_STEPS as readonly number[]).includes(Number(qNcb))) setNcb(Number(qNcb));
    const handoff = params.get('from_extract') ? takeHandoff() : null;
    if (handoff) {
      setFromDocument(true);
      const hp = handoff.policy || {};
      if (hp.registrationNumber) {
        const match = vehicles.find((v) => v.registration_number.replace(/[\s-]/g, '') === hp.registrationNumber);
        if (match) {
          setCarId(match.id);
          setDeductible(usualDeductible(kindOf(match)));
        }
      }
      if (hp.idv) setIdv(String(hp.idv));
      if (hp.deductible) setDeductible(String(hp.deductible));
      if (hp.ncb !== undefined && (NCB_STEPS as readonly number[]).includes(hp.ncb)) setNcb(hp.ncb);
      if (handoff.items?.length) {
        setMode('parts');
        setGstAdded(!!handoff.gstAdded);
        setDocItems(handoff.items.map((i) => ({ ...i, cost: String(Math.round(i.cost)) })));
      } else if (handoff.total) {
        setMode('total');
        setTotal(String(Math.round(handoff.total)));
      }
    } else if (params.get('repair_cost')) {
      setMode('total');
      setTotal(params.get('repair_cost')!);
      const cat = params.get('part_category');
      if (cat === 'metal' || cat === 'plastic') setMaterial(cat);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, vehicles.length]);

  // Values read from an uploaded policy document. Only fields that were found are changed.
  const applyPolicy = (v: PolicyValues) => {
    if (v.idv) setIdv(String(Math.round(v.idv)));
    if (v.ncb !== undefined && (NCB_STEPS as readonly number[]).includes(v.ncb)) setNcb(v.ncb);
    if (v.deductible) setDeductible(String(Math.round(v.deductible)));
    if (v.premium) setPremium(String(Math.round(v.premium)));
    if (v.zeroDep !== undefined) setZeroDep(v.zeroDep ? 'yes' : 'no');
  };

  const vehicleAge = useMemo(() => {
    const year = car?.manufacture_year ?? (otherYear ? Number(otherYear) : NaN);
    return Number.isFinite(year) ? Math.max(0, CURRENT_YEAR - year) : NaN;
  }, [car, otherYear]);

  const items: RepairLine[] = useMemo(() => {
    if (mode === 'total') {
      return totalLines(kind, toNum(total), material);
    }
    return [
      ...docItems.map((d) => ({ category: d.category, cost: toNum(d.cost), imt21: needsImt23(kind, d) })),
      ...parts.filter((p) => costs[p.id] !== undefined).map((p) => ({ category: p.category as PartCategory, cost: toNum(costs[p.id]), imt21: p.imt21 })),
    ];
  }, [mode, total, material, costs, docItems, kind, parts]);

  const isUsual = deductibles.some((d) => deductible === String(d.value));
  const repairTotal = items.reduce((s, i) => s + i.cost, 0);
  const selectedParts = useMemo(() => new Set(Object.keys(costs)), [costs]);

  const policy: PolicyInputs = useMemo(
    () => ({
      vehicleAgeYears: vehicleAge,
      idv: toNum(idv),
      deductible: toNum(deductible),
      ncbPercentage: ncb ?? 0,
      zeroDep: zeroDep === 'yes',
      nextYearPremium: toNum(premium),
      kind,
      imt23: imt23 === 'yes',
    }),
    [vehicleAge, idv, deductible, ncb, zeroDep, premium, kind, imt23]
  );

  const stepError = (() => {
    if (step === 0) {
      if (!carId) return 'Choose your vehicle to continue.';
      if (!Number.isFinite(vehicleAge)) return `Enter the year your ${noun} was made.`;
      if (!car && (Number(otherYear) < OLDEST_YEAR || Number(otherYear) > CURRENT_YEAR)) return `Enter a year between ${OLDEST_YEAR} and ${CURRENT_YEAR}.`;
      if (toNum(idv) <= 0) return 'Enter your IDV (it’s on the first page of your policy).';
    }
    if (step === 1) {
      if (mode === 'parts' && selectedParts.size === 0 && docItems.length === 0) return 'Tap the parts that were damaged.';
      if (repairTotal <= 0) return 'Enter what the workshop quoted.';
      if (mode === 'parts' && items.some((i) => i.cost <= 0)) return 'Add a cost for each selected part (or remove it).';
    }
    if (step === 2) {
      if (ncb === null) return 'Choose your current No-Claim Bonus.';
      if (limited && imt23 === null) return 'Tell us whether you have IMT 23.';
      if (zeroDep === null) return 'Tell us whether you have zero-depreciation cover.';
      if (toNum(premium) <= 0) return 'Enter your renewal premium so we can work out the NCB cost.';
    }
    return null;
  })();

  const runEngine = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      // Let the "working it out" animation play briefly; the request runs in parallel.
      const [r] = await Promise.all([analyzeClaim(policy, items), new Promise((res) => setTimeout(res, reduce ? 0 : 900))]);
      setResult(r);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [policy, items, reduce]);

  // Runs once the restored answers are in place, so the result comes from them.
  useEffect(() => {
    if (!runOnResume) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setRunOnResume(false);
    runEngine();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [runOnResume, runEngine]);

  const signIn = () => {
    saveDraft({ step, year: otherYear, idv, mode, costs, total, material, docItems, ncb, deductible, zeroDep, premium, kind, body: bodyPick ?? undefined, imt23 });
    window.history.replaceState(null, '', RESUME_PATH); // so Back from sign-in returns to these answers
    router.push(SIGN_IN_TO_RESUME);
  };

  const go = (to: number) => {
    setSaveNow(false);
    setDir(to > step ? 1 : -1);
    setStep(to);
    if (to === 3) runEngine();
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  const assistantData = useMemo(
    () => (result ? { kind: 'claim-result' as const, result, policy, items, vehicleName: car ? `${car.make} ${car.model}` : undefined } : null),
    [result, policy, items, car]
  );
  useAssistantPageContext(assistantData);

  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 40 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -40 }),
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Header + progress */}
      <div className="mb-8 space-y-5">
        {step < 3 && (
          <div>
            <h1 className="font-display text-4xl font-bold leading-[0.95] tracking-[-0.01em] text-ink-950 sm:text-5xl">Claim it, or pay it yourself?</h1>
            {fromDocument && <p className="mt-3 text-sm font-semibold text-signal-700">Filled in from your document. Check each value.{gstAdded && ' Costs include GST.'}</p>}
          </div>
        )}
        {step === 3 && <h1 className="sr-only">Your answer</h1>}
        <ol className="flex items-center gap-2" aria-label="Progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
              <button
                type="button"
                disabled={i >= step || (step === 3 && loading)}
                onClick={() => go(i)}
                aria-current={i === step ? 'step' : undefined}
                className="group flex items-center gap-2"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-base font-bold transition-all duration-300 ${
                    i < step ? 'bg-ink-950 text-signal' : i === step ? 'bg-signal text-ink-950 ring-4 ring-signal/30' : 'bg-ink-50 text-ink-300'
                  }`}
                >
                  {i < step ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </span>
                <span className={`hidden whitespace-nowrap text-sm font-medium md:block ${i === step ? 'text-ink-950' : i < step ? 'text-ink-500 group-hover:text-ink-900' : 'text-ink-300'}`}>{label}</span>
              </button>
              {i < STEPS.length - 1 && (
                <span className="relative h-px flex-1 bg-ink-100">
                  <motion.span className="absolute inset-y-0 left-0 bg-ink-950" initial={false} animate={{ width: i < step ? '100%' : '0%' }} transition={{ duration: DUR.base, ease: EASE }} />
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="text-sm font-medium text-ink-500 sm:hidden">Step {step + 1} of 4 · {STEPS[step]}</p>
      </div>

      <AnimatePresence mode="wait" custom={dir}>
        <motion.div
          key={step}
          custom={dir}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: DUR.base, ease: EASE }}
        >
          {step === 0 && (
            <StepCard title={guest ? 'About your vehicle' : 'Which vehicle was damaged?'} subtitle={guest ? 'No account or number plate needed. Everything is worked out in your browser.' : 'We use its age to work out depreciation on parts.'}>
              {!guest && <div className="mb-6 grid gap-3 sm:grid-cols-2">
                {vehicles.map((v) => {
                  const on = carId === v.id;
                  return (
                    <motion.button
                      key={v.id}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        setCarId(v.id);
                        setSelectedVehicleId(v.id);
                        setBodyPick(null);
                        fitTo(kindOf(v), bodyTypeOf(v));
                        setIdv(v.idv ? String(v.idv) : '');
                        if (v.ncb_percentage != null && (NCB_STEPS as readonly number[]).includes(v.ncb_percentage)) setNcb(v.ncb_percentage);
                        if (v.has_zero_dep != null) setZeroDep(v.has_zero_dep ? 'yes' : 'no');
                        if (v.od_premium) setPremium(String(v.od_premium));
                      }}
                      className={`relative overflow-hidden rounded-xl border p-4 text-left transition duration-300 ${
                        on ? 'border-ink-950 bg-ink-950 text-white shadow-[0_20px_40px_-20px_rgba(19,27,51,0.6)]' : 'border-ink-100 bg-white hover:-translate-y-0.5 hover:border-ink-300'
                      }`}
                    >
                      <div className={`-mx-1 mb-3 rounded-2xl px-3 pt-2 ${on ? 'bg-white/[0.07]' : 'bg-paper'}`}>
                        <CarSilhouette vehicle={v} className="h-16 w-full" />
                      </div>
                      <span className="flex items-start gap-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{v.make} {v.model}</span>
                          <span className={`block text-xs ${on ? 'text-white/75' : 'text-ink-500'}`}>
                            {BODY_LABEL[bodyTypeOf(v)]} · {v.registration_number} · {v.manufacture_year}{v.is_demo ? ' · Demo' : ''}
                          </span>
                        </span>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${on ? 'bg-signal text-ink-950' : 'border border-ink-200'}`}>
                          {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </span>
                      </span>
                    </motion.button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setCarId('other');
                    setIdv('');
                    pickKind('car');
                  }}
                  className={`flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition ${
                    carId === 'other' ? 'border-ink-950 bg-ink-50' : 'border-ink-200 bg-white hover:border-ink-400'
                  }`}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink-50 text-ink-600"><Plus className="h-5 w-5" /></span>
                  <span>
                    <span className="block font-semibold text-ink-900">A different vehicle</span>
                    <span className="block text-xs text-ink-500">Add it only if you save</span>
                  </span>
                </button>
              </div>}

              {carId === 'other' && (
                <div className="mb-6 space-y-3">
                  <KindPicker value={kind} onChange={pickKind} />
                  {BODIES[kind].length > 1 && (
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which kind?">
                      {BODIES[kind].map((b) => (
                        <button key={b} type="button" aria-pressed={body === b} onClick={() => pickBody(b)} className={`rounded-md border px-3.5 py-2 text-sm font-medium transition-colors ${body === b ? 'border-ink-950 bg-ink-950 text-white' : 'border-ink-200 bg-white text-ink-800 hover:border-ink-400'}`}>
                          {BODY_LABEL[b]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {carId === 'other' && (
                  <Field label={`Year the ${noun} was made`} htmlFor="year" hint={`Insurers pay less for parts on an older ${noun}`}>
                    <input id="year" inputMode="numeric" className="vs-input" placeholder={`e.g. ${CURRENT_YEAR - 3}`} value={otherYear} onChange={(e) => setOtherYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
                  </Field>
                )}
                <Field label="IDV (Insured Declared Value)" htmlFor="idv" help={() => open('What is IDV?')} hint="On the first page of your policy">
                  <RupeeInput id="idv" value={idv} onChange={setIdv} placeholder="e.g. 6,50,000" />
                  {!guest && <PolicyAutofill compact onApply={applyPolicy} />}
                </Field>
              </div>
              {car?.is_demo && <p className="mt-4 text-xs text-ink-500">This is a demo vehicle with fictional policy details. Add your own for an estimate about you.</p>}
            </StepCard>
          )}

          {step === 1 && (
            <StepCard title="What got damaged?" subtitle="Tap each damaged part, then enter the cost from your workshop’s quote.">
              <div className="mb-6 inline-flex rounded-2xl bg-ink-50 p-1">
                {(['parts', 'total'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className="relative rounded-xl px-4 py-2 text-sm font-medium text-ink-700">
                    {mode === m && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-xl bg-white shadow-sm" transition={{ ...SPRING }} />}
                    <span className="relative">{m === 'parts' ? 'Part by part' : 'I only know the total'}</span>
                  </button>
                ))}
              </div>

              {mode === 'parts' ? (
                <div className={`grid gap-8 ${body === 'motorcycle' || body === 'scooter' ? '' : 'md:grid-cols-[260px_1fr]'}`}>
                  <CarDiagram
                    type={body}
                    parts={parts}
                    selected={selectedParts}
                    onToggle={(id) =>
                      setCosts((c) => {
                        const next = { ...c };
                        if (id in next) delete next[id];
                        else next[id] = '';
                        return next;
                      })
                    }
                  />
                  <div className="min-w-0 space-y-3">
                    {docItems.map((d, idx) => (
                      <div key={`doc-${idx}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-forest-200 bg-forest-50/50 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink-900">{d.label}</p>
                          <p className="text-xs text-forest-700">From your document · {d.category === 'labour' ? 'labour' : `${d.category} part`}{needsImt23(kind, d) ? ' · needs IMT 23' : ''}</p>
                        </div>
                        <div className="w-36"><RupeeInput value={d.cost} onChange={(v) => setDocItems((all) => all.map((x, k) => (k === idx ? { ...x, cost: v } : x)))} placeholder="Cost" compact /></div>
                        <button type="button" onClick={() => setDocItems((all) => all.filter((_, k) => k !== idx))} className="rounded-md p-1.5 text-ink-300 hover:bg-ink-50 hover:text-ink-700" aria-label={`Remove ${d.label}`}>
                          <X className="h-4 w-4" />
                        </button>
                        {limited && <Imt21Tick checked={needsImt23(kind, d)} onChange={(imt21) => setDocItems((all) => all.map((x, k) => (k === idx ? { ...x, imt21 } : x)))} />}
                      </div>
                    ))}
                    <AnimatePresence initial={false}>
                      {parts.filter((p) => selectedParts.has(p.id)).map((p) => (
                        <motion.div
                          key={p.id}
                          layout
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: DUR.base, ease: EASE }}
                          className="overflow-hidden"
                        >
                          <div className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-ink-900">{p.label}</p>
                              <p className="text-xs text-ink-500">{p.hint}{p.imt21 ? ' · needs IMT 23' : ''}</p>
                            </div>
                            <div className="w-36"><RupeeInput value={costs[p.id]} onChange={(v) => setCosts((c) => ({ ...c, [p.id]: v }))} placeholder="Cost" compact autoFocus /></div>
                            <button type="button" onClick={() => setCosts((c) => { const n = { ...c }; delete n[p.id]; return n; })} className="rounded-md p-1.5 text-ink-300 hover:bg-ink-50 hover:text-ink-700" aria-label={`Remove ${p.label}`}>
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                    {selectedParts.size === 0 && docItems.length === 0 && (
                      <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
                        <Wrench className="mb-2 h-6 w-6 text-ink-300" />
                        Tap the damaged parts on the drawing to add them here.
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {parts.filter((p) => p.x < 0 && !selectedParts.has(p.id)).map((p) => (
                        <button key={p.id} type="button" onClick={() => setCosts((c) => ({ ...c, [p.id]: '' }))} className="vs-chip hover:border-ink-300">
                          <Plus className="h-3.5 w-3.5" /> Add {p.label.toLowerCase()} charges
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <Field label="Total on the workshop quote" htmlFor="total">
                    <RupeeInput id="total" value={total} onChange={setTotal} placeholder="e.g. 42,500" />
                  </Field>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-ink-800">{limited ? 'What is most of the bill for?' : 'What was mostly replaced?'}</legend>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {materialChoices(kind).map(([v, l, h]) => (
                        <Choice key={v} on={material === v} onClick={() => setMaterial(v)} label={l} hint={h} />
                      ))}
                    </div>
                  </fieldset>
                  <p className="text-xs text-ink-500">Entering parts one by one gives a more accurate estimate, because insurers {limited ? 'leave out some parts and ' : ''}deduct different amounts for different materials.</p>
                </div>
              )}

              <div className="mt-6 flex flex-col gap-3 border-t border-ink-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink-600">Repair total: <span className="tabular text-lg font-semibold text-ink-900">{rupees(repairTotal)}</span></p>
                {!guest && (
                  <Link href="/decision/extract" className="inline-flex items-center gap-1.5 text-sm font-medium text-forest-700 hover:underline">
                    <FileUp className="h-4 w-4" /> Have the estimate as a PDF? Upload it
                  </Link>
                )}
              </div>
            </StepCard>
          )}

          {step === 2 && (
            <StepCard title="A few details from your policy" subtitle="You’ll find these on your policy schedule. If you’re unsure, pick the closest option.">
              <div className="space-y-7">
                {guest ? <SignInToUpload onSignIn={signIn}>Have your policy as a PDF or photo? Sign in and we’ll read these from it.</SignInToUpload> : <PolicyAutofill onApply={applyPolicy} />}
                <fieldset className="space-y-3">
                  <legend className="flex items-center gap-2 text-sm font-medium text-ink-800">
                    Your current No-Claim Bonus <HelpBtn onClick={() => open('How does No-Claim Bonus (NCB) work?')} />
                  </legend>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {NCB_STEPS.map((n, i) => (
                      <Choice key={n} on={ncb === n} onClick={() => setNcb(n)} label={`${n}%`} hint={i === 0 ? 'Claimed last year' : i === 5 ? '5+ yrs claim-free' : `${i} yr${i > 1 ? 's' : ''} claim-free`} />
                    ))}
                  </div>
                </fieldset>

                <fieldset className="space-y-3">
                  <legend className="flex items-center gap-2 text-sm font-medium text-ink-800">
                    Deductible (the part you always pay) <HelpBtn onClick={() => open('What is a deductible?')} />
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {deductibles.map((d) => (
                      <Choice key={d.value} on={deductible === String(d.value)} onClick={() => setDeductible(String(d.value))} label={rupees(d.value)} hint={d.hint} />
                    ))}
                    <div className={`rounded-2xl border p-2 ${isUsual ? 'border-ink-100' : 'border-ink-950'}`}>
                      <RupeeInput label="Deductible amount" value={isUsual ? '' : deductible} onChange={setDeductible} placeholder={deductibles.length ? 'Other amount' : 'Amount'} compact />
                    </div>
                  </div>
                  {kind !== 'car' && <p className="text-xs text-ink-500">{deductibleNote}</p>}
                </fieldset>

                {limited && (
                  <fieldset className="space-y-3">
                    <legend className="text-sm font-medium text-ink-800">Does your policy have the IMT 23 add-on?</legend>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <Choice on={imt23 === 'yes'} onClick={() => setImt23('yes')} label="Yes" hint="Listed on your schedule" />
                      <Choice on={imt23 === 'no'} onClick={() => setImt23('no')} label="No" />
                      <Choice on={imt23 === 'unsure'} onClick={() => setImt23('unsure')} label="Not sure" hint="We’ll assume no (the cautious estimate)" />
                    </div>
                    <p className="text-xs text-ink-500">Without it, a commercial policy leaves out lamps, tyres, mudguards, bumpers, bonnet, side parts and paint.</p>
                  </fieldset>
                )}

                <fieldset className="space-y-3">
                  <legend className="flex items-center gap-2 text-sm font-medium text-ink-800">
                    Do you have zero-depreciation cover? <HelpBtn onClick={() => open('What is zero depreciation cover?')} />
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Choice on={zeroDep === 'yes'} onClick={() => setZeroDep('yes')} label="Yes" hint="Also called “nil dep”" />
                    <Choice on={zeroDep === 'no'} onClick={() => setZeroDep('no')} label="No" />
                    <Choice on={zeroDep === 'unsure'} onClick={() => setZeroDep('unsure')} label="Not sure" hint="We’ll assume no (the cautious estimate)" />
                  </div>
                </fieldset>

                <Field label="Your renewal premium (own damage)" htmlFor="premium" help={() => open('What should I enter as next year’s premium?')} hint="Used to work out how much your No-Claim Bonus is worth">
                  <RupeeInput id="premium" value={premium} onChange={setPremium} placeholder="e.g. 14,000" />
                </Field>
              </div>
            </StepCard>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {loading && <Working vehicle={car} type={body} noun={noun} />}
              {error != null && !loading && <ApiErrorNotice error={error} onRetry={runEngine} />}
              {result && !loading && (
                <>
                  <ResultView result={result} policy={policy} items={items} />
                  {car ? (
                    <LedgerCommitPanel
                      autoSave={saveNow}
                      onSaved={clearDraft}
                      buildPayload={() => ({
                        vehicle_id: car.id,
                        policy_id: car.policy_number || undefined,
                        estimated_repair_cost: result.total_estimate,
                        status: 'DRAFT',
                        calculated_payout: result.estimated_payout,
                        immediate_out_of_pocket: result.immediate_out_of_pocket,
                        future_ncb_impact: result.future_ncb_impact,
                        recommendation: overallRecommendation(result),
                        calculation_rule_version: result.rule_version,
                      })}
                    />
                  ) : guest ? (
                    <SignInToSave onSignIn={signIn} />
                  ) : (
                    <ChooseCarToSave
                      kind={kind}
                      year={Number(otherYear)}
                      details={{ idv: policy.idv, ncb_percentage: policy.ncbPercentage, has_zero_dep: zeroDep === 'unsure' ? undefined : policy.zeroDep, od_premium: policy.nextYearPremium }}
                      onChosen={(v) => {
                        setSaveNow(true);
                        setBodyPick(body); // keep the parts already priced
                        setCarId(v.id);
                      }}
                    />
                  )}
                </>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className={`sticky ${guest ? 'bottom-3' : 'bottom-[84px]'} z-10 -mx-4 mt-8 rounded-2xl border border-ink-100 bg-white/90 px-4 py-3 backdrop-blur lg:bottom-0 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none`}>
        <div className="flex items-center justify-between gap-3">
          {step > 0 ? (
            <button type="button" onClick={() => go(step - 1)} className="vs-btn-secondary">
              <ArrowLeft className="h-4 w-4" /> {step === 3 ? 'Change answers' : 'Back'}
            </button>
          ) : <span />}
          {step < 3 && (
            <div className="flex items-center gap-3">
              <AnimatePresence>
                {stepError && (
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="hidden text-right text-sm text-ink-500 md:block">
                    {stepError}
                  </motion.p>
                )}
              </AnimatePresence>
              <button type="button" disabled={!!stepError} onClick={() => go(step + 1)} className="vs-btn-primary" title={stepError || undefined}>
                {step === 2 ? 'Show my answer' : 'Continue'} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        {stepError && step < 3 && <p className="mt-2 text-sm text-ink-500 md:hidden">{stepError}</p>}
      </div>
    </div>
  );
}

function StepCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-ink-100 bg-white p-6 shadow-[0_1px_2px_rgba(19,27,51,0.04),0_24px_48px_-28px_rgba(19,27,51,0.18)] sm:p-8">
      <h2 className="font-display text-2xl font-bold tracking-tight text-ink-950">{title}</h2>
      <p className="mt-1 text-sm text-ink-500">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Field({ label, htmlFor, hint, help, children }: { label: string; htmlFor: string; hint?: string; help?: () => void; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-center gap-2 text-sm font-medium text-ink-800">
        {label} {help && <HelpBtn onClick={help} />}
      </label>
      {children}
      {hint && <p className="text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

function HelpBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md text-ink-400 transition hover:text-forest-600" aria-label="Explain this">
      <HelpCircle className="h-4 w-4" />
    </button>
  );
}

function Choice({ on, onClick, label, hint }: { on: boolean; onClick: () => void; label: string; hint?: string }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      aria-pressed={on}
      className={`relative rounded-2xl border px-3 py-3 text-left transition duration-300 ${on ? 'border-ink-950 bg-ink-950 text-white shadow-[0_12px_24px_-14px_rgba(19,27,51,0.7)]' : 'border-ink-100 bg-white text-ink-900 hover:-translate-y-0.5 hover:border-ink-300'}`}
    >
      {on && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-signal" />}
      <span className="block text-sm font-semibold">{label}</span>
      {hint && <span className={`mt-0.5 block text-[11px] leading-snug ${on ? 'text-white/75' : 'text-ink-500'}`}>{hint}</span>}
    </motion.button>
  );
}

function RupeeInput({ id, value, onChange, placeholder, compact, autoFocus, label }: { id?: string; label?: string; value: string; onChange: (v: string) => void; placeholder?: string; compact?: boolean; autoFocus?: boolean }) {
  const display = value ? new Intl.NumberFormat('en-IN').format(toNum(value)) : '';
  const ref = React.useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  return (
    <div className="relative">
      <span className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-400 ${compact ? 'text-sm' : ''}`}>₹</span>
      <input
        ref={ref}
        id={id}
        aria-label={label}
        inputMode="numeric"
        value={display}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
        className={`vs-input tabular pl-8 ${compact ? 'py-2 text-sm' : ''}`}
      />
    </div>
  );
}

function Working({ vehicle, type, noun }: { vehicle?: Vehicle; type: BodyType; noun: string }) {
  const reduce = useReducedMotion();
  const lines = ['Adding up your repair bill', `Applying depreciation for your ${noun}’s age`, 'Taking off your deductible', 'Comparing with your No-Claim Bonus'];
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, lines.length - 1)), 220);
    return () => clearInterval(t);
  }, [lines.length]);
  return (
    <div className="relative flex flex-col items-center gap-6 overflow-hidden rounded-2xl bg-ink-950 p-10 text-center text-white" role="status">
      <div className="relative w-full max-w-sm">
        <CarSilhouette vehicle={vehicle} type={type} variant="line" className="w-full" />
        {!reduce && (
          <motion.span
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-signal"
            initial={{ left: '0%' }}
            animate={{ left: ['0%', '100%'] }}
            transition={{ duration: 0.9, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
          />
        )}
      </div>
      <ul className="space-y-2">
        {lines.map((l, idx) => (
          <motion.li key={l} initial={{ opacity: 0, y: 6 }} animate={{ opacity: idx <= i ? 1 : 0.25, y: 0 }} className="flex items-center justify-center gap-2 tabular text-[13px] text-white/80">
            <Check className={`h-4 w-4 ${idx < i ? 'text-signal' : 'text-white/20'}`} /> {l}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
