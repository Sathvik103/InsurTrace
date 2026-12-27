/** Requests wait for a sleeping API, share one wake-up, and never hang for ever. */
import assert from 'node:assert/strict';
import { mock } from 'node:test';

process.env.NEXT_PUBLIC_API_URL = 'https://api.example.test';
let load = 0;
const fresh = () => import(`../src/lib/wake.ts?n=${load++}`) as Promise<typeof import('../src/lib/wake.ts')>;
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

let calls = 0;
let answer: (signal: AbortSignal) => Promise<Response>;
globalThis.fetch = ((_: string, init: RequestInit) => { calls++; return answer(init.signal!); }) as typeof fetch;
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });

const pass = async (ms: number) => { for (let t = 0; t < ms; t += 1000) { mock.timers.tick(1000); await settle(); } };
const state = (p: Promise<unknown>) => { const s = { done: false }; p.then(() => (s.done = true), () => (s.done = true)); return s; };

// A 40 s wake-up: refused at first, then held. Two requests wait, one check is shared.
{
  const w = await fresh();
  const events: boolean[] = [];
  w.onServerWait((x) => events.push(x));
  const start = Date.now();
  answer = async () => { if (Date.now() - start < 40_000) throw new TypeError('Failed to fetch'); return new Response('{}'); };
  const a = state(w.waitForServer()), b = state(w.waitForServer());
  await pass(35_000);
  assert.ok(!a.done && !b.done, 'still waiting after 35 s, past the old 30 s limit');
  await pass(8_000);
  assert.ok(a.done && b.done);
  assert.deepEqual(events, [true, false], 'one message shown, then cleared');
  assert.ok(calls <= 22, `one shared check, not one per request (${calls})`);

  calls = 0;
  await w.waitForServer();
  assert.equal(calls, 0, 'an awake server is not checked again');
  await pass(11 * 60_000);
  answer = async () => new Response('{}');
  await w.waitForServer();
  assert.equal(calls, 1, 'after ten quiet minutes it is checked again');
  w.markUnknown();
  await w.waitForServer();
  assert.equal(calls, 2, 'and after a dropped connection');
}

// A server that never answers does not hold the request for ever.
{
  const w = await fresh();
  answer = (signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted'))));
  const a = state(w.waitForServer());
  await pass(85_000);
  assert.ok(!a.done);
  await pass(10_000);
  assert.ok(a.done);
}

// Leaving the page stops the wait at once.
{
  const w = await fresh();
  const gone = new AbortController();
  const p = w.waitForServer(gone.signal);
  gone.abort(new Error('left'));
  await assert.rejects(p, /left/);
}

// A local API never sleeps, so it is asked once.
{
  process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8000';
  const w = await fresh();
  calls = 0;
  answer = async () => { throw new TypeError('refused'); };
  await w.waitForServer();
  assert.equal(calls, 1);
}
console.log('wake: ok');
