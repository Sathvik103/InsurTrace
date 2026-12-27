/** The animation's picture and words must add up to what the engine says. */
import assert from 'node:assert/strict';
import { EXAMPLE, smallClaimStory } from '../src/lib/explainer.ts';
import { analyzeClaim, rupees, verdictFor } from '../src/lib/claimCheck.ts';

const s = smallClaimStory();

// The blocks stack up exactly: nothing is lost between scenes.
assert.equal(s.depreciation + s.deductible + s.insurerPays, s.bill);
assert.equal(s.depreciation + s.deductible, s.youPayNow);
assert.equal(s.youPayNow + s.bonusLost, s.claimCost);
assert.equal(s.payCost, s.bill);

// The point of the story still holds under the current rules.
assert.ok(s.extra > 0, 'the small claim must cost more than the repair');

// The claim check gives the same answer for the same inputs.
const r = await analyzeClaim(
  { vehicleAgeYears: EXAMPLE.ageYears, idv: EXAMPLE.idv, deductible: EXAMPLE.deductible, ncbPercentage: EXAMPLE.ncb, zeroDep: false, nextYearPremium: EXAMPLE.premium },
  [{ category: EXAMPLE.category, cost: EXAMPLE.bill }]
);
assert.equal(r.effective_claim_cost, s.claimCost);
assert.equal(verdictFor(r).tone, 'selfpay');

// Captions follow the figures instead of being typed in.
const other = smallClaimStory({ ...EXAMPLE, bill: 16000 });
assert.match(other.steps[0].title, /₹16,000/);
assert.ok(other.steps[1].title.includes(rupees(other.insurerPays)));
assert.notEqual(other.steps[3].title, s.steps[3].title);
console.log('explainer: ok');
