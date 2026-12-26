/**
 * The free-tier API sleeps after 15 idle minutes and takes about half a minute to
 * wake. Opening the site wakes it, and requests wait here until it answers, so
 * nothing is sent to a sleeping server and then given up on.
 */

import { KEYS } from '@/lib/storage';

/** Under the host's 15 idle minutes, so "seen recently" really means awake. */
const FRESH_MS = 10 * 60_000;
const GIVE_UP_MS = 90_000;
const RETRY_MS = 2_000;

const base = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, '') || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8000');
/** A local API never sleeps: if it doesn't answer it isn't running. */
const sleeps = !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);

let seenAt = 0;
let waking: Promise<boolean> | null = null;
let waiting = 0;
const listeners = new Set<(waiting: boolean) => void>();

function lastSeen(): number {
  if (seenAt) return seenAt;
  try {
    return Number(sessionStorage.getItem(KEYS.serverSeen)) || 0;
  } catch {
    return 0;
  }
}

function setSeen(at: number) {
  seenAt = at;
  try {
    sessionStorage.setItem(KEYS.serverSeen, String(at));
  } catch {}
}

/** Any answer from the API proves it is awake. */
export const markAwake = () => setSeen(Date.now());
/** After a timeout or a dropped connection, check again before the next request. */
export const markUnknown = () => setSeen(0);

const isAwake = () => Date.now() - lastSeen() < FRESH_MS;

async function ping(): Promise<boolean> {
  const deadline = Date.now() + GIVE_UP_MS;
  for (;;) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), Math.max(0, deadline - Date.now()));
    try {
      const res = await fetch(`${base}/health`, { cache: 'no-store', signal: abort.signal });
      if (res.ok) {
        markAwake();
        return true;
      }
    } catch {
      // Asleep hosts can refuse or drop the first requests. Keep asking.
    } finally {
      clearTimeout(timer);
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!sleeps || offline || Date.now() + RETRY_MS >= deadline) return false;
    await new Promise((r) => setTimeout(r, RETRY_MS));
  }
}

/** Resolves true once the API answers, false if it never does. Everyone who asks shares one check. */
export function wakeServer(): Promise<boolean> {
  if (!base || isAwake()) return Promise.resolve(Boolean(base));
  waking ??= ping().finally(() => {
    waking = null;
  });
  return waking;
}

/** Holds a request until the API is awake, and lets the page say why it is waiting. */
export async function waitForServer(signal?: AbortSignal | null): Promise<void> {
  if (isAwake()) return;
  if (++waiting === 1) listeners.forEach((l) => l(true));
  let stop = () => {};
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal?.reason);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
  try {
    await Promise.race([wakeServer(), aborted]);
  } finally {
    signal?.removeEventListener('abort', stop);
    if (--waiting === 0) listeners.forEach((l) => l(false));
  }
}

export function onServerWait(listener: (waiting: boolean) => void): () => void {
  listeners.add(listener);
  if (waiting) listener(true);
  return () => void listeners.delete(listener);
}
