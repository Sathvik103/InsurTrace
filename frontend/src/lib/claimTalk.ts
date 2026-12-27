/**
 * The assistant's conversation, on the user's own device.
 *
 * It takes a side on "claim or pay", defends it, gives way to a good reason, and
 * can argue the opposite case. It is a set of rules, not a language model: every
 * figure comes from lib/engine.ts and nothing leaves the browser. When it doesn't
 * understand, it says so. (The optional Claude layer is backend/services/claim_assistant.py.)
 */

import { calculateDecision, type EngineOutput } from '@/lib/engine';
import { breakEvenFor, engineInput, NCB_STEPS, type RepairLine, rupees, threeYearPremiumImpact, totalLines } from '@/lib/claimCheck';
import { KINDS, type VehicleKind } from '@/lib/vehicleKind';
import { answer, type AssistantAnswer, type AssistantContextData, needsStatus, normalise, searchKnowledge, type StatusSnapshot } from '@/lib/assistantEngine';

type Material = 'metal' | 'plastic' | 'glass' | 'mixed';
type Slot = 'bill' | 'ncb' | 'age' | 'premium';

/** What we know about the person's claim so far. */
export interface Facts {
  bill?: number;
  material?: Material;
  /** The real parts list, when it came from a claim check. Scaled if the bill changes. */
  items?: RepairLine[];
  age?: number;
  ncb?: number;
  premium?: number;
  deductible?: number;
  idv?: number;
  zeroDep?: boolean;
  /** From the claim check on screen. Left out means a car. */
  kind?: VehicleKind;
  imt23?: boolean;
  /** The bonus survives a claim: NCB-protection cover, or it won't be used again. */
  bonusSafe?: boolean;
}

export interface Talk {
  facts: Facts;
  /** What we last asked, so a bare "35" is understood. */
  asked?: Slot;
  /** Arguments already made, so they aren't repeated. */
  used: string[];
  /** Which claim check these facts came from. */
  from?: string;
}

export interface Figures {
  claim: number;
  pay: number;
  /** "next year" or "3 years" */
  over: string;
}

export interface Reply extends AssistantAnswer {
  figures?: Figures;
  /** Text to copy: a message to an insurer or a workshop. */
  draft?: string;
}

export const EMPTY_TALK: Talk = { facts: {}, used: [] };

const DEFAULTS = { deductible: 1000, idv: 600000, premium: 14000, ncb: 25, age: 3 };

/* ------------------------------------------------------------------ the sums */

export interface Position {
  r: EngineOutput;
  side: 'claim' | 'pay' | 'close';
  bill: number;
  payout: number;
  youPay: number;
  bonus1: number;
  bonus3: number;
  /** What claiming gains over three years. Negative: paying yourself wins. */
  net3: number;
  net1: number;
  flipsAt: number;
}

function linesFor(f: Facts): RepairLine[] {
  const bill = f.bill ?? 0;
  if (f.items?.length) {
    const total = f.items.reduce((s, i) => s + i.cost, 0);
    return total > 0 ? f.items.map((i) => ({ ...i, cost: (i.cost * bill) / total })) : [];
  }
  if (f.material === 'glass') return [{ category: 'glass', cost: bill }];
  // The metal parts people name (bonnet, doors, panels) are ones a commercial policy leaves out.
  if (f.material === 'metal') return [{ category: 'metal', cost: bill, imt21: true }];
  return totalLines(f.kind ?? 'car', bill, f.material ?? 'mixed');
}

export function positionFor(f: Facts): Position {
  const deductible = f.deductible ?? DEFAULTS.deductible;
  const r = calculateDecision(
    engineInput(
      {
        vehicleAgeYears: f.age ?? DEFAULTS.age, idv: f.idv ?? DEFAULTS.idv, deductible, ncbPercentage: f.ncb ?? DEFAULTS.ncb,
        zeroDep: !!f.zeroDep, nextYearPremium: f.premium ?? DEFAULTS.premium, kind: f.kind, imt23: f.imt23,
      },
      linesFor(f)
    )
  );
  const bonus1 = f.bonusSafe ? 0 : r.future_ncb_impact;
  const bonus3 = f.bonusSafe ? 0 : threeYearPremiumImpact(r);
  const net1 = r.estimated_payout - bonus1;
  const net3 = r.estimated_payout - bonus3;
  const side = net3 < -1000 || net1 < -1000 ? 'pay' : net1 > 2000 ? 'claim' : 'close';
  return {
    r, side, bill: r.total_estimate, payout: r.estimated_payout, youPay: r.immediate_out_of_pocket,
    bonus1, bonus3, net1, net3, flipsAt: breakEvenFor(r, deductible, bonus3),
  };
}

const figuresOf = (p: Position): Figures => ({ claim: p.youPay + p.bonus3, pay: p.bill, over: '3 years' });

/* ------------------------------------------------------- understanding a message */

const UNIT: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5 };
const PLASTIC = /\b(bumpers?|headl(?:ight|amp)s?|taill(?:ight|amp)s?|lights?|lamps?|mirrors?|grille?|plastic)\b/;
const METAL = /\b(doors?|bonnet|hood|fenders?|boot|roof|panels?|metal|dents?|quarter)\b/;
const GLASS = /\b(windshield|windscreen|glass|window)\b/;

function slotNear(text: string): Slot | 'deductible' | 'idv' | null {
  if (/premium|renewal/.test(text)) return 'premium';
  if (/deductible|excess/.test(text)) return 'deductible';
  if (/\bidv\b|insured value|declared value/.test(text)) return 'idv';
  if (/quote|bill|repair|cost|estimate|asking|charg|workshop|garage|damage/.test(text)) return 'bill';
  return null;
}

/** Pulls the facts out of a sentence. `asked` is what a bare answer refers to. */
export function readFacts(message: string, asked?: Slot): Facts {
  const q = message.toLowerCase().replace(/[’']/g, "'");
  const f: Facts = {};

  // No-Claim Bonus
  const pct = q.match(/(\d{1,2})\s*(?:%|percent)/) || q.match(/\b(?:ncb|no.claim bonus|bonus)\D{0,12}(\d{1,2})\b(?!\s*(?:k|,|\d|years?|yrs?|lakh|thousand))/);
  const free = q.match(/(\d{1,2})\s*(?:years?|yrs?)\s*(?:without|claim.free|no claim|since)/);
  if (pct && (NCB_STEPS as readonly number[]).includes(Number(pct[1]))) f.ncb = Number(pct[1]);
  else if (free) f.ncb = NCB_STEPS[Math.min(Number(free[1]), 5)];
  else if (asked === 'ncb') {
    const bare = q.match(/^\D*(\d{1,2})\D*$/);
    if (bare && (NCB_STEPS as readonly number[]).includes(Number(bare[1]))) f.ncb = Number(bare[1]);
    else if (/\b(none|zero|nil|claimed last year)\b/.test(q)) f.ncb = 0;
  }

  // Age of the car
  const year = q.match(/\b(19[89]\d|20[0-3]\d)\b/);
  const isYear = !!year && (asked === 'age' || /\b(model|bought|made|registered|from)\b/.test(q)) && !/₹|rs\.?\s*\d/.test(q.slice(Math.max(0, year.index! - 4), year.index! + 4));
  if (isYear) f.age = Math.max(0, new Date().getFullYear() - Number(year![1]));
  else if (/\b(brand new|new car)\b/.test(q)) f.age = 0.5;
  else if (!free) {
    const yrs = q.match(/(\d{1,2})\s*-?\s*(?:years?|yrs?)\b(?!\s*of\s*(?:premium|bonus))/);
    if (yrs && (asked === 'age' || /\bold\b|\bcar\b/.test(q))) f.age = Number(yrs[1]);
    else if (asked === 'age') {
      const bare = q.match(/^\D*(\d{1,2})\D*$/);
      if (bare) f.age = Number(bare[1]);
    }
  }

  // Money, assigned by the words around each amount
  const re = /(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|l)?\b(?!\s*(?:%|percent|-?\s*years?|-?\s*yrs?|cc|km))/g;
  const breaks = /[,;.]|\band\b|\bwith\b|\bbut\b/;
  let last = 0;
  for (const m of q.matchAll(re)) {
    const amount = parseFloat(m[1].replace(/,/g, '')) * (m[2] ? UNIT[m[2]] : 1);
    const before = q.slice(last, m.index).split(breaks).pop() || '';
    const after = q.slice(m.index! + m[0].length).split(breaks)[0] || '';
    last = m.index! + m[0].length;
    if (amount < 500 || (isYear && amount === Number(year![1]))) continue;
    const slot = slotNear(before) || slotNear(after) || (asked === 'premium' ? 'premium' : 'bill');
    if (slot === 'premium') f.premium = amount;
    else if (slot === 'deductible') f.deductible = amount;
    else if (slot === 'idv') f.idv = amount;
    else if (f.bill === undefined) f.bill = amount;
  }

  // Cover
  if (/\b(zero|nil|0)[\s-]*dep/.test(q)) {
    if (/\b(no|not|don't|dont|without|lack|never)\b[^,.]{0,24}\b(zero|nil|0)[\s-]*dep/.test(q)) f.zeroDep = false;
    else if (/\b(have|has|had|got|with|took|includes?|if|yes)\b/.test(q) && !/\bdo i have\b/.test(q)) f.zeroDep = true;
  }
  if (/(ncb|bonus)[\s-]*(protect|cover)|protect(ed|ion|or)?\s+(my\s+)?(ncb|bonus)/.test(q) && /\b(have|has|got|with|took|if|bought)\b/.test(q) && !/\b(no|don't|dont|not)\b/.test(q)) f.bonusSafe = true;

  // Parts
  const kinds = [PLASTIC.test(q) && 'plastic', METAL.test(q) && 'metal', GLASS.test(q) && 'glass'].filter(Boolean) as Material[];
  if (kinds.length) f.material = kinds.length === 1 ? kinds[0] : 'mixed';
  return f;
}

const HURT = /\b(injur|bleeding|unconscious|hurt (?:badly|someone|him|her|them)|someone (?:is|was|got) hurt|(?:i am|i'm|im|i got) hurt|ambulance)/;
const FRAUD = /\b(fake|inflate|exaggerat|backdat|lie\b|lying|pretend|stag(?:e|ed) |old damage.*(?:add|include|claim)|(?:add|include).*old damage|say it (?:happened|was)|without telling (?:the )?insurer|hide (?:it|this|the))/;
const UPSET = /\b(stress|worried|worry|scared|shaken|upset|panic|anxious|crying|terrible|awful|frustrat|angry|overwhelm|confus|lost here|fed up|just (?:had|got into) an? (?:accident|crash)|crashed)/;
const ARGUE = /argue|other side|devil|counter|convince me|make the case|case for|case against|change my mind|persuade/;
const WHATIF = /\bwhat if\b|\bwhat about if\b|\bsuppose\b|\bif (?:i|my|the|it)\b.*\d|\bif i (?:had|have|get|take)\b|\band (?:with|if)\b/;
const DRAFT = /\b(draft|write|compose|word)\b.*\b(message|mail|email|letter|whatsapp|note|text)\b|\b(message|mail|email|letter) (?:to|for) (?:my |the )?(?:insurer|insurance|workshop|garage|mechanic)/;
const DECIDE = /should i (?:claim|pay)|claim or (?:pay|not)|worth (?:it|claiming)|check (?:my|a) (?:claim|quote|repair)|what should i do|help me decide|run the numbers/;
const PUSHBACK = /\b(disagree|don't agree|dont agree|not convinced|you're wrong|youre wrong|you are wrong|that's wrong|thats wrong|nonsense|no way|still want|i want to claim|i want to pay|i'd rather|id rather|are you sure|really\?|why not|but why|i don't think|i dont think)\b|^(?:no|nope|but|why)\b/;
const DONT_KNOW = /\b(don't know|dont know|no idea|not sure|unsure|skip|can't remember|cant remember)\b/;
const FLIP_POINT = /at what (?:point|amount|bill)|break.?even|how (?:big|much|high).*(?:before|worth|should i claim)|minimum.*claim/;

/* ------------------------------------------------------------------- arguments */

type Argument = { id: string; text: (p: Position) => string; when?: (p: Position) => boolean };

const FOR_PAYING: Argument[] = [
  { id: 'pay-bonus', when: (p) => p.bonus3 > 0, text: (p) => `The insurer hands you about ${rupees(p.payout)} once. The bonus you give up costs about ${rupees(p.bonus3)} across your next three renewals. ${p.bonus3 > p.payout ? 'You would be paying them back with interest.' : 'That eats a good part of what you gain.'}` },
  { id: 'pay-share', text: (p) => `“Insurance will cover it” isn’t the whole story. Out of ${rupees(p.bill)}, about ${rupees(p.youPay)} is still yours after depreciation and the deductible.` },
  { id: 'pay-save-it', when: (p) => Number.isFinite(p.flipsAt) && p.bill < p.flipsAt, text: (p) => `Keep the claim for a repair that deserves it. On your numbers that starts at a bill of around ${rupees(p.flipsAt)}. Use it on this one and your bonus is gone before the big one comes.` },
  { id: 'pay-effort', text: () => 'A claim also means a survey, paperwork and waiting for approval before work starts. Paying the workshop, you can bargain on the price and pick the car up when it’s done.' },
];

const FOR_CLAIMING: Argument[] = [
  { id: 'claim-cash', when: (p) => p.payout > 0, text: (p) => `Cash today is real; a bonus is a discount you haven’t had yet. Claiming means finding ${rupees(p.youPay)} now instead of ${rupees(p.bill)}. If ${rupees(p.payout)} is hard to spare this month, that matters more than a neat three-year total.` },
  { id: 'claim-hidden', text: () => 'Workshop quotes grow. Once a bumper or door comes off, they often find brackets, sensors or a bent mount. If you’ve already told the insurer, the extra goes into the same claim.' },
  { id: 'claim-fragile', when: (p) => p.bonus3 > 0, text: (p) => `The ${rupees(p.bonus3)} bonus figure assumes three clean years. If you have another accident and claim for it, you lose the bonus anyway, and you’ll have paid for this one out of your own pocket too.` },
  { id: 'claim-liability', text: () => 'If anyone else was involved, telling the insurer protects you if they turn up later with a demand. Staying quiet can weaken your position.' },
];

function argue(side: 'claim' | 'pay', p: Position, talk: Talk, count = 2): { paragraphs: string[]; used: string[]; spent: boolean } {
  const pool = (side === 'claim' ? FOR_CLAIMING : FOR_PAYING).filter((a) => !talk.used.includes(a.id) && (!a.when || a.when(p)));
  const picked = pool.slice(0, count);
  return { paragraphs: picked.map((a) => a.text(p)), used: [...talk.used, ...picked.map((a) => a.id)], spent: picked.length === 0 };
}

/** Points people make, each with a real answer: some we concede, some we don't. */
const REBUTTALS: { test: RegExp; reply: (p: Position) => string[]; facts?: Facts }[] = [
  {
    test: /can'?t afford|cannot afford|don'?t have (?:the|that much|enough)?\s*(?:money|cash)|short of (?:cash|money)|tight (?:this )?month|no (?:money|cash) (?:right )?now|broke\b/,
    reply: (p) => p.payout > 0
      ? [`Then claim, and don’t feel bad about it. That’s a proper reason, and it beats my arithmetic. You’d find about ${rupees(p.youPay)} now instead of ${rupees(p.bill)}.`,
         `Know the price: about ${rupees(p.bonus3)} in lost bonus over three years. Before you decide, ask the workshop if they’ll take the bill in two parts. Many will for a regular customer.`]
      : ['I hear you, but claiming wouldn’t help here: after depreciation and the deductible the insurer pays nothing on this one. Ask the workshop to split the bill, or to do only what the car needs to be safe for now.'],
  },
  {
    test: /paid (?:them |the |my |all |so |these )?.*(?:premium|years)|what'?s (?:the point of )?insurance for|(?:that'?s|thats) what insurance is for|why (?:do|did|am|should) i (?:even )?pay(?:ing)? (?:for )?(?:insurance|premium)|waste of (?:money|premium)/,
    reply: (p) => ['I get it. It stings to pay every year and then not use it. But that money is gone whichever way you go, so it can’t tip the decision.',
      p.side === 'claim' ? `And you’re right to use it this time: claiming leaves you about ${rupees(p.net3)} ahead over three years.` : `What’s still in your hands is the next three years, and there claiming ${p.net3 < 0 ? `leaves you about ${rupees(-p.net3)} worse off` : 'barely moves the needle'}. Insurance earns its keep on the ₹2 lakh crash, not this.`],
  },
  {
    test: /(?:workshop|garage|mechanic|dealer|agent|advisor|friend|brother|father|dad|uncle|he|she|they|everyone)\b.*\b(?:said|says|told|telling|insist|suggest|recommend)/,
    reply: (p) => ['Ask what they get out of it. A workshop is often happier with an insurance job, because nobody haggles. An agent doesn’t pay your next renewal.',
      `They may still be right. Ask them one thing: “What will my premium be next year if I claim?” On your numbers it’s about ${rupees(p.bonus1)} more. If they didn’t mention that, they only told you half of it.`],
  },
  {
    test: /(?:switch|change|chang|move|new) .*(?:insurer|company|insurance)|(?:insurer|company) won'?t know|different insurer/,
    reply: () => ['That one doesn’t work, sorry. The new insurer checks your claim history with the old one, and a bonus you’re no longer entitled to can get a later claim refused.',
      'The good side of the same rule: if you don’t claim, your bonus moves with you to any insurer.'],
  },
  {
    test: /(?:sell|selling|sold|scrap).*(?:car|it|soon|month)/,
    reply: () => ['Good point, and it depends on what comes next. The bonus belongs to you, not the car, so if you’ll buy another one it’s still worth protecting: get an NCB certificate when you sell.',
      'If you’re giving up driving, the bonus is worth nothing to you and claiming wins whenever the insurer would pay anything. Which is it?'],
  },
  {
    test: /(?:won'?t|not going to|never|not) (?:be )?(?:buy|buying|get|getting|own|owning) (?:another|a new|any other|one)|giving up driving|stop(?:ping)? driving/,
    facts: { bonusSafe: true },
    reply: (p) => [p.payout > 0 ? `Then I change my mind. With no next policy there’s no bonus to protect, so claiming puts about ${rupees(p.payout)} in your pocket. Claim it.` : 'That removes the bonus from the picture, but the insurer would still pay nothing here after deductions. Paying the workshop is all that’s left.'],
  },
  {
    test: /(?:other|another|someone|bike|truck|auto|bus|guy|driver|he|she|they)\b.*\b(?:hit|rammed|bumped|scraped|crashed into|fault)|not my fault|wasn'?t my fault|rear.?ended/,
    reply: () => ['That changes things. If the other driver was at fault, you may be able to recover the cost from their third-party insurance, and that doesn’t touch your bonus.',
      'It usually needs a police report, their registration and policy details, and photos. It can be slow, so for a small dent many people settle on the spot instead. Do you have their number plate?'],
  },
  {
    test: /(?:bonus|ncb|discount).*(?:doesn'?t|does not|don'?t|not) (?:matter|care|worth)|don'?t care about (?:the |my )?(?:bonus|ncb)|(?:only|just) (?:a )?(?:small )?discount/,
    reply: (p) => [`It’s worth about ${rupees(p.bonus1)} at your next renewal and ${rupees(p.bonus3)} over three. Put it this way: would you hand someone ${rupees(p.bonus3)} to get ${rupees(p.payout)} back?`],
  },
  {
    test: /(?:small|minor|tiny|just a|only a) (?:scratch|dent|scrape|damage)|leave it|not repair|live with it|don'?t fix/,
    reply: () => ['If it’s only paint, leaving it is a perfectly good third option, and the cheapest. Two checks first: bare metal rusts, so get a touch-up, and if a light, sensor or bumper mount is loose, fix that.',
      'Tell me the quote and I’ll say whether it’s worth claiming.'],
  },
];

/* ------------------------------------------------------------------- the answers */

const QUESTIONS: Record<Slot, { text: string; options: string[] }> = {
  bill: { text: 'What did the workshop quote, and for which parts?', options: ['₹12,000 for a bumper', '₹25,000 for a door', '₹60,000, a few panels'] },
  ncb: { text: 'What’s your No-Claim Bonus right now? It’s on the first page of your policy.', options: ['0%', '20%', '25%', '35%', '45%', '50%'] },
  age: { text: 'How old is the car?', options: ['1 year', '3 years', '5 years', '8 years'] },
  premium: { text: 'Last one: roughly what is your own-damage premium at renewal, before the discount?', options: ['₹10,000', '₹15,000', '₹25,000', 'I don’t know'] },
};

const nextSlot = (f: Facts): Slot | undefined => (['bill', 'ncb', 'age', 'premium'] as Slot[]).find((s) => f[s] === undefined);

function verdictText(p: Position, f: Facts): string[] {
  const lead =
    p.side === 'claim'
      ? `Claim it. The insurer would pay about ${rupees(p.payout)}, and even after ${p.bonus3 > 0 ? `losing ${rupees(p.bonus3)} of bonus over three years` : 'everything'} you come out about ${rupees(p.net3)} ahead.`
      : p.side === 'pay'
        ? p.payout <= 0
          ? `Pay it yourself. After depreciation and the deductible the insurer would pay nothing, and you’d still lose your bonus.`
          : `Pay it yourself. Claiming gets you about ${rupees(p.payout)} now but costs ${rupees(p.bonus3)} in bonus over three years, so you’d end up about ${rupees(-p.net3)} worse off.`
        : `Honestly, it’s a coin toss: about ${rupees(Math.abs(p.net3))} either way over three years. I’d pay it yourself and keep the clean record, unless cash is tight.`;
  const assumed = [f.deductible === undefined && 'a ₹1,000 deductible', f.zeroDep === undefined && 'no zero-dep cover'].filter(Boolean);
  return assumed.length ? [lead, `I’ve assumed ${assumed.join(' and ')}. Tell me if that’s wrong.`] : [lead];
}

function followUps(p: Position): string[] {
  return p.side === 'claim' ? ['Argue the other side', 'Draft a message to my insurer', 'What if the bill is ' + rupees(p.bill * 0.5) + '?'] : ['Convince me to claim', 'What if I had zero dep?', 'Draft a message to the workshop'];
}

/** Opens the full claim check with what we already know filled in. */
function checkLink(f: Facts) {
  const q = new URLSearchParams();
  if (f.bill) q.set('repair_cost', String(Math.round(f.bill)));
  if (f.ncb !== undefined) q.set('ncb', String(f.ncb));
  if (f.deductible) q.set('deductible', String(f.deductible));
  if (f.idv) q.set('idv', String(f.idv));
  if (f.material === 'metal' || f.material === 'plastic') q.set('part_category', f.material);
  const s = q.toString();
  return { label: 'Do the full check', href: `/decision${s ? `?${s}` : ''}` };
}

function draftFor(message: string, f: Facts): string {
  const bill = f.bill ? rupees(f.bill) : '[amount]';
  if (/workshop|garage|mechanic/.test(message)) {
    return `Hello,\n\nThank you for the estimate of ${bill}. I am planning to pay for this repair myself rather than claim. Before I approve it, please could you:\n\n1. Send the estimate with parts, labour and paint listed separately\n2. Tell me which parts can be repaired instead of replaced\n3. Give me your best price for direct payment\n4. Confirm how many days it will take\n\nPlease don't start work until I confirm.\n\nThank you,\n[Your name]\n[Registration number]`;
  }
  return `Subject: Own-damage claim intimation, policy [policy number]\n\nHello,\n\nI would like to report damage to my vehicle, [registration number], insured under policy [policy number].\n\nDate and time: [when]\nPlace: [where]\nWhat happened: [one or two plain sentences]\nAnyone hurt or other property damaged: [yes / no]\nWorkshop: [name and city]\nEstimate: ${bill}\n\nPlease confirm the claim number, arrange the survey, and tell me which documents you need. I won't start repairs until the survey is done.\n\nThank you,\n[Your name]\n[Phone number]`;
}

/** Facts from the claim check on screen. */
function seed(ctx: AssistantContextData, talk: Talk): Talk {
  if (ctx.kind !== 'claim-result') return talk;
  const p = ctx.policy;
  const from = JSON.stringify([ctx.items, p]);
  if (talk.from === from) return talk;
  return {
    used: [], from,
    facts: {
      bill: ctx.result.total_estimate, items: ctx.items.filter((i) => i.cost > 0), age: p.vehicleAgeYears, ncb: p.ncbPercentage,
      premium: p.nextYearPremium, deductible: p.deductible, idv: p.idv, zeroDep: p.zeroDep, kind: p.kind, imt23: p.imt23,
    },
  };
}

/** Merges new facts. A new part description replaces the old parts list. */
function merge(old: Facts, add: Facts): Facts {
  const next = { ...old, ...add };
  if (add.material) delete next.items;
  return next;
}

export function converse(message: string, before: Talk, ctx: AssistantContextData, status?: StatusSnapshot): { reply: Reply; talk: Talk } {
  const talk = seed(ctx, before);
  const raw = message.toLowerCase().replace(/[’]/g, "'").trim();
  const q = normalise(message);
  const known = nextSlot(talk.facts) === undefined;
  const pos = () => positionFor(talk.facts);
  const say = (reply: Partial<Reply> & { paragraphs: string[] }, patch: Partial<Talk> = {}) => ({
    reply: { source: known || talk.facts.bill ? ('your-result' as const) : ('guide' as const), ...reply },
    talk: { ...talk, asked: undefined, ...patch },
  });
  const ask = (lead: string[], facts: Facts) => {
    const slot = nextSlot(facts)!;
    return say({ paragraphs: [...lead, QUESTIONS[slot].text], followUps: QUESTIONS[slot].options }, { facts, asked: slot });
  };
  const decide = (lead: string[], facts: Facts) => {
    if (nextSlot(facts)) return ask(lead, facts);
    const p = positionFor(facts);
    return say({ paragraphs: [...lead, ...verdictText(p, facts)], figures: figuresOf(p), followUps: followUps(p), links: ctx.kind === 'none' ? [checkLink(facts)] : undefined, source: 'your-result' }, { facts });
  };

  if (!q) return say({ paragraphs: ['Tell me what happened to the car, or what the workshop quoted.'] });

  if (HURT.test(raw)) {
    return say({ paragraphs: ['Forget the car for now. If anyone is hurt, call 112 and get everyone somewhere safe.', 'When that’s dealt with, take photos and note the other vehicle’s number plate. I’ll be here for the insurance part.'], source: 'guide' });
  }
  if (FRAUD.test(raw)) {
    return say({ paragraphs: ['I won’t help with that one. A false detail can get the whole claim refused and the policy cancelled, and it’s fraud even when the amount is small.', 'Tell me what really happened and I’ll get you the best honest outcome.'], source: 'guide' });
  }
  if (/^(start over|reset|new claim|clear|forget (?:it|that|everything))\b/.test(q)) return { reply: { paragraphs: ['Clean slate. What happened to the car?'], source: 'guide', followUps: QUESTIONS.bill.options }, talk: { ...EMPTY_TALK, asked: 'bill' } };

  // A question straight from the guide (help buttons, suggestions) gets the guide's answer.
  const exact = searchKnowledge(message, 1)[0];
  if (exact && normalise(exact.entry.question) === q && exact.entry.id !== 'claim-or-pay') return { reply: answer(message, { kind: 'none' }), talk };

  if (/^(hi|hello|hey|namaste|good (?:morning|afternoon|evening))\b/.test(q) && q.split(' ').length < 4) return say({ paragraphs: ['Hi. What’s happened: a dent, a quote, or a question?'], followUps: ['I have a repair quote', 'I just had an accident', 'How does No-Claim Bonus (NCB) work?'], source: 'guide' });
  if (/^(thanks|thank you|thx|ok thanks|great|perfect|got it|ok|okay)\b/.test(q) && q.split(' ').length < 6) return say({ paragraphs: [known ? 'Any time. If the final quote comes in different, tell me the new number and I’ll look again.' : 'Any time. When you have a quote, bring it here.'], source: 'guide' });

  if (DRAFT.test(raw)) {
    const p = known ? pos() : null;
    const text = /workshop|garage|mechanic|insur/.test(raw) ? raw : p?.side === 'pay' ? 'workshop' : 'insurer';
    const toWorkshop = /workshop|garage|mechanic/.test(text);
    return say({
      paragraphs: [toWorkshop ? 'Here’s one that asks for a proper breakdown and a better price. Fill in the brackets.' : `Here’s a claim intimation. Fill in the brackets and keep to what happened.${p?.side === 'pay' ? ' For the record, I still think you should pay this one yourself.' : ''}`],
      draft: draftFor(text, talk.facts),
    });
  }

  if (ARGUE.test(raw)) {
    if (!known) return ask(['Happy to argue, but I need something to argue with.'], talk.facts);
    const p = pos();
    const asksClaim = /\bto claim\b|for claiming|against paying|case for claim/.test(raw);
    const asksPay = /\bto pay\b|for paying|against claiming|case against claim/.test(raw);
    const side = asksClaim ? 'claim' : asksPay ? 'pay' : p.side === 'claim' ? 'pay' : 'claim';
    const a = argue(side, p, talk);
    if (a.spent) return say({ paragraphs: [`That’s everything honest I can say for ${side === 'claim' ? 'claiming' : 'paying yourself'}. ${p.side === side ? 'And I believe it.' : 'It wasn’t enough to change my own mind, but it’s your money and your call.'}`], figures: figuresOf(p), followUps: followUps(p) });
    const mine = p.side === side || p.side === 'close';
    const closing = side === 'claim' && p.payout <= 0 ? 'The trouble is the insurer would pay nothing on this bill, so I can’t recommend it.' : mine ? 'So that’s where I stand. What’s holding you back?' : `That’s the best case for it. I still say ${side === 'claim' ? `pay it yourself: you’d be about ${rupees(Math.abs(p.net3))} better off over three years` : `claim: you’d be about ${rupees(Math.abs(p.net3))} better off over three years`}. Which of those points matters most to you?`;
    return say({ paragraphs: [...a.paragraphs, closing], followUps: [side === 'claim' ? 'I can’t afford it right now' : 'I’ve paid premiums for years', 'Keep arguing', 'At what bill should I claim?'] }, { used: a.used });
  }

  const facts = readFacts(message, talk.asked);
  const hasFacts = Object.keys(facts).length > 0;

  if (WHATIF.test(raw) && hasFacts && known) {
    const now = pos();
    const then = positionFor(merge(talk.facts, facts));
    const flipped = now.side !== then.side;
    const word = { claim: 'claim it', pay: 'pay it yourself', close: 'too close to call' };
    return say({
      paragraphs: [`Then ${flipped ? 'my answer changes' : 'my answer stays the same'}: ${word[then.side]}. The insurer would pay about ${rupees(then.payout)}, against ${rupees(then.bonus3)} of bonus lost over three years.`,
        `That’s ${rupees(Math.abs(then.net3))} ${then.net3 >= 0 ? 'in favour of claiming' : 'in favour of paying'}. On your real numbers it was ${rupees(Math.abs(now.net3))} ${now.net3 >= 0 ? 'in favour of claiming' : 'in favour of paying'}.`],
      figures: figuresOf(then), followUps: ['At what bill should I claim?', 'Argue the other side'], source: 'your-result',
    });
  }

  if (FLIP_POINT.test(raw)) {
    if (!known) return ask(['It depends on your bonus and your car. Let me work it out.'], talk.facts);
    const p = pos();
    if (!Number.isFinite(p.flipsAt)) return say({ paragraphs: ['With this mix of parts, never: the insurer pays nothing towards these parts.'] });
    return say({ paragraphs: [`Around ${rupees(p.flipsAt)}. Below that, three years of lost bonus costs more than the insurer pays. Your bill is ${rupees(p.bill)}, so you’re ${p.bill >= p.flipsAt ? 'above' : 'below'} the line.`], followUps: ['Argue the other side', `What if the bill is ${rupees(Math.round((p.flipsAt * 1.3) / 1000) * 1000)}?`] });
  }

  for (const r of REBUTTALS) {
    if (!r.test.test(raw) || (hasFacts && facts.bill !== undefined)) continue;
    if (!known) {
      const lines = r.reply(positionFor({ ...talk.facts, bill: talk.facts.bill ?? 0 }));
      // Without their numbers, keep only the parts that don't quote a figure.
      const plain = lines.filter((l) => !l.includes('₹') && !/nothing/.test(l));
      return ask(plain, talk.facts);
    }
    const nextFacts = { ...talk.facts, ...r.facts };
    const p = positionFor(nextFacts);
    return say({ paragraphs: r.reply(p), figures: r.facts ? figuresOf(p) : undefined, followUps: followUps(p).slice(0, 2) }, { facts: nextFacts });
  }

  const comfort = UPSET.test(raw) ? ['That’s a rotten day, I’m sorry. A dented car is fixable, and you don’t have to decide anything tonight.'] : [];

  if (talk.asked && DONT_KNOW.test(raw)) {
    const slot = talk.asked;
    if (slot === 'bill') return say({ paragraphs: ['No problem. Ask a workshop for a written estimate first; it’s usually free. Don’t tell the insurer to start a claim until you have it. Bring me the number and I’ll take it from there.'], followUps: ['What documents do I need for a claim?', 'How do I start a claim?'] });
    const value = DEFAULTS[slot];
    const label = slot === 'ncb' ? `${value}%` : slot === 'age' ? `${value} years` : rupees(value);
    return decide([`Fine, I’ll use ${label} for now. Change it whenever you find out.`], { ...talk.facts, [slot]: value });
  }

  const isQuestion = /^(what|how|who|when|where|which|does|do|can|is|are)\b/.test(q);
  if (hasFacts && (!isQuestion || facts.bill !== undefined || DECIDE.test(raw))) {
    const changed = known && ctx.kind === 'claim-result' ? ['Noted, working with that instead of the check on screen.'] : [];
    return decide([...comfort, ...changed], merge(talk.facts, facts));
  }

  if (DECIDE.test(raw) || /repair quote|have a quote/.test(raw)) {
    return known ? decide(comfort, talk.facts) : ask(comfort.length ? comfort : ['Let’s work it out. A few quick questions.'], talk.facts);
  }

  if (PUSHBACK.test(raw) && known && !needsStatus(message)) {
    const p = pos();
    const wants = /want to claim|rather claim/.test(raw) ? 'claim' : /want to pay|rather pay/.test(raw) ? 'pay' : null;
    if (wants && wants === p.side) return say({ paragraphs: ['Then we agree. Go for it.'], followUps: [wants === 'claim' ? 'Draft a message to my insurer' : 'Draft a message to the workshop'] });
    const side = p.side === 'close' ? (wants === 'claim' ? 'pay' : 'claim') : p.side;
    const a = argue(side, p, talk, 1);
    if (a.spent) return say({ paragraphs: ['I’ve said my piece, and the numbers haven’t moved. But you know your situation better than I do. If there’s a reason I haven’t heard, tell me; if not, go with what lets you sleep.'], figures: figuresOf(p), followUps: ['I can’t afford it right now', 'I’m selling the car soon', 'I have NCB protection'] });
    return say({ paragraphs: [`Fair enough, push back. ${a.paragraphs[0]}`, 'What makes you lean the other way?'], followUps: ['I can’t afford it right now', 'I’ve paid premiums for years', 'The workshop told me to claim'] }, { used: a.used });
  }

  if (comfort.length) return ask([...comfort, 'If you’re still at the roadside: photos of both cars, the number plates, and the place. That’s all you need for now.'], talk.facts);

  const found = answer(message, ctx, status);
  if (found.source !== 'none') return { reply: found, talk };
  return {
    reply: {
      paragraphs: ['I didn’t follow that, and I’d rather say so than guess. I’m good at one thing: whether to claim or pay for a car repair. Tell me the quote, or pick one of these.'],
      followUps: known ? ['Argue the other side', 'At what bill should I claim?', 'Draft a message to my insurer'] : ['Should I claim or pay myself?', 'What documents do I need for a claim?', 'How does No-Claim Bonus (NCB) work?'],
      source: 'none',
    },
    talk,
  };
}

/** The facts as plain figures for the optional AI assistant. No names or registration numbers. */
export function toSituation(f: Facts): Record<string, number | boolean> | undefined {
  // The optional AI service only knows the car rules, so it isn't given a commercial vehicle's figures.
  if (!Object.keys(f).length || (f.kind && KINDS[f.kind].imt21)) return undefined;
  const out: Record<string, number | boolean> = {};
  if (f.bill) {
    out.bill = Math.round(f.bill);
    if (f.items || f.material) for (const l of linesFor(f)) {
      const k = ['plastic', 'glass', 'labour'].includes(l.category) ? l.category : 'metal';
      out[k] = Math.round(((out[k] as number) || 0) + l.cost);
    }
  }
  for (const k of ['age', 'idv', 'deductible', 'ncb', 'premium'] as const) if (f[k] !== undefined) out[k] = f[k]!;
  if (f.zeroDep !== undefined) out.zeroDep = f.zeroDep;
  if (f.bonusSafe) out.ncbProtected = true;
  return out;
}
