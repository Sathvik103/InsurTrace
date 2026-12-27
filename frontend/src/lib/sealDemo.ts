/**
 * The integrity log in miniature, for the System page. Uses the server's rules
 * (backend/services/hash_chain.py) on three made-up records, so the hashes shown are real.
 */

export interface DemoRecord {
  claim: string;
  amount: number;
}
export interface Entry {
  seq: number;
  dataHash: string;
  prevHash: string;
  hash: string;
}
export type Tamper = 'none' | 'record' | 'seal';

export const ORIGINAL: DemoRecord[] = [
  { claim: 'Bumper', amount: 12000 },
  { claim: 'Door', amount: 18500 },
  { claim: 'Windscreen', amount: 9400 },
];
export const EDITED_AMOUNT = 81500;
const GENESIS = '0'.repeat(64);

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const fingerprint = (r: DemoRecord) => sha256(JSON.stringify({ amount: r.amount, claim: r.claim }));
const entryHash = (seq: number, dataHash: string, prevHash: string) => sha256(JSON.stringify([seq, 'demo-car', 'CLAIM_CREATED', `demo-${seq}`, dataHash, '2026-01-01', prevHash]));

export async function seal(records: DemoRecord[]): Promise<Entry[]> {
  const log: Entry[] = [];
  for (const [i, r] of records.entries()) {
    const seq = i + 1;
    const dataHash = await fingerprint(r);
    const prevHash = log[i - 1]?.hash ?? GENESIS;
    log.push({ seq, dataHash, prevHash, hash: await entryHash(seq, dataHash, prevHash) });
  }
  return log;
}

/** What a check finds after someone edits record 2, and then also rewrites its log entry. */
export async function tamper(kind: Tamper) {
  const log = await seal(ORIGINAL);
  const records = ORIGINAL.map((r, i) => (kind !== 'none' && i === 1 ? { ...r, amount: EDITED_AMOUNT } : r));
  const now = await Promise.all(records.map(fingerprint));
  if (kind === 'seal') log[1] = { ...log[1], dataHash: now[1], hash: await entryHash(2, now[1], log[1].prevHash) };
  return {
    records,
    log,
    now,
    /** Records that no longer match their sealed fingerprint. */
    changed: now.map((h, i) => h !== log[i].dataHash),
    /** Entries whose "previous" no longer matches the entry before them. */
    broken: log.map((e, i) => i > 0 && e.prevHash !== log[i - 1].hash),
  };
}
