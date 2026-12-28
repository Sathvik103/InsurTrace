/** Affected parcels: who gets the button, what is asked, and the words shown. Run: npm run test:parcels */
import assert from 'node:assert/strict';
import { type AffectedParcels, canShowParcels, due, explain, headline, mix, parcelsPath, TookTooLong, untilReady } from '../src/lib/parcels.ts';

const pickup = { id: 'V-COMM-201', make: 'Mahindra', model: 'Bolero Maxi Truck', usage_type: 'GOODS_CARRIER', registration_number: 'KA04C8821' };

// 1. Only goods vehicles that are off the road.
assert.equal(canShowParcels(pickup, 2), true);
assert.equal(canShowParcels(pickup, 0), false);
for (const usage_type of ['PERSONAL', 'TAXI', 'TWO_WHEELER', 'PASSENGER_COMMERCIAL']) assert.equal(canShowParcels({ ...pickup, usage_type }, 2), false, usage_type);

// 2. Nothing that identifies the vehicle is asked, and the same vehicle always gets the same sample truck.
const path = parcelsPath(pickup, 6);
assert.match(path, /^\/api\/v1\/fleet\/affected-parcels\?size=small&days=6&slot=\d{1,3}$/);
assert.ok(!path.includes('KA04') && !path.includes('V-COMM'));
assert.equal(parcelsPath(pickup, 6), path);
assert.notEqual(parcelsPath({ ...pickup, id: 'V-COMM-204' }, 6), path);
assert.match(parcelsPath({ ...pickup, make: 'Tata', model: 'LPT 1613 truck' }, 1), /size=medium/);

// 3. Asks again until the answer is in, and gives up at the limit.
const ready: AffectedParcels = {
  status: 'ready', truck: { plate: 'MH 00 PB 0001', size: '14 ft', home: 'Mumbai' }, days: 3,
  trips: [{ route: ['Mumbai', 'Pune'], leaves_at: '', under_way: true }, { route: ['Pune', 'Mumbai'], leaves_at: '', under_way: false }],
  parcels: { total: 8, express: 1, standard: 1, economy: 6, on_board: 1, most_urgent: [] }, past_timetable: false, open_url: 'https://pb.example',
};
let asked = 0;
let clock = 0;
const later = async () => (++asked < 4 ? { status: 'waiting' as const } : ready);
assert.equal(await untilReady(later, async () => void (clock += 3), 100, () => clock), ready);
assert.equal(asked, 4);
clock = 0;
await assert.rejects(untilReady(async () => ({ status: 'waiting' }), async () => void (clock += 3), 10, () => clock), TookTooLong);
await assert.rejects(untilReady(async () => { throw new Error('down'); }, async () => {}, 10, () => 0), /down/);

// 4. Plain sentences, right for one and for none.
assert.equal(headline(ready), '8 parcels would lose their ride');
assert.equal(explain(ready), 'If this sample 14 ft truck from Mumbai went off the road for 3 days: 2 trips would stop, 1 of them already under way. 1 parcel is on the truck now.');
const one = { ...ready, days: 1, trips: [ready.trips[1]], parcels: { ...ready.parcels, total: 1, on_board: 0 } };
assert.equal(headline(one), '1 parcel would lose its ride');
assert.equal(explain(one), 'If this sample 14 ft truck from Mumbai went off the road for 1 day: 1 trip would stop.');
const none = { ...one, trips: [], parcels: { ...one.parcels, total: 0 } };
assert.equal(headline(none), 'No parcels would lose their ride');
assert.match(explain(none), /No trips fall in that time\.$/);
assert.equal(mix(ready.parcels), '1 express, 1 standard, 6 economy');
assert.equal(mix({ ...ready.parcels, express: 0, standard: 1200 }), '1,200 standard, 6 economy');
assert.deepEqual([-2, 0.4, 1, 14.2, 47, 58.8].map(due), ['overdue', 'due within the hour', 'due in 1 hour', 'due in 14 hours', 'due in 47 hours', 'due in 2 days']);

console.log('affected parcels: all checks passed');
