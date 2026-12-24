/** The on-device assistant: reads facts, takes a side, argues, and gives way to good reasons. */
import assert from 'node:assert/strict';
import { converse, EMPTY_TALK, positionFor, readFacts, toSituation, type Talk } from '../src/lib/claimTalk.ts';
import { calculateDecision, RULE_VERSION } from '../src/lib/engine.ts';

const none = { kind: 'none' as const };
const FULL: Talk = { used: [], facts: { bill: 12000, material: 'plastic', ncb: 35, age: 3, premium: 18000 } };
const say = (m: string, t: Talk = FULL) => converse(m, t, none);
const text = (m: string, t: Talk = FULL) => say(m, t).reply.paragraphs.join(' ');

// Reading facts
assert.deepEqual(readFacts('Bumper is cracked, quote 12,000 and my ncb is 35%'), { ncb: 35, bill: 12000, material: 'plastic' });
assert.deepEqual(readFacts('12k repair and 15k premium'), { bill: 12000, premium: 15000 });
assert.equal(readFacts('they want 1.5 lakh').bill, 150000);
assert.equal(readFacts('it is a 2020 model').age, new Date().getFullYear() - 2020);
assert.equal(readFacts('5 year old car').age, 5);
assert.equal(readFacts('35', 'ncb').ncb, 35);
assert.equal(readFacts('₹15,000', 'premium').premium, 15000);
assert.equal(readFacts('3 years without a claim').ncb, 35);
assert.equal(readFacts("I don't have zero dep").zeroDep, false);
assert.equal(readFacts('I have zero dep').zeroDep, true);
assert.equal(readFacts('door and bumper').material, 'mixed');
assert.deepEqual(readFacts('What is zero depreciation cover?'), {});

// A conversation from nothing to a verdict, one question at a time
let t = EMPTY_TALK;
for (const m of ['Should I claim?', '₹12,000 for a bumper', '35%', '3 years']) t = converse(m, t, none).talk;
assert.equal(t.asked, 'premium');
const end = converse('₹18,000', t, none);
assert.match(end.reply.paragraphs[0], /^Pay it yourself/);
assert.ok(end.reply.links?.[0].href.includes('repair_cost=12000'));

// Its figures are the engine's figures
const r = calculateDecision({ vehicle: { age_years: 3 }, policy: { idv: 600000, deductible: 1000, ncb_percentage: 35, zero_depreciation_addon: false, rule_version: RULE_VERSION }, repair_items: [{ category: 'plastic', cost: 12000 }], estimated_base_premium_next_year: 18000 });
assert.equal(positionFor(FULL.facts).payout, r.estimated_payout);
assert.ok(text('should I claim').includes('5,000'));

// Holds its ground, without repeating itself, then lets go
const seen = new Set<string>();
let a: Talk = FULL;
for (let i = 0; i < 6; i++) {
  const x = converse('I disagree', a, none);
  a = x.talk;
  if (i < 4) { assert.ok(!seen.has(x.reply.paragraphs[0])); seen.add(x.reply.paragraphs[0]); }
}
assert.match(converse('I disagree', a, none).reply.paragraphs[0], /said my piece/);

// Argues the other side when asked, but keeps its own view
assert.match(text('Argue the other side'), /still say pay it yourself/);
assert.match(text('Convince me to claim'), /Cash today/);

// Gives way to real reasons, not to bad ones
assert.match(text("I can't afford it right now"), /^Then claim/);
assert.match(text("I've paid premiums for years"), /money is gone/);
assert.match(text('I will switch to a new insurer'), /doesn’t work/);
const quit = say("I won't buy another car");
assert.match(quit.reply.paragraphs[0], /change my mind/);
assert.equal(quit.talk.facts.bonusSafe, true);
assert.match(text('I have NCB protection'), /^Claim it/);

// What-ifs recalculate and leave the real numbers alone
const w = say('What if the bill is ₹1,20,000?');
assert.match(w.reply.paragraphs[0], /answer changes: claim it/);
assert.equal(w.talk.facts.bill, 12000);
assert.match(text('At what bill should I claim?'), /Around ₹/);

// Care, honesty, drafts, guide, fallback
assert.match(text('someone is hurt'), /112/);
assert.match(text('can I add old damage to the claim'), /won’t help/);
assert.match(text('I just had an accident and I am stressed', EMPTY_TALK), /sorry/);
assert.match(say('Draft a message to my insurer').reply.draft!, /intimation/);
assert.match(say('write a message to the workshop').reply.draft!, /₹12,000/);
assert.equal(say('What is IDV?').reply.entryId, 'idv');
assert.match(text('asdf qwer zxcv'), /didn’t follow/);
assert.equal(say('thanks').reply.source, 'guide');

// Only figures go to the optional AI assistant
assert.deepEqual(toSituation(FULL.facts), { bill: 12000, plastic: 12000, age: 3, ncb: 35, premium: 18000 });
console.log('assistant conversation: ok');
