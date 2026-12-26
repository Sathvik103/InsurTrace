import assert from 'node:assert/strict';
import { gstRate, withGst } from '../src/lib/quoteGst.ts';

const items = [{ label: 'Bumper', cost: 14800 }, { label: 'Glass', cost: 11200 }, { label: 'Labour', cost: 7400 }];
const rate = gstRate(33400, 6012)!;
assert.equal(Math.round(rate * 100), 18);

const taxed = withGst(items, rate);
assert.equal(taxed.reduce((s, i) => s + i.cost, 0), 39412, 'items add up to the printed total');
assert.deepEqual(taxed.map((i) => i.label), ['Bumper', 'Glass', 'Labour']);
assert.equal(items[0].cost, 14800, 'the original prices are untouched');

// Rounding never drifts, whatever the prices.
const odd = Array.from({ length: 37 }, (_, i) => ({ cost: 333 + i * 7 }));
const sum = odd.reduce((s, i) => s + i.cost, 0);
assert.equal(withGst(odd, 0.18).reduce((s, i) => s + i.cost, 0), Math.round(sum * 1.18));

assert.equal(gstRate(33400, null), null);
assert.equal(gstRate(0, 500), null);
assert.equal(gstRate(10000, 9000), null, 'an impossible rate means a misread document');
console.log('quote GST: all checks passed');
