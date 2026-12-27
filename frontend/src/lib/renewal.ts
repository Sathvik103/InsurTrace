/**
 * The renewal helper: is each add-on on a renewal quote worth its price, was the
 * No-Claim Bonus applied properly, and is own-damage cover still worth buying?
 *
 * Money figures come from the claim engine (lib/engine.ts). The one rule added here
 * is IMT 23, for commercial vehicles; see `settle`. It names no insurer or product
 * and ranks none: it only checks the prices the user typed in.
 */

import { calculateDecision, lineDepreciation, nextNcb, RULE_VERSION } from '@/lib/engine';

export type VehicleKind = 'car' | 'bike' | 'taxi' | 'goods' | 'passenger';

export interface KindInfo {
  label: string;
  hint: string;
  /** What to call it in a sentence: "your bike". */
  noun: string;
  /** The usual compulsory deductible. Undefined where we have no source we could read. */
  deductible?: number;
  deductibleNote: string;
  /** Lamps, tyres, bumpers and paint are left out unless IMT 23 is bought (IMT 21). */
  imt21: boolean;
}

/**
 * IMT 21 applies to "all Commercial Vehicles excluding taxis and motorized two
 * wheelers carrying passengers for hire or reward".
 */
export const KINDS: Record<VehicleKind, KindInfo> = {
  car: { label: 'Car', hint: 'Private use', noun: 'car', deductible: 1000, deductibleNote: 'Usually ₹1,000, or ₹2,000 for engines above 1,500cc.', imt21: false },
  bike: { label: 'Bike or scooter', hint: 'Private use', noun: 'two-wheeler', deductible: 100, deductibleNote: 'Usually ₹100 for a two-wheeler.', imt21: false },
  taxi: { label: 'Taxi', hint: 'Car or bike for hire', noun: 'taxi', deductibleNote: 'Printed on your policy schedule. Counted as ₹0 until you enter it.', imt21: false },
  goods: { label: 'Goods vehicle', hint: 'Pickup, tempo, truck', noun: 'vehicle', deductible: 500, deductibleNote: 'Often ₹500 up to 7.5 tonnes and more above that. Check your schedule.', imt21: true },
  passenger: { label: 'Auto or bus', hint: 'Carries passengers', noun: 'vehicle', deductibleNote: 'Printed on your policy schedule. Counted as ₹0 until you enter it.', imt21: true },
};

export interface RenewalLine {
  id: string;
  label: string;
  category: 'metal' | 'plastic' | 'glass' | 'labour' | 'consumables';
  cost: number;
  /** On the IMT 21 list, so unpaid on goods vehicles, autos and buses without IMT 23. */
  imt23?: boolean;
}

/** Our own guess at a common front-end knock for each kind of vehicle. Users can change every line. */
export const TYPICAL_REPAIR: Record<VehicleKind, RenewalLine[]> = {
  car: [
    { id: 'plastic', label: 'Bumper and lights', category: 'plastic', cost: 14000 },
    { id: 'metal', label: 'Metal panels', category: 'metal', cost: 9000 },
    { id: 'labour', label: 'Labour and paint', category: 'labour', cost: 8000 },
    { id: 'consumables', label: 'Oils, clips, fasteners', category: 'consumables', cost: 1000 },
  ],
  bike: [
    { id: 'plastic', label: 'Body panels and lights', category: 'plastic', cost: 3200 },
    { id: 'metal', label: 'Handlebar, fork, metal parts', category: 'metal', cost: 2400 },
    { id: 'labour', label: 'Labour and paint', category: 'labour', cost: 1200 },
    { id: 'consumables', label: 'Oils, clips, fasteners', category: 'consumables', cost: 200 },
  ],
  taxi: [
    { id: 'plastic', label: 'Bumper and lights', category: 'plastic', cost: 12000 },
    { id: 'metal', label: 'Metal panels', category: 'metal', cost: 8000 },
    { id: 'labour', label: 'Labour and paint', category: 'labour', cost: 7000 },
    { id: 'consumables', label: 'Oils, clips, fasteners', category: 'consumables', cost: 1000 },
  ],
  goods: [
    { id: 'metal', label: 'Cabin and chassis parts', category: 'metal', cost: 12000 },
    { id: 'body', label: 'Bumper, bonnet, side parts', category: 'metal', cost: 11000, imt23: true },
    { id: 'lamps', label: 'Lamps, tyres, mudguards', category: 'plastic', cost: 7000, imt23: true },
    { id: 'paint', label: 'Paint', category: 'labour', cost: 5000, imt23: true },
    { id: 'labour', label: 'Other labour', category: 'labour', cost: 7000 },
    { id: 'consumables', label: 'Oils, clips, fasteners', category: 'consumables', cost: 1000 },
  ],
  passenger: [
    { id: 'metal', label: 'Frame and cabin parts', category: 'metal', cost: 7000 },
    { id: 'body', label: 'Bumper, bonnet, side parts', category: 'metal', cost: 6000, imt23: true },
    { id: 'lamps', label: 'Lamps, tyres, mudguards', category: 'plastic', cost: 4000, imt23: true },
    { id: 'paint', label: 'Paint', category: 'labour', cost: 3000, imt23: true },
    { id: 'labour', label: 'Other labour', category: 'labour', cost: 4000 },
    { id: 'consumables', label: 'Oils, clips, fasteners', category: 'consumables', cost: 500 },
  ],
};

export const billOf = (lines: RenewalLine[]) => lines.reduce((s, l) => s + l.cost, 0);

/** Same parts in the same proportions, adding up to a new total in whole rupees. */
export function scaleLines(lines: RenewalLine[], total: number, shape: RenewalLine[] = lines): RenewalLine[] {
  const base = billOf(lines) > 0 ? lines : shape;
  const from = billOf(base);
  if (from <= 0) return lines;
  const out = base.map((l) => ({ ...l, cost: Math.floor((l.cost * total) / from) }));
  const biggest = out.reduce((a, b) => (b.cost > a.cost ? b : a));
  biggest.cost += total - billOf(out);
  return out;
}

export type AddOnId = 'zeroDep' | 'ncbProtect' | 'consumables' | 'imt23';
export type Cover = Partial<Record<AddOnId, boolean>>;

export const ADD_ONS: Record<AddOnId, { label: string; what: string; check: string }> = {
  zeroDep: {
    label: 'Zero depreciation',
    what: 'Pays for new parts without cutting their price for age.',
    check: 'Ask how many claims a year it covers, and up to what vehicle age.',
  },
  ncbProtect: {
    label: 'No-Claim Bonus protection',
    what: 'Keeps your bonus after a claim.',
    check: 'It often covers one or two claims a year, and only if you renew with the same insurer.',
  },
  consumables: {
    label: 'Consumables cover',
    what: 'Pays for oils, clips, nuts and bolts used in the repair.',
    check: 'Small sums on most repairs.',
  },
  imt23: {
    label: 'IMT 23',
    what: 'Adds lamps, tyres, mudguards, bumpers, bonnet, side parts and paint, which a commercial policy leaves out.',
    check: 'The standard version pays half of the assessed cost of these parts. Some insurers sell a fuller version.',
  },
};

export const addOnsFor = (kind: VehicleKind): AddOnId[] => (KINDS[kind].imt21 ? ['imt23', 'zeroDep', 'ncbProtect', 'consumables'] : ['zeroDep', 'ncbProtect', 'consumables']);

export interface RenewalInput {
  kind: VehicleKind;
  ageYears: number;
  idv: number;
  deductible: number;
  /** Own-damage premium before the bonus is taken off. */
  premium: number;
  /** The bonus the renewed policy should carry, from `checkBonus`. */
  bonus: number;
  lines: RenewalLine[];
  /** One repair like this every so many years. */
  everyYears: number;
  /** Yearly price of each add-on on the quote. Leave out the ones not quoted. */
  prices: Partial<Record<AddOnId, number>>;
}

/** What the insurer would pay towards the repair with this cover. */
export function settle(q: Pick<RenewalInput, 'kind' | 'ageYears' | 'idv' | 'deductible' | 'lines'>, cover: Cover): number {
  const gated = (l: RenewalLine) => KINDS[q.kind].imt21 && !!l.imt23;
  const r = calculateDecision({
    vehicle: { age_years: q.ageYears },
    policy: { idv: q.idv, deductible: q.deductible, ncb_percentage: 0, zero_depreciation_addon: !!cover.zeroDep, rule_version: RULE_VERSION },
    // The engine pays labour lines in full, which is what consumables cover does for consumables.
    repair_items: q.lines.filter((l) => !gated(l)).map((l) => ({ category: cover.consumables && l.category === 'consumables' ? 'labour' : l.category, cost: l.cost })),
    estimated_base_premium_next_year: 0,
  });
  // IMT 23: depreciation as usual, then the owner bears 50% of the assessed loss, with no
  // other deductible. Zero-dep is not assumed to lift the depreciation on these parts.
  const imt23 = cover.imt23 ? q.lines.filter(gated).reduce((s, l) => s + (l.cost - lineDepreciation(l.category, l.cost, q.ageYears, false)) * 0.5, 0) : 0;
  return Math.min(q.idv, r.estimated_payout + imt23);
}

/**
 * Extra premium after one claim. Counted over the engine's three renewals, or fewer
 * when the next repair is expected sooner, so the same loss isn't counted twice.
 */
export function bonusLost(premium: number, bonus: number, everyYears: number, isProtected: boolean): number {
  const years = calculateDecision({
    vehicle: { age_years: 1 },
    policy: { idv: 1, deductible: 0, ncb_percentage: bonus, zero_depreciation_addon: false, rule_version: RULE_VERSION },
    repair_items: [],
    estimated_base_premium_next_year: premium,
  }).simulation_3_year.slice(0, Math.max(1, Math.min(3, Math.floor(everyYears))));
  let kept = bonus; // protection holds the bonus where it was; it does not add that year's step
  return years.reduce((sum, y) => {
    const loss = isProtected ? premium * ((y.self_pay_ncb - kept) / 100) : y.difference;
    kept = nextNcb(kept, false);
    return sum + Math.max(0, loss);
  }, 0);
}

export interface RepairOutcome {
  /** Whether claiming beats paying for the repair yourself. */
  claim: boolean;
  insurerPays: number;
  bonusLost: number;
  /** The cheaper of claiming and paying yourself. */
  cost: number;
}

export function repairOutcome(q: RenewalInput, cover: Cover): RepairOutcome {
  const bill = billOf(q.lines);
  const insurerPays = settle(q, cover);
  const lost = bonusLost(q.premium, q.bonus, q.everyYears, !!cover.ncbProtect);
  const claim = insurerPays > lost + 0.005;
  return { claim, insurerPays, bonusLost: lost, cost: claim ? bill - insurerPays + lost : bill };
}

export interface AddOnResult {
  id: AddOnId;
  price?: number;
  /** What it saves on one such repair, bought on its own. */
  saves: number;
  /** The most it is worth paying each year, bought on its own. */
  worthPerYear: number;
  /** It pays for itself with one such repair at least this often. */
  breakEvenYears: number | null;
  /** 'take' when it is in the cheapest mix of the quoted add-ons. */
  verdict: 'take' | 'skip' | 'unpriced';
}

export interface RenewalPlan {
  bill: number;
  basic: RepairOutcome;
  withMix: RepairOutcome;
  addOns: AddOnResult[];
  mix: AddOnId[];
  mixPrice: number;
  /** Yearly cost of add-ons plus a year's share of the repair. */
  yearlyBasic: number;
  yearlyMix: number;
}

export function planRenewal(q: RenewalInput): RenewalPlan {
  const every = Math.max(1, q.everyYears);
  const ids = addOnsFor(q.kind);
  const priced = ids.filter((id) => (q.prices[id] ?? 0) > 0);
  const basic = repairOutcome(q, {});

  // At most four add-ons, so every combination is tried. That catches pairs that only
  // pay off together. Ties keep the smaller set because combinations grow in size.
  const sets = Array.from({ length: 2 ** priced.length }, (_, n) => priced.filter((_, i) => n & (1 << i))).sort((a, b) => a.length - b.length);
  let mix: AddOnId[] = [];
  let yearlyMix = basic.cost / every;
  for (const set of sets) {
    const price = set.reduce((s, id) => s + q.prices[id]!, 0);
    const yearly = price + repairOutcome(q, Object.fromEntries(set.map((id) => [id, true]))).cost / every;
    if (yearly < yearlyMix - 0.005) {
      mix = set;
      yearlyMix = yearly;
    }
  }

  const addOns = ids.map((id): AddOnResult => {
    const price = priced.includes(id) ? q.prices[id] : undefined;
    const saves = Math.max(0, basic.cost - repairOutcome(q, { [id]: true }).cost);
    return {
      id,
      price,
      saves,
      worthPerYear: saves / every,
      breakEvenYears: price && saves > 0 ? saves / price : null,
      verdict: price === undefined ? 'unpriced' : mix.includes(id) ? 'take' : 'skip',
    };
  });
  return {
    bill: billOf(q.lines),
    basic,
    withMix: repairOutcome(q, Object.fromEntries(mix.map((id) => [id, true]))),
    addOns,
    mix,
    mixPrice: mix.reduce((s, id) => s + q.prices[id]!, 0),
    yearlyBasic: basic.cost / every,
    yearlyMix,
  };
}

const DAY = 24 * 60 * 60 * 1000;
/** Midnight UTC of a YYYY-MM-DD date, or null. Dates are compared as whole days. */
const dayOf = (iso?: string) => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const today = (now: Date) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

/** Days until a policy ends; negative once it has. */
export function daysLeft(policyEnds: string | undefined, now = new Date()): number | null {
  const end = dayOf(policyEnds);
  return end === null ? null : Math.round((end - today(now)) / DAY);
}

/** The bonus survives a gap of up to 90 days between policies. */
export const NCB_GRACE_DAYS = 90;

export interface BonusCheck {
  /** What the renewed policy should carry. */
  due: number;
  why: 'earned' | 'claimed' | 'protected' | 'lapsed';
  status: 'unknown' | 'match' | 'short' | 'over';
  /** Premium difference between the bonus due and the one on the quote. */
  rupees: number;
}

export function checkBonus(b: { current: number; claimed: boolean; wasProtected: boolean; quoted: number | null; premium: number; policyEnds?: string }, now = new Date()): BonusCheck {
  const left = daysLeft(b.policyEnds, now);
  const why: BonusCheck['why'] = left !== null && left < -NCB_GRACE_DAYS ? 'lapsed' : !b.claimed ? 'earned' : b.wasProtected ? 'protected' : 'claimed';
  const due = why === 'earned' ? nextNcb(b.current, false) : why === 'protected' ? b.current : 0;
  const status = b.quoted === null ? 'unknown' : b.quoted === due ? 'match' : b.quoted < due ? 'short' : 'over';
  return { due, why, status, rupees: b.quoted === null ? 0 : (b.premium * Math.abs(due - b.quoted)) / 100 };
}

export interface OwnDamageCheck {
  /** Yearly own-damage premium after the bonus. */
  premium: number;
  /** The most the cover could pay: the IDV, less the deductible. */
  most: number;
  /** Years of premium that add up to one total loss. */
  years: number | null;
}

export function ownDamage(q: Pick<RenewalInput, 'premium' | 'bonus' | 'idv' | 'deductible'>): OwnDamageCheck {
  const premium = q.premium * (1 - q.bonus / 100);
  const most = Math.max(0, q.idv - q.deductible);
  return { premium, most, years: premium > 0 ? most / premium : null };
}

/** A calendar file with an all-day reminder 30 days before the policy ends. Holds no name or number plate. */
export function renewalReminder(policyEnds: string, noun: string, url: string): string | null {
  const end = dayOf(policyEnds);
  if (end === null) return null;
  const stamp = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
  const start = end - 30 * DAY;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Faisla//Renewal reminder//EN',
    'BEGIN:VEVENT',
    `UID:renewal-${stamp(end)}-${noun.replace(/\W/g, '')}@faisla`,
    `DTSTAMP:${stamp(start)}T000000Z`,
    `DTSTART;VALUE=DATE:${stamp(start)}`,
    `DTEND;VALUE=DATE:${stamp(start + DAY)}`,
    `SUMMARY:Renew ${noun} insurance`,
    `DESCRIPTION:Your policy ends in 30 days. Check the quote first: ${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Renew insurance',
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Maps a saved vehicle's usage to a kind here. Saved vehicles have no two-wheelers yet. */
export function kindOf(usage?: string): VehicleKind {
  if (usage === 'TAXI') return 'taxi';
  if (usage === 'GOODS_CARRIER' || usage === 'OTHER_COMMERCIAL') return 'goods';
  if (usage === 'PASSENGER_COMMERCIAL' || usage === 'BUS') return 'passenger';
  return 'car';
}

export interface RenewalExample {
  ageYears: number;
  idv: number;
  premium: number;
  current: number;
  quoted: number;
  prices: Partial<Record<AddOnId, number>>;
}

/** Made-up figures shown until the user types their own. Always labelled as an example. */
export const EXAMPLES: Record<VehicleKind, RenewalExample> = {
  car: { ageYears: 3, idv: 700000, premium: 14000, current: 20, quoted: 25, prices: { zeroDep: 2400, ncbProtect: 900, consumables: 500 } },
  bike: { ageYears: 2, idv: 75000, premium: 1300, current: 20, quoted: 25, prices: { zeroDep: 450, ncbProtect: 150, consumables: 90 } },
  taxi: { ageYears: 3, idv: 550000, premium: 16000, current: 20, quoted: 25, prices: { zeroDep: 4200, ncbProtect: 1100, consumables: 600 } },
  goods: { ageYears: 4, idv: 600000, premium: 13000, current: 20, quoted: 25, prices: { imt23: 1900, zeroDep: 3800, ncbProtect: 900 } },
  passenger: { ageYears: 3, idv: 220000, premium: 5200, current: 20, quoted: 25, prices: { imt23: 750, zeroDep: 1500, ncbProtect: 400 } },
};
