/** Behavioural tests for the fleet optimiser (src/lib/triage.ts). Run: npm run test:triage */
import assert from 'node:assert/strict';
import { analyzeClaim, threeYearSaving } from '../src/lib/claimCheck.ts';
import { planFleet, planToCsv, parseIncidentsCsv, type FleetVehicle } from '../src/lib/triage.ts';

const car = (id: string, ncb: number, premium = 30000): FleetVehicle => ({
  id, label: `Car ${id}`, registration: `KA01AB${id}`, ageYears: 2, idv: 800000, ncb, zeroDep: false, premium, deductible: 1000, downtimePerDay: 2000,
});

// 1. Small incident alone: NCB loss (45% of 30,000 = 13,500) outweighs the payout -> pay directly.
let p = planFleet([car('1', 35)], [{ id: 'a', vehicleId: '1', description: 'scrape', amount: 6000, material: 'plastic', daysOffRoad: 1 }]);
assert.equal(p.vehicles[0].incidents[0].decision, 'PAY');
assert.equal(p.claims, 0);

// 2. Same small incident on a car that also has a big claim: NCB is lost anyway, so bundle it.
p = planFleet([car('1', 35)], [
  { id: 'a', vehicleId: '1', description: 'scrape', amount: 6000, material: 'plastic', daysOffRoad: 1 },
  { id: 'b', vehicleId: '1', description: 'front crash', amount: 90000, material: 'metal', daysOffRoad: 6 },
]);
assert.deepEqual(p.vehicles[0].incidents.map((i) => i.decision), ['CLAIM', 'CLAIM']);
assert.equal(p.vehicles[0].bundled, true);
assert.ok(p.planCost < p.payAllCost && p.planCost <= p.claimAllCost);
assert.equal(p.downtimeCost, 14000);

// 3. Zero NCB: claiming still forfeits the 20% bonus you would earn at renewal
//    (20% of 30,000 = 6,000), so a 20,000 metal repair is claimed (saves more than that).
//    Over three renewals the loss is 80% - 45% = 35%, or 10,500.
p = planFleet([car('2', 0)], [{ id: 'c', vehicleId: '2', description: 'door', amount: 20000, material: 'metal', daysOffRoad: 2 }]);
assert.equal(p.vehicles[0].incidents[0].decision, 'CLAIM');
assert.equal(p.ncbAtRisk, 10500);
assert.equal(p.vehicles[0].ncbLossNextYear, 6000);
assert.equal(planFleet([car('2', 0)], [p.vehicles[0].incidents[0].incident], 1).ncbAtRisk, 6000);

// 4. The plan is never worse than claiming everything or paying everything.
const vs = [car('1', 50, 42000), car('2', 20, 12000), car('3', 0, 9000)];
for (let t = 0; t < 200; t++) {
  const inc = Array.from({ length: 1 + (t % 5) }, (_, k) => ({ id: `${t}-${k}`, vehicleId: vs[(t + k) % 3].id, description: 'x', amount: 1000 + ((t * 7919 + k * 104729) % 120000), material: (['metal', 'plastic', 'glass', 'labour', 'mixed'] as const)[(t + k) % 5], daysOffRoad: k }));
  const q = planFleet(vs, inc);
  assert.ok(q.planCost <= q.claimAllCost + 0.01 && q.planCost <= q.payAllCost + 0.01, `case ${t}`);
}

// 5. CSV import maps registrations and reports bad rows.
const csv = parseIncidentsCsv('registration,description,amount,material,days_off_road\nKA01AB1,bumper,12000,plastic,2\nXX00ZZ9999,ghost,100,metal,0\nKA-01-AB-2,door,abc,metal,1', vs);
assert.equal(csv.incidents.length, 1);
assert.equal(csv.errors.length, 2);

// 6. The plan matches a brute-force search over every claim/pay combination.
for (let t = 0; t < 300; t++) {
  const v = { ...vs[t % 3], zeroDep: t % 4 === 0, deductible: 1000 + (t % 3) * 2000 };
  const inc = Array.from({ length: 1 + (t % 8) }, (_, k) => ({ id: `${k}`, vehicleId: v.id, description: 'x', amount: 500 + ((t * 7919 + k * 104729) % 40000), material: (['metal', 'plastic', 'glass', 'labour', 'mixed'] as const)[(t + k) % 5], daysOffRoad: 0 }));
  const { incidents: plans, ncbLoss, planCost } = planFleet([v], inc).vehicles[0];
  let best = Infinity;
  for (let mask = 0; mask < 1 << inc.length; mask++) {
    best = Math.min(best, plans.reduce((c, x, k) => c + (mask & (1 << k) ? x.claimOutOfPocket : x.incident.amount), mask ? ncbLoss : 0));
  }
  assert.ok(Math.abs(planCost - best) < 0.02, `brute force case ${t}: ${planCost} vs ${best}`);
}

// 7. Long incident lists are planned and totalled exactly.
const many = Array.from({ length: 40 }, (_, k) => ({ id: `${k}`, vehicleId: '1', description: 'x', amount: 30000, material: 'metal' as const, daysOffRoad: 0 }));
p = planFleet([car('1', 35)], many);
assert.equal(p.claims, 40);
assert.equal(p.claimAllCost, p.planCost);

// 8. Quoted CSV cells keep their commas: "1,20,000" is 120000, never 1.
const quoted = parseIncidentsCsv('\uFEFFregistration,description,amount,material,days_off_road\r\nKA01AB1,"Bumper, left","1,20,000",plastic,2\r\n', vs);
assert.deepEqual(quoted.errors, []);
assert.equal(quoted.incidents[0].description, 'Bumper, left');
assert.equal(quoted.incidents[0].amount, 120000);

// 9. Exported text is quoted and cannot run as a spreadsheet formula.
const exported = planToCsv(planFleet([car('1', 35)], [{ ...many[0], description: '=HYPERLINK("x"), door' }]));
assert.ok(exported.includes(`"'=HYPERLINK(""x""), door"`));

// 10. A single incident gets the same answer as the claim check over three years.
for (const ncb of [0, 20, 25, 35, 45, 50]) {
  for (let amount = 2000; amount <= 60000; amount += 2000) {
    const v = car('1', ncb);
    const check = await analyzeClaim({ vehicleAgeYears: v.ageYears, idv: v.idv, deductible: v.deductible, ncbPercentage: ncb, zeroDep: false, nextYearPremium: v.premium }, [{ category: 'metal', cost: amount }]);
    const plan = planFleet([v], [{ ...many[0], amount }]);
    assert.equal(plan.claims === 1, threeYearSaving(check) > 0.005, `ncb ${ncb}, amount ${amount}`);
  }
}

console.log('triage: all checks passed');
