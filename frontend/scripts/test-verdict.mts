/** Checks the plain-language verdict against the three-year cost. Run: npm run test:verdict */
import assert from 'node:assert/strict';
import { analyzeClaim, overallRecommendation, threeYearBreakEven, threeYearSaving, verdictFor } from '../src/lib/claimCheck.ts';

const check = (cost: number, ncb: number, premium = 15000, category: 'metal' | 'plastic' | 'glass' = 'glass') =>
  analyzeClaim({ vehicleAgeYears: 3, idv: 600000, deductible: 1000, ncbPercentage: ncb, zeroDep: false, nextYearPremium: premium }, [{ category, cost }]);

// 50% NCB, 13,000 glass: insurer pays 12,000. Next year's loss is 7,500, but three
// years cost 105% of 15,000 = 15,750, so claiming ends up 3,750 worse.
let r = await check(13000, 50);
assert.equal(r.recommendation, 'CLAIM');
assert.equal(threeYearSaving(r), -3750);
assert.equal(overallRecommendation(r), 'BORDERLINE');
assert.equal(verdictFor(r).tone, 'close');
assert.match(verdictFor(r).headline, /more over 3 years/);

// Close in the first year, clearly worse over three: pay yourself.
r = await check(9000, 50);
assert.equal(r.recommendation, 'BORDERLINE');
assert.equal(overallRecommendation(r), 'SELF-PAY');
assert.equal(verdictFor(r).tone, 'selfpay');

// A large repair is still a clear claim.
r = await check(90000, 50);
assert.equal(overallRecommendation(r), 'CLAIM');
assert.equal(verdictFor(r).tone, 'claim');

// When the insurer pays nothing, the summary says so.
r = await check(1500, 20, 15000, 'plastic');
assert.equal(r.estimated_payout, 0);
assert.match(verdictFor(r).summary, /pay nothing/);

// At the three-year break-even bill, claiming and paying cost the same.
r = await check(20000, 50, 15000, 'plastic');
assert.ok(Math.abs(threeYearSaving(await check(threeYearBreakEven(r, 1000), 50, 15000, 'plastic'))) < 0.01);

// The verdict never says "claim" when three years cost clearly more.
for (const ncb of [0, 20, 25, 35, 45, 50]) {
  for (let cost = 2000; cost <= 80000; cost += 1000) {
    const x = await check(cost, ncb, 15000, 'metal');
    if (verdictFor(x).tone === 'claim') assert.ok(threeYearSaving(x) >= -1000, `ncb ${ncb}, cost ${cost}`);
  }
}

console.log('verdict: all checks passed');
