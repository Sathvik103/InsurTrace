/** The System page's sealing demo must show what the real log would show. */
import assert from 'node:assert/strict';
import { seal, tamper, ORIGINAL } from '../src/lib/sealDemo.ts';

const clean = await tamper('none');
assert.deepEqual(clean.changed, [false, false, false]);
assert.deepEqual(clean.broken, [false, false, false]);
assert.equal(clean.log[0].prevHash, '0'.repeat(64));
assert.match(clean.log[2].hash, /^[0-9a-f]{64}$/);
assert.deepEqual(await seal(ORIGINAL), clean.log, 'the same records always give the same log');

const edited = await tamper('record');
assert.deepEqual(edited.changed, [false, true, false], 'editing a record shows on that record');
assert.deepEqual(edited.broken, [false, false, false]);

const covered = await tamper('seal');
assert.deepEqual(covered.changed, [false, false, false], 'the record now matches its rewritten seal');
assert.deepEqual(covered.broken, [false, false, true], 'but the next entry gives it away');
console.log('seal demo: ok');
