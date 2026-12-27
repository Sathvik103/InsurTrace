/** The repair-quote X-ray and workshop estimate, for every type of vehicle. Run: npm run test:xray */
import assert from 'node:assert/strict';
import { analyzeClaim, type PartCategory } from '../src/lib/claimCheck.ts';
import { KIND_IDS, KINDS, type VehicleKind } from '../src/lib/vehicleKind.ts';
import { newLine, SAMPLES, xray, type XPolicy } from '../src/lib/xray.ts';

const sample = (kind: VehicleKind) => SAMPLES[kind].lines.map((l) => newLine(l.label, l.category, l.cost));
const policy = (kind: VehicleKind, more: Partial<XPolicy> = {}): XPolicy => ({ ageYears: 3, deductible: KINDS[kind].deductible ?? 0, zeroDep: false, idv: SAMPLES[kind].idv, kind, ...more });
const near = (a: number, b: number, why: string) => assert.ok(Math.abs(a - b) < 0.01, `${why}: ${a} vs ${b}`);

// Worked by hand. Car: 50% of 24,400 plastic, 15% of 21,500 metal, then the deductible.
const car = xray(sample('car'), policy('car'));
near(car.insurerPays, 64500 - 12200 - 3225 - 1000, 'car');
assert.equal(car.notCovered, 0);
assert.equal(car.youPayWithImt23, undefined);
assert.ok(car.lines.every((l) => !l.limited), 'IMT 21 never touches a car');

// Truck: only the load body and labour are covered; then half of the rest after depreciation.
const truck = xray(sample('goods'), policy('goods'));
near(truck.insurerPays, 20000 * 0.85 + 5000 - 500, 'truck without IMT 23');
near(truck.notCovered, 18000, 'bumper, lamps and paint');
const with23 = xray(sample('goods'), policy('goods', { imt23: true }));
near(with23.insurerPays, 21500 + (8000 * 0.85 + 6000 * 0.5 + 4000) / 2, 'truck with IMT 23');
near(truck.youPayWithImt23!, with23.youPay, 'the IMT 23 hint is the real figure');
assert.equal(with23.youPayWithImt23, undefined);

// The user's tick wins over the words on the line.
const [body, ...rest] = sample('goods');
near(xray([{ ...body, imt21: true }, ...rest], policy('goods')).insurerPays, 4500, 'ticked by hand');
near(xray([body, { ...rest[0], imt21: false }, ...rest.slice(1)], policy('goods')).insurerPays, 21500 + 6800, 'unticked by hand');
assert.equal(xray([{ ...body, imt21: true }], policy('taxi')).lines[0].limited, false, 'a tick left over from a truck means nothing on a taxi');

// Every type, age and cover: lines add up to the total, and the answer is the claim check's.
let checked = 0;
for (const kind of KIND_IDS) for (const ageYears of [0, 1.5, 3, 6, 12]) for (const zeroDep of [false, true]) for (const imt23 of [false, true]) {
  const p = policy(kind, { ageYears, zeroDep, imt23, idv: 5_000_000 });
  const r = xray(sample(kind), p);
  const why = `${kind} ${ageYears} zeroDep=${zeroDep} imt23=${imt23}`;
  near(r.insurerPays + r.youPay, r.total, why);
  near(r.lines.reduce((s, l) => s + l.youShare, 0), r.depreciation + r.notCovered, why);
  near(r.lines.reduce((s, l) => s + l.youShare, 0) + r.deductible, r.youPay, why);
  const check = await analyzeClaim(
    { vehicleAgeYears: ageYears, idv: p.idv, deductible: p.deductible, ncbPercentage: 0, zeroDep, nextYearPremium: 0, kind, imt23 },
    r.lines.map((l) => ({ category: l.category as PartCategory, cost: l.cost, imt21: l.limited })),
  );
  near(r.insurerPays, check.estimated_payout, why);
  checked++;
}
console.log(`X-ray: ok (${checked} combinations match the claim check)`);
