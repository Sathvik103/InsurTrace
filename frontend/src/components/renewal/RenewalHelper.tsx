'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Bus, CalendarPlus, Car, CarTaxiFront, Motorbike, Truck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useVehicle, type Vehicle } from '@/context/VehicleContext';
import { Disclosure, DisclosureGroup } from '@/components/common/Disclosure';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { NCB_STEPS, rupees } from '@/lib/claimCheck';
import { BRAND } from '@/lib/brand';
import {
  ADD_ONS, checkBonus, daysLeft, EXAMPLES, kindOf, KINDS, ownDamage, planRenewal, renewalReminder, scaleLines, TYPICAL_REPAIR,
  type AddOnId, type AddOnResult, type BonusCheck, type RenewalLine, type RenewalPlan, type VehicleKind,
} from '@/lib/renewal';
import { CoverCycle } from './CoverCycle';
import { Choice, MoneyField } from './fields';
import { RareEvents } from './RareEvents';

const ICONS: Record<VehicleKind, typeof Car> = { car: Car, bike: Motorbike, taxi: CarTaxiFront, goods: Truck, passenger: Bus };
const KIND_IDS = Object.keys(KINDS) as VehicleKind[];
const bonusOptions = NCB_STEPS.map((n) => ({ value: n as number, label: `${n}%` }));

interface FormState {
  kind: VehicleKind;
  example: boolean;
  ageYears: number;
  idv: number;
  deductible: number;
  premium: number;
  current: number;
  claimed: boolean;
  wasProtected: boolean;
  quoted: number | null;
  policyEnds: string;
  lines: RenewalLine[];
  everyYears: number;
  prices: Partial<Record<AddOnId, number>>;
}

function exampleFor(kind: VehicleKind): FormState {
  return { ...EXAMPLES[kind], kind, example: true, deductible: KINDS[kind].deductible ?? 0, claimed: false, wasProtected: false, policyEnds: '', lines: TYPICAL_REPAIR[kind], everyYears: 3 };
}

function fromVehicle(v: Vehicle): FormState {
  const kind = kindOf(v.usage_type);
  return {
    ...exampleFor(kind),
    example: false,
    ageYears: Math.max(0, new Date().getFullYear() - v.manufacture_year),
    idv: v.idv ?? 0,
    premium: v.od_premium ?? 0,
    current: v.ncb_percentage ?? 0,
    quoted: null,
    policyEnds: v.policy_expiry?.slice(0, 10) ?? '',
    prices: {},
  };
}

/** Opens with an example, or with a saved vehicle when one is named in the address or picked. */
export function RenewalHelper() {
  const params = useSearchParams();
  const { status } = useAuth();
  const { vehicles } = useVehicle();
  const [picked, setPicked] = useState<string | null>(null);
  const mine = status === 'authenticated' ? vehicles : [];
  const chosen = mine.find((v) => v.id === (picked ?? params.get('vehicle_id')));

  return (
    <div className="space-y-6">
      {mine.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
          <label htmlFor="renewal-vehicle" className="text-sm font-medium text-ink-800">Start from a saved vehicle</label>
          <select id="renewal-vehicle" value={chosen?.id ?? ''} onChange={(e) => setPicked(e.target.value)} className="vs-input py-2.5 sm:max-w-xs">
            <option value="">Example figures</option>
            {mine.map((v) => <option key={v.id} value={v.id}>{v.make} {v.model} · {v.registration_number}</option>)}
          </select>
        </div>
      )}
      <Check key={chosen?.id ?? 'example'} initial={chosen ? fromVehicle(chosen) : exampleFor('car')} />
    </div>
  );
}

function Check({ initial }: { initial: FormState }) {
  const [f, setF] = useState(initial);
  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch, example: false }));
  const info = KINDS[f.kind];

  // Until something is typed, each vehicle type shows its own example.
  const pickKind = (kind: VehicleKind) =>
    setF((s) => (s.example ? exampleFor(kind) : { ...s, kind, deductible: KINDS[kind].deductible ?? 0, lines: TYPICAL_REPAIR[kind], prices: {} }));

  const bonus = checkBonus(f);
  const input = { ...f, bonus: bonus.due };
  const plan = planRenewal(input);
  const ready = f.idv > 0 && f.premium > 0 && plan.bill > 0;

  return (
    <>
      <section id="check" aria-labelledby="check-title" className="vs-surface scroll-mt-24 p-5 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="check-title" className="font-display text-3xl font-bold text-ink-950">Your vehicle and quote</h2>
          <p className="text-sm text-ink-500">{f.example ? 'Example figures. Type over them with yours.' : 'Worked out on your device. Nothing is sent.'}</p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Vehicle type">
          {KIND_IDS.map((k) => {
            const Icon = ICONS[k];
            const on = f.kind === k;
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => pickKind(k)} className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${on ? 'border-ink-950 bg-ink-950 text-white' : 'border-ink-200 bg-white text-ink-900 hover:border-ink-400'}`}>
                <Icon className="h-6 w-6 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-tight">{KINDS[k].label}</span>
                  <span className={`block text-xs ${on ? 'text-white/80' : 'text-ink-500'}`}>{KINDS[k].hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-7 grid gap-x-6 gap-y-6 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="renewal-age" className="text-sm font-medium text-ink-800">Age in years</label>
            <input id="renewal-age" type="number" min={0} max={30} step={1} inputMode="numeric" value={f.ageYears} onChange={(e) => set({ ageYears: Math.min(30, Math.max(0, Number(e.target.value))) })} className="vs-input tabular mt-1.5 py-2.5" />
          </div>
          <MoneyField label="Insured value (IDV)" value={f.idv} onChange={(idv) => set({ idv })} />
          <MoneyField label="Own-damage premium" value={f.premium} onChange={(premium) => set({ premium })} hint="For the year, before the bonus is taken off." />
          <MoneyField label="Deductible" value={f.deductible} onChange={(deductible) => set({ deductible })} hint={info.deductibleNote} />
        </div>

        <div className="mt-6 grid gap-x-6 gap-y-6 md:grid-cols-2">
          <Choice label="No-Claim Bonus on your current policy" value={f.current} options={bonusOptions} onChange={(current) => set({ current })} />
          <Choice<number | null> label="Bonus on the renewal quote" value={f.quoted} options={[...bonusOptions, { value: null, label: 'Not sure' }]} onChange={(quoted) => set({ quoted })} />
          <div className="space-y-6">
            <Choice label="Did you claim for your own vehicle’s damage this year?" value={f.claimed} options={[{ value: false, label: 'No' }, { value: true, label: 'Yes' }]} onChange={(claimed) => set({ claimed })} />
            {f.claimed && <Choice label="Did that policy have bonus protection?" value={f.wasProtected} options={[{ value: false, label: 'No' }, { value: true, label: 'Yes' }]} onChange={(wasProtected) => set({ wasProtected })} />}
          </div>
          <PolicyEnd value={f.policyEnds} noun={info.noun} onChange={(policyEnds) => set({ policyEnds })} />
        </div>
      </section>

      <Answer plan={plan} every={f.everyYears} ready={ready} noun={info.noun} example={f.example} />

      <section aria-labelledby="addons-title" className="vs-surface overflow-hidden">
        <div className="p-5 pb-4 sm:p-8 sm:pb-5">
          <h2 id="addons-title" className="font-display text-3xl font-bold text-ink-950">Each add-on on the quote</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-600">Enter each yearly price, with GST. Leave one blank to see the most it would be worth paying.</p>
          <div className="mt-5 grid gap-6 md:grid-cols-[14rem_1fr]">
            <MoneyField label="A repair you might face" value={plan.bill} onChange={(total) => set({ lines: scaleLines(f.lines, total, TYPICAL_REPAIR[f.kind]) })} />
            <Choice label="How often would that happen?" value={f.everyYears} options={[1, 2, 3, 5, 10].map((n) => ({ value: n, label: n === 1 ? 'Every year' : `Every ${n} years` }))} onChange={(everyYears) => set({ everyYears })} />
          </div>
        </div>
        <ul className="divide-y divide-ink-100 border-t border-ink-100">
          {plan.addOns.map((a) => (
            <AddOnRow key={a.id} result={a} ready={ready} price={f.prices[a.id] ?? 0} onPrice={(n) => set({ prices: { ...f.prices, [a.id]: n } })} />
          ))}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <BonusPanel check={bonus} premium={f.premium} />
        <OwnDamagePanel input={input} ready={ready} noun={info.noun} />
      </div>

      <DisclosureGroup>
        <Disclosure title="Change the parts in that repair" value={rupees(plan.bill)}>
          <p className="max-w-2xl text-sm text-ink-600">This mix is our guess at a common front-end knock. Replace it with a real quote if you have one.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {f.lines.map((l) => (
              <MoneyField key={l.id} label={l.label} value={l.cost} hint={info.imt21 && l.imt23 ? 'Only covered with IMT 23.' : undefined} onChange={(cost) => set({ lines: f.lines.map((x) => (x.id === l.id ? { ...x, cost } : x)) })} />
            ))}
          </div>
        </Disclosure>
        <Disclosure title="Engine, breakdown and total-loss add-ons">
          <RareEvents noun={info.noun} />
        </Disclosure>
        <Disclosure title="How we work this out">
          <ul className="max-w-3xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-700">
            <li>For each add-on we compare your cheapest option with it and without it: claiming, or paying for the repair yourself. An add-on saves nothing if you would still be better off not claiming.</li>
            <li>Part prices are cut for age using the standard schedule: 50% for plastic and rubber, nothing for glass, and more each year for metal. The same schedule appears in the car, two-wheeler and commercial policy wordings we read.</li>
            <li>A claim costs you the bonus for up to three renewals. We assume a steady premium and no other claims.</li>
            {info.imt21 && <li>With IMT 23, the listed parts are cut for age and then you pay half of what is left. Without it they are not covered unless the vehicle is a total loss.</li>}
            <li>The recommendation is the combination with the lowest yearly cost, out of the add-ons you gave a price for.</li>
            <li>We don’t name, rank or sell policies, and we earn nothing from insurers. Your policy wording decides what is covered.</li>
          </ul>
        </Disclosure>
      </DisclosureGroup>

      <CoverCycle kind={f.kind} />
    </>
  );
}

function list(ids: AddOnId[]) {
  const names = ids.map((id) => (id === 'imt23' ? ADD_ONS[id].label : ADD_ONS[id].label.toLowerCase().replace('no-claim bonus', 'bonus')));
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function Answer({ plan, every, ready, noun, example }: { plan: RenewalPlan; every: number; ready: boolean; noun: string; example: boolean }) {
  const priced = plan.addOns.some((a) => a.price !== undefined);
  const often = every === 1 ? 'every year' : `every ${every} years`;
  const title = !ready ? 'Fill in the figures above.' : !priced ? 'Now add the add-on prices.' : plan.mix.length ? `Take ${list(plan.mix)}.` : 'Skip these add-ons.';
  const body = !ready
    ? 'We need the insured value, the own-damage premium and a repair amount.'
    : !priced
      ? 'Until then, the list below shows the most each one is worth paying for.'
      : plan.mix.length
        ? `That costs ${rupees(plan.mixPrice)} a year and saves about ${rupees(plan.yearlyBasic - plan.yearlyMix + plan.mixPrice)} a year, if your ${noun} needs a ${rupees(plan.bill)} repair ${often}.`
        : `With a ${rupees(plan.bill)} repair ${often}, none of them saves you more than it costs.`;
  return (
    <section aria-live="polite" className="rounded-2xl bg-ink-950 p-6 text-white sm:p-8">
      <h2 className="font-display text-4xl font-bold leading-none sm:text-5xl">{title}</h2>
      <p className="mt-3 max-w-2xl text-white/80">{body}</p>
      {ready && (
        <dl className="mt-7 grid gap-5 border-t border-white/15 pt-6 sm:grid-cols-2">
          <Cost label="That repair costs you, with no add-ons" value={plan.basic.cost} claim={plan.basic.claim} lost={plan.basic.bonusLost} />
          {plan.mix.length > 0 && <Cost label="With the ones we picked" value={plan.withMix.cost} claim={plan.withMix.claim} lost={plan.withMix.bonusLost} accent />}
        </dl>
      )}
      <p className="mt-6 text-xs text-white/70">{example ? 'Based on the example figures, not your quote. ' : ''}An estimate, not advice on a particular policy.</p>
    </section>
  );
}

function Cost({ label, value, claim, lost, accent = false }: { label: string; value: number; claim: boolean; lost: number; accent?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-white/80">{label}</dt>
      <dd className={`font-display text-4xl font-bold ${accent ? 'text-signal' : ''}`}><AnimatedNumber value={value} /></dd>
      <dd className="mt-1 text-sm text-white/80">{!claim ? 'Cheaper to pay for it yourself than to claim.' : lost >= 1 ? `By claiming, including ${rupees(lost)} of lost bonus.` : 'By claiming, with no bonus lost.'}</dd>
    </div>
  );
}

function AddOnRow({ result: a, price, onPrice, ready }: { result: AddOnResult; price: number; onPrice: (n: number) => void; ready: boolean }) {
  const info = ADD_ONS[a.id];
  const years = a.breakEvenYears;
  const line = !ready
    ? ''
    : a.saves < 1
      ? 'Saves nothing on this repair by itself.'
      : `Saves ${rupees(a.saves)} on this repair, so it’s worth up to ${rupees(a.worthPerYear)} a year.${years === null ? '' : years < 1 ? ' At this price it costs more than one repair a year would save.' : years < 2 ? ' At this price it only pays off if this happens about every year.' : ` At this price it pays off with a repair like this at least every ${Math.floor(years)} years.`}`;
  return (
    <li className="grid gap-4 p-5 sm:px-8 md:grid-cols-[1fr_11rem_6rem] md:items-center">
      <div>
        <h3 className="font-semibold text-ink-950">{info.label}</h3>
        <p className="mt-0.5 text-sm text-ink-600">{info.what} {info.check}</p>
        {line && <p className="tabular mt-1.5 text-sm font-medium text-ink-900">{line}</p>}
        {ready && a.verdict === 'take' && a.price! > a.worthPerYear && <p className="mt-1 text-sm text-ink-600">Pays off here because it works together with the others.</p>}
      </div>
      <MoneyField label={`${info.label}: price per year`} hideLabel value={price} onChange={onPrice} />
      <p className={`justify-self-start rounded-md px-3 py-1.5 text-sm font-semibold md:justify-self-end ${ready && a.verdict === 'take' ? 'bg-forest-600 text-white' : ready && a.verdict === 'skip' ? 'bg-ink-100 text-ink-900' : 'text-ink-500'}`}>
        {!ready || a.verdict === 'unpriced' ? 'No price' : a.verdict === 'take' ? 'Take it' : 'Skip it'}
      </p>
    </li>
  );
}

const WHY: Record<BonusCheck['why'], string> = {
  earned: 'You made no claim, so it moves up a step, to a maximum of 50%.',
  claimed: 'A claim takes it back to zero.',
  protected: 'You claimed, but your bonus protection keeps it where it was. That usually means renewing with the same insurer.',
  lapsed: 'Your policy ended more than 90 days ago, so the bonus is lost.',
};

function BonusPanel({ check, premium }: { check: BonusCheck; premium: number }) {
  const title = { unknown: `Your bonus should be ${check.due}%.`, match: 'The bonus is right.', short: 'Your bonus looks too low.', over: 'The bonus looks too high.' }[check.status];
  return (
    <section aria-label="Bonus check" className="vs-surface p-5 sm:p-8">
      <h2 className="font-display text-3xl font-bold text-ink-950">{title}</h2>
      <p className="mt-2 text-ink-700">{check.status === 'unknown' ? '' : `It should be ${check.due}%. `}{WHY[check.why]}</p>
      {check.status === 'short' && <p className="mt-3 rounded-lg bg-loss-soft px-4 py-3 text-sm font-medium text-ink-900">You’d overpay by about {rupees(check.rupees)}. Ask for the {check.due}% before you pay.</p>}
      {check.status === 'over' && <p className="mt-3 rounded-lg bg-loss-soft px-4 py-3 text-sm font-medium text-ink-900">Get it corrected, even though it costs you {rupees(check.rupees)} more. An insurer can cut or refuse a later claim over a bonus you hadn’t earned.</p>}
      {(check.status === 'match' || check.status === 'unknown') && premium > 0 && check.due > 0 && <p className="mt-3 text-sm text-ink-600">It takes {rupees((premium * check.due) / 100)} off your own-damage premium.</p>}
    </section>
  );
}

function OwnDamagePanel({ input, ready, noun }: { input: Parameters<typeof ownDamage>[0]; ready: boolean; noun: string }) {
  const od = ownDamage(input);
  return (
    <section aria-label="Is own-damage cover worth it" className="vs-surface p-5 sm:p-8">
      <h2 className="font-display text-3xl font-bold text-ink-950">Is own-damage cover worth it?</h2>
      {!ready || od.years === null ? (
        <p className="mt-2 text-ink-700">Add the insured value and premium to see this.</p>
      ) : (
        <>
          <p className="mt-2 text-ink-700">
            You’d pay <strong className="tabular text-ink-950">{rupees(od.premium)}</strong> a year. If the {noun} is stolen or written off, the most you’d get is <strong className="tabular text-ink-950">{rupees(od.most)}</strong>.{' '}
            {od.years < 1 ? 'The cover costs more than it could ever pay.' : `That equals ${Math.floor(od.years)} ${Math.floor(od.years) === 1 ? 'year' : 'years'} of premium.`}
          </p>
          <p className="mt-3 text-sm text-ink-600">Dropping it only makes sense if you could afford to replace the {noun} yourself. Third-party cover stays compulsory, and a lender may require own-damage cover.</p>
        </>
      )}
    </section>
  );
}

function PolicyEnd({ value, noun, onChange }: { value: string; noun: string; onChange: (v: string) => void }) {
  const left = daysLeft(value);
  const download = () => {
    const ics = renewalReminder(value, noun, `${BRAND.siteUrl}/renewal`);
    if (!ics) return;
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'renewal-reminder.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div>
      <label htmlFor="renewal-ends" className="text-sm font-medium text-ink-800">When does your policy end? (optional)</label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input id="renewal-ends" type="date" value={value} onChange={(e) => onChange(e.target.value)} className="vs-input w-auto py-2.5" />
        {left !== null && left > 30 && (
          <button type="button" onClick={download} className="vs-btn-secondary py-2.5"><CalendarPlus className="h-4 w-4" aria-hidden="true" /> Add a reminder</button>
        )}
      </div>
      {left !== null && (
        <p className={`mt-1.5 text-xs leading-relaxed ${left < 0 ? 'font-medium text-loss' : 'text-ink-500'}`}>
          {left > 30
            ? `${left} days left. The reminder goes in your own calendar, 30 days before.`
            : left >= 0
              ? `${left === 0 ? 'It ends today' : left === 1 ? '1 day left' : `${left} days left`}. Renew before it ends so you’re never uninsured.`
              : left >= -90
                ? `It ended ${left === -1 ? 'yesterday' : `${-left} days ago`}. Don’t drive until you renew. ${left === -90 ? 'Today is the last day' : `You have ${90 + left} ${90 + left === 1 ? 'day' : 'days'} left`} to keep your bonus.`
                : 'It ended more than 90 days ago. Don’t drive until you renew.'}
        </p>
      )}
    </div>
  );
}

export function RenewalLinks() {
  return (
    <Link href="/learn/which-add-ons" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline">
      What each add-on means <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}
