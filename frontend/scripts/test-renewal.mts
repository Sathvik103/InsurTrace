/** The renewal helper: rules per vehicle type, add-on maths, bonus check and reminder. */
import assert from 'node:assert/strict';
import {
  addOnsFor, billOf, bonusLost, checkBonus, daysLeft, EXAMPLES, kindOf, KINDS, ownDamage, planRenewal, renewalReminder, repairOutcome, scaleLines, settle, TYPICAL_REPAIR,
  type AddOnId, type RenewalInput, type VehicleKind,
} from '../src/lib/renewal.ts';
import { coverCycle } from '../src/content/coverCycle.ts';
import { KNOWLEDGE } from '../src/content/assistantKnowledge.ts';
import { analyzeClaim, threeYearPremiumImpact } from '../src/lib/claimCheck.ts';

const kinds = Object.keys(KINDS) as VehicleKind[];
const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < 0.01, `${what} ${a} != ${b}`);
const input = (kind: VehicleKind, over: Partial<RenewalInput> = {}): RenewalInput => ({
  ...EXAMPLES[kind], kind, bonus: 25, deductible: KINDS[kind].deductible ?? 0, lines: TYPICAL_REPAIR[kind], everyYears: 3, ...over,
});

// With no add-ons, a car gets exactly what the claim check says.
const car = input('car');
const check = await analyzeClaim(
  { vehicleAgeYears: car.ageYears, idv: car.idv, deductible: car.deductible, ncbPercentage: car.bonus, zeroDep: false, nextYearPremium: car.premium },
  car.lines as never
);
near(settle(car, {}), check.estimated_payout, 'payout');
near(bonusLost(car.premium, car.bonus, 3, false), threeYearPremiumImpact(check), 'bonus');

// Worked by hand: 32,000 bill, age 3. Plastic 7,000 off, metal 15% = 1,350, consumables 500, then 1,000.
assert.equal(billOf(car.lines), 32000);
near(settle(car, {}), 32000 - 7000 - 1350 - 500 - 1000);
near(settle(car, { zeroDep: true }), 32000 - 500 - 1000);
near(settle(car, { zeroDep: true, consumables: true }), 32000 - 1000);

// Bonus at 25%: 35, 45, 50 if kept; 0, 20, 25 after a claim. Protected: 25, 35, 45.
near(bonusLost(10000, 25, 3, false), 3500 + 2500 + 2500);
near(bonusLost(10000, 25, 1, false), 3500);
near(bonusLost(10000, 25, 3, true), 1000 + 1000 + 500);
near(bonusLost(10000, 50, 3, true), 0);

// IMT 23 by hand, goods vehicle aged 4: metal 25% off, plastic 50%, paint in full, then half.
const goods = input('goods');
const without = 12000 * 0.75 + 7000 + 500 - 500;
near(settle(goods, {}), without, 'goods basic');
near(settle(goods, { imt23: true }), without + (11000 * 0.75 + 7000 * 0.5 + 5000) / 2, 'goods imt23');
// Those parts are unpaid only where IMT 21 applies: a taxi or car would be paid for them.
assert.ok(settle({ ...goods, kind: 'taxi' }, {}) > settle(goods, {}));
assert.deepEqual(kinds.filter((k) => KINDS[k].imt21), ['goods', 'passenger']);
assert.deepEqual(kinds.filter((k) => addOnsFor(k).includes('imt23')), ['goods', 'passenger']);

// Never more than the insured value.
near(settle({ ...car, idv: 5000 }, { zeroDep: true }), 5000);

for (const kind of kinds) {
  for (const everyYears of [1, 2, 3, 5, 10]) {
    for (const bonus of [0, 20, 50]) {
      for (const bill of [1500, 9000, 40000, 200000]) {
        const q = input(kind, { everyYears, bonus, lines: scaleLines(TYPICAL_REPAIR[kind], bill) });
        const p = planRenewal(q);
        assert.equal(p.bill, bill);
        assert.ok(p.basic.cost <= bill + 0.01, 'never worse than paying yourself');
        // The suggested mix is never beaten by buying nothing, any single add-on, or everything.
        const ids = Object.keys(q.prices) as AddOnId[];
        for (const set of [[], ...ids.map((i) => [i]), ids]) {
          const cost = set.reduce((s, i) => s + q.prices[i]!, 0) + repairOutcome(q, Object.fromEntries(set.map((i) => [i, true]))).cost / everyYears;
          assert.ok(p.yearlyMix <= cost + 0.01, `${kind} ${everyYears} ${bonus} ${bill} [${set}]`);
        }
        for (const a of p.addOns) {
          assert.ok(a.saves >= 0);
          assert.equal(a.verdict === 'take', p.mix.includes(a.id));
        }
      }
    }
  }
}

// An add-on you can't use saves nothing: a tiny repair you would pay for anyway.
const tiny = planRenewal(input('car', { lines: scaleLines(TYPICAL_REPAIR.car, 1500) }));
assert.equal(tiny.basic.claim, false);
assert.deepEqual(tiny.mix, []);

// A free-looking price is taken, an absurd one is not, and a missing one gets no verdict.
assert.ok(planRenewal(input('car', { prices: { zeroDep: 1 } })).mix.includes('zeroDep'));
assert.deepEqual(planRenewal(input('car', { prices: { zeroDep: 90000 } })).mix, []);
const unpriced = planRenewal(input('car', { prices: {} }));
assert.ok(unpriced.addOns.every((a) => a.verdict === 'unpriced' && a.breakEvenYears === null));
assert.ok(unpriced.addOns.find((a) => a.id === 'zeroDep')!.worthPerYear > 0);

// Scaling keeps whole rupees and the exact total, even from zero.
assert.equal(billOf(scaleLines(TYPICAL_REPAIR.goods, 33333)), 33333);
const zero = scaleLines(TYPICAL_REPAIR.bike, 0);
assert.equal(billOf(zero), 0);
assert.equal(billOf(scaleLines(zero, 7000, TYPICAL_REPAIR.bike)), 7000);

// Bonus: up a step, reset, protected, and lost after 90 days but not on day 90.
const now = new Date(2026, 11, 27);
const base = { current: 25, claimed: false, wasProtected: false, quoted: 35 as number | null, premium: 10000 };
assert.deepEqual(checkBonus(base, now), { due: 35, why: 'earned', status: 'match', rupees: 0 });
assert.deepEqual(checkBonus({ ...base, quoted: 25 }, now), { due: 35, why: 'earned', status: 'short', rupees: 1000 });
assert.deepEqual(checkBonus({ ...base, claimed: true }, now), { due: 0, why: 'claimed', status: 'over', rupees: 3500 });
assert.equal(checkBonus({ ...base, claimed: true, wasProtected: true }, now).due, 25);
assert.equal(checkBonus({ ...base, current: 50 }, now).due, 50);
assert.equal(checkBonus({ ...base, quoted: null }, now).status, 'unknown');
assert.equal(daysLeft('2026-12-27', now), 0);
assert.equal(daysLeft('2026-09-28', now), -90);
assert.equal(checkBonus({ ...base, policyEnds: '2026-09-28' }, now).why, 'earned');
assert.equal(checkBonus({ ...base, policyEnds: '2026-09-27' }, now).why, 'lapsed');
assert.equal(daysLeft('', now), null);

// Own-damage cover.
assert.deepEqual(ownDamage({ premium: 10000, bonus: 50, idv: 101000, deductible: 1000 }), { premium: 5000, most: 100000, years: 20 });
assert.equal(ownDamage({ premium: 0, bonus: 0, idv: 1, deductible: 0 }).years, null);

// The reminder lands 30 days before, across a year end, with nothing personal in it.
const ics = renewalReminder('2027-01-15', 'car', 'https://example.test/renewal')!;
assert.match(ics, /DTSTART;VALUE=DATE:20261216\r\n/);
assert.match(ics, /DTEND;VALUE=DATE:20261217\r\n/);
assert.equal(renewalReminder('soon', 'car', ''), null);

assert.equal(kindOf('TAXI'), 'taxi');
assert.equal(kindOf('BUS'), 'passenger');
assert.equal(kindOf(undefined), 'car');

// Every guide link in the life cycle leads to a guide that exists.
for (const kind of kinds) {
  const stages = coverCycle(kind);
  assert.equal(stages.length, 5);
  for (const s of stages) {
    const slug = s.link.href.match(/^\/learn\/(.+)/)?.[1];
    if (slug) assert.ok(KNOWLEDGE.some((k) => k.id === slug), `missing guide ${slug}`);
  }
}
for (const k of KNOWLEDGE) for (const q of k.followUps ?? []) assert.ok(KNOWLEDGE.some((x) => x.question === q), `${k.id}: no guide called "${q}"`);
console.log('renewal: ok');
