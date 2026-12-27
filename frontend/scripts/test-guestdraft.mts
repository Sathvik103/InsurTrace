/** A guest's answers must survive sign-in, and must not outlive their use. */
import assert from 'node:assert/strict';

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
const { saveDraft, readDraft, clearDraft, SIGN_IN_TO_RESUME } = await import('../src/lib/guestDraft.ts');
const { KEYS } = await import('../src/lib/storage.ts');

const HOUR = 3600_000;
const draft = {
  step: 3, year: '2021', idv: '600000', mode: 'parts' as const, costs: { front_bumper: '12000' }, total: '', material: 'mixed' as const,
  docItems: [], ncb: 35, deductible: '1000', zeroDep: 'no' as const, premium: '14000',
};

assert.equal(readDraft(), null, 'nothing saved, nothing restored');

saveDraft(draft, 0);
assert.deepEqual(readDraft(23 * HOUR), draft, 'every answer comes back');
assert.deepEqual(readDraft(23 * HOUR), draft, 'reading does not use it up, so a refresh is safe');
assert.equal(readDraft(24 * HOUR), null, 'gone after a day');
assert.equal(store.size, 0, 'and removed from the device');

saveDraft(draft, 0);
clearDraft();
assert.equal(readDraft(1), null);

const truck = { ...draft, kind: 'goods' as const, body: 'truck' as const, imt23: 'unsure' as const };
saveDraft(truck, 0);
assert.deepEqual(readDraft(1), truck, 'the type of vehicle comes back too');

for (const bad of ['{', '{}', '[]', JSON.stringify({ savedAt: 0, draft: { ...draft, costs: { front_bumper: 5 } } }), JSON.stringify({ savedAt: 0, draft: { ...draft, step: 9 } }), JSON.stringify({ savedAt: 0, draft: { ...draft, kind: 'boat' } }), JSON.stringify({ savedAt: 0, draft: { ...draft, kind: 'bike', body: 'bus' } }), JSON.stringify({ savedAt: 0, draft: { ...draft, docItems: [null] } }), JSON.stringify({ savedAt: 0, draft: { ...draft, docItems: [{ label: 'Paint', category: 'labour', cost: '1', imt21: 'yes' }] } })]) {
  store.set(KEYS.guestDraft, bad);
  assert.equal(readDraft(1), null, `damaged draft ignored: ${bad.slice(0, 30)}`);
  assert.equal(store.size, 0);
}

// The sign-in page only follows same-site paths; this one has to qualify and keep its query.
const next = new URL(SIGN_IN_TO_RESUME, 'https://x.test').searchParams.get('next');
assert.equal(next, '/decision?resume=1');
// A corrected IMT 23 tick on an uploaded line is kept.
const ticked = { ...draft, docItems: [{ label: 'Labour and paint', category: 'labour' as const, cost: '5000', imt21: false }] };
saveDraft(ticked);
assert.deepEqual(readDraft(), ticked);
console.log('guest draft: ok');
