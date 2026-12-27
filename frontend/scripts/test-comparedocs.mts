/** The result must never sound more certain than the checks behind it. */
import assert from 'node:assert/strict';
import { headline, readingNotes, type CheckStatus, type CompareCheck } from '../src/lib/compareDocs.ts';

const checks = (...statuses: CheckStatus[]) => statuses.map((status, i): CompareCheck => ({ id: String(i), title: 't', status, summary: '', sides: [] }));

assert.equal(headline(checks('agrees', 'differs')), '1 thing doesn’t match');
assert.equal(headline(checks('differs', 'differs', 'unsure')), '2 things don’t match');
assert.match(headline(checks('agrees', 'unsure')), /need your eyes/);
assert.match(headline(checks('agrees', 'missing')), /No mismatches in what we could compare/);
assert.match(headline(checks('missing')), /couldn’t find anything/);
assert.match(headline([]), /couldn’t find anything/);

const doc = { filename: 'a.pdf', ocr_used: false, total_pages: 2, pages_read: 2 };
assert.deepEqual(readingNotes({ policy: doc }), []);
assert.equal(readingNotes({ policy: { ...doc, ocr_used: true, total_pages: 8, pages_read: 3 } }).length, 2);
assert.match(readingNotes({ settlement: { ...doc, pages_read: 1 } })[0], /first 1 of 2 pages of the settlement letter/);
console.log('compare docs: ok');
