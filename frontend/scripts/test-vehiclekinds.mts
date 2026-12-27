/** Bikes and commercial vehicles in the claim check, saved vehicles and fleet triage. Run: npm run test:kinds */
import assert from 'node:assert/strict';
import { BODY_LABEL, bodyTypeOf, type BodyType } from '../src/lib/bodyType.ts';
import { analyzeClaim, type PolicyInputs, reasoningSteps, type RepairLine, threeYearBreakEven, threeYearSaving, totalLines } from '../src/lib/claimCheck.ts';
import { converse, EMPTY_TALK, toSituation } from '../src/lib/claimTalk.ts';
import { isImt21Line, partsFor } from '../src/lib/damageParts.ts';
import { defaultDeductible, toFleetVehicle } from '../src/lib/fleet.ts';
import { planFleet } from '../src/lib/triage.ts';
import { BODIES, isCommercial, KIND_IDS, KINDS, kindOf, usageOf } from '../src/lib/vehicleKind.ts';

// Each kind survives being saved and read back. Older rows still make sense.
for (const k of KIND_IDS) assert.equal(kindOf({ usage_type: usageOf(k) }), k);
assert.equal(kindOf({}), 'car');
assert.equal(kindOf({ usage_type: 'BUS' }), 'passenger');
assert.equal(kindOf({ usage_type: 'OTHER_COMMERCIAL', make: 'Maruti Suzuki', model: 'Dzire' }), 'taxi');
assert.equal(kindOf({ usage_type: 'OTHER_COMMERCIAL', make: 'Tata', model: 'Ace Gold' }), 'goods');
assert.equal(isCommercial({ usage_type: 'TWO_WHEELER' }), false, 'a private bike has a white plate');
assert.equal(isCommercial({ usage_type: 'PERSONAL' }), false);
assert.equal(isCommercial({ usage_type: 'GOODS_CARRIER' }), true);

// Drawings. Bike names clash with car names, so they count only for two-wheelers.
const drawn = (usage_type: string, make: string, model: string, want: BodyType) => assert.equal(bodyTypeOf({ usage_type, make, model }), want, `${make} ${model}`);
drawn('TWO_WHEELER', 'Honda', 'Activa 6G', 'scooter');
drawn('TWO_WHEELER', 'TVS', 'Jupiter', 'scooter');
drawn('TWO_WHEELER', 'Ola', 'S1 Pro', 'scooter');
drawn('TWO_WHEELER', 'Honda', 'City', 'motorcycle');
drawn('TWO_WHEELER', 'Royal Enfield', 'Classic 350', 'motorcycle');
drawn('TWO_WHEELER', 'Bajaj', 'Pulsar', 'motorcycle');
drawn('PERSONAL', 'Honda', 'City', 'sedan');
drawn('PASSENGER_COMMERCIAL', 'Bajaj', 'RE Compact', 'auto');
drawn('PASSENGER_COMMERCIAL', 'Tata', 'Starbus', 'bus');
drawn('GOODS_CARRIER', 'Eicher', 'Pro 2049', 'truck');
drawn('GOODS_CARRIER', 'Tata', 'Ace Gold', 'minitruck');

// Parts: unique ids, drawn inside the frame and far enough apart to tap, and IMT 21 only where it applies.
for (const kind of KIND_IDS) for (const body of [...BODIES[kind], ...(Object.keys(BODY_LABEL) as BodyType[])]) {
  const parts = partsFor(kind, body);
  assert.equal(new Set(parts.map((p) => p.id)).size, parts.length, `${kind} ${body}`);
  assert.ok(parts.some((p) => p.category === 'labour'));
  if (!KINDS[kind].imt21) assert.ok(parts.every((p) => !p.imt21), `${kind} ${body}`);
  const side = body === 'motorcycle' || body === 'scooter';
  const [w, h] = side ? [313, 196] : [260, 416];
  const spots = parts.filter((p) => p.x >= 0);
  for (const [i, a] of spots.entries()) {
    assert.ok(a.x <= 95 && a.y <= 96, a.id);
    for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(((a.x - b.x) * w) / 100, ((a.y - b.y) * h) / 100) >= 26, `${kind} ${body}: ${a.id} and ${b.id} overlap`);
  }
}

// Lines on a workshop quote, by their words.
for (const l of ['Head lamp assy LH', 'Front bumper', 'Tyre 145R12', 'Mudguard', 'Bonnet', 'Side panel', 'Painting charges', 'Tail light']) assert.ok(isImt21Line('goods', l), l);
for (const l of ['Windshield glass', 'Load body repair', 'Radiator', 'Chassis straightening', 'Labour']) assert.ok(!isImt21Line('goods', l), l);
assert.ok(!isImt21Line('car', 'Front bumper') && !isImt21Line('taxi', 'Front bumper') && !isImt21Line('bike', 'Head lamp'));

// Worked by hand: a 3.5-year-old goods vehicle, so metal loses 25% and plastic 50%.
const policy: PolicyInputs = { vehicleAgeYears: 3.5, idv: 600000, deductible: 500, ncbPercentage: 25, zeroDep: false, nextYearPremium: 13000, kind: 'goods' };
const bill: RepairLine[] = [
  { category: 'metal', cost: 20000 }, // load body
  { category: 'labour', cost: 5000 },
  { category: 'metal', cost: 8000, imt21: true }, // bumper
  { category: 'plastic', cost: 6000, imt21: true }, // lamp
  { category: 'labour', cost: 4000, imt21: true }, // paint
];
const without = await analyzeClaim(policy, bill);
// 20,000 - 25% + 5,000 = 20,000, less the 500 deductible. The other 18,000 is not covered.
assert.equal(without.not_covered_deduction, 18000);
assert.equal(without.estimated_payout, 19500);
assert.equal(without.rule_version, 'MOTOR_INDIA_2026_V1_IMT');
const withAddOn = await analyzeClaim({ ...policy, imt23: true }, bill);
// Plus half of (6,000 + 3,000 + 4,000) = 6,500, with no deductible on it.
assert.equal(withAddOn.imt23_payment, 6500);
assert.equal(withAddOn.estimated_payout, 26000);
// The same bill on a taxi or car is not limited: 43,000 - 10,000 depreciation - 500.
for (const kind of ['taxi', 'car', 'bike', undefined] as const) {
  const r = await analyzeClaim({ ...policy, kind }, bill);
  assert.equal(r.estimated_payout, 32500, String(kind));
  assert.equal(r.rule_version, 'MOTOR_INDIA_2026_V1');
}

// The working shown adds up to the payout.
for (const [r, p] of [[without, policy], [withAddOn, { ...policy, imt23: true }]] as const) {
  const steps = reasoningSteps(r, p);
  assert.equal(steps.filter((s) => s.kind !== 'result').reduce((n, s) => n + s.amount, 0), r.estimated_payout);
  assert.ok(steps.some((s) => /IMT 23/.test(s.label)));
}

// At the break-even bill, three years of claiming and paying cost the same.
for (const [p, lines] of [[policy, bill], [{ ...policy, imt23: true }, bill], [{ ...policy, imt23: true, deductible: 5000 }, [{ category: 'plastic', cost: 9000, imt21: true }, { category: 'metal', cost: 300 }]]] as [PolicyInputs, RepairLine[]][]) {
  const r = await analyzeClaim(p, lines);
  const at = threeYearBreakEven(r, p.deductible);
  const again = await analyzeClaim(p, lines.map((l) => ({ ...l, cost: (l.cost * at) / r.total_estimate })));
  assert.ok(Math.abs(threeYearSaving(again)) < 1, `break-even ${at}: ${threeYearSaving(again)}`);
}
assert.equal(threeYearBreakEven(await analyzeClaim(policy, totalLines('goods', 9000, 'plastic')), 500), Infinity, 'never worth claiming for parts that are not covered');

// Fleet triage and the claim check give the same payout for the same vehicle and bill.
for (const usage_type of ['PERSONAL', 'TWO_WHEELER', 'TAXI', 'GOODS_CARRIER', 'PASSENGER_COMMERCIAL']) for (const imt23 of [false, true]) for (const material of ['metal', 'plastic', 'mixed'] as const) {
  const v = { id: 'v', registration_number: 'KA01AB1', make: 'X', model: 'Y', manufacture_year: new Date().getFullYear() - 3, usage_type, idv: 600000, ncb_percentage: 25, od_premium: 13000, is_demo: false };
  const f = toFleetVehicle(v, { v: { imt23 } });
  assert.equal(f.deductible, defaultDeductible(v));
  const plan = planFleet([f], [{ id: 'i', vehicleId: 'v', description: '', amount: 40000, material, daysOffRoad: 0 }]);
  const kind = kindOf(v);
  const check = await analyzeClaim({ ...policy, kind, imt23, vehicleAgeYears: f.ageYears, deductible: f.deductible }, totalLines(kind, 40000, material));
  assert.ok(Math.abs(plan.vehicles[0].incidents[0].insurerPays - check.estimated_payout) < 0.01, `${usage_type} ${imt23} ${material}`);
}

// The assistant argues from the commercial figures, and never sends them to the optional AI service.
const said = converse('At what bill should I claim?', EMPTY_TALK, { kind: 'claim-result', result: without, policy, items: bill });
assert.match(said.reply.paragraphs[0], new RegExp(Math.round(threeYearBreakEven(without, 500)).toLocaleString('en-IN')));
assert.equal(toSituation(said.talk.facts), undefined);
console.log('vehicle kinds: ok');
