/**
 * Keeps a guest's claim-check answers while they sign in, so nothing is typed twice.
 * Written only when they choose to sign in. It stays on this device, holds no name or
 * number plate, and is dropped after a day, once saved, or on sign-out.
 */

import type { PartCategory } from '@/lib/claimCheck';
import { KEYS } from '@/lib/storage';
import type { BodyType } from '@/lib/bodyType';
import { BODIES, KIND_IDS, type VehicleKind } from '@/lib/vehicleKind';

export interface GuestDraft {
  step: number;
  year: string;
  idv: string;
  mode: 'parts' | 'total';
  costs: Record<string, string>;
  total: string;
  material: 'metal' | 'plastic' | 'mixed';
  docItems: { label: string; category: PartCategory; cost: string; imt21?: boolean }[];
  ncb: number | null;
  deductible: string;
  zeroDep: 'yes' | 'no' | 'unsure' | null;
  premium: string;
  /** Missing from drafts saved before other vehicles were supported: those are cars. */
  kind?: VehicleKind;
  body?: BodyType;
  imt23?: 'yes' | 'no' | 'unsure' | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Where the claim check picks a draft back up, and the sign-in page that leads there. */
export const RESUME_PATH = '/decision?resume=1';
export const SIGN_IN_TO_RESUME = `/login?next=${encodeURIComponent(RESUME_PATH)}`;

export function saveDraft(draft: GuestDraft, now = Date.now()): boolean {
  try {
    localStorage.setItem(KEYS.guestDraft, JSON.stringify({ savedAt: now, draft }));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEYS.guestDraft);
  } catch {}
}

const isText = (v: unknown): v is string => typeof v === 'string';
const oneOf = (v: unknown, options: unknown[]) => options.includes(v);

function isDraft(d: GuestDraft): boolean {
  return (
    !!d && oneOf(d.step, [0, 1, 2, 3]) && [d.year, d.idv, d.total, d.deductible, d.premium].every(isText) &&
    oneOf(d.mode, ['parts', 'total']) && oneOf(d.material, ['metal', 'plastic', 'mixed']) && oneOf(d.zeroDep, ['yes', 'no', 'unsure', null]) &&
    oneOf(d.kind, [...KIND_IDS, undefined]) && oneOf(d.body, [...BODIES[d.kind ?? 'car'], undefined]) && oneOf(d.imt23, ['yes', 'no', 'unsure', null, undefined]) &&
    (d.ncb === null || typeof d.ncb === 'number') && Array.isArray(d.docItems) && d.docItems.every((i) => i && isText(i.label) && isText(i.category) && isText(i.cost) && oneOf(i.imt21, [true, false, undefined])) &&
    !!d.costs && typeof d.costs === 'object' && Object.values(d.costs).every(isText)
  );
}

/** The saved answers, or null when there are none, they are over a day old, or they are damaged. */
export function readDraft(now = Date.now()): GuestDraft | null {
  try {
    const raw = localStorage.getItem(KEYS.guestDraft);
    if (!raw) return null;
    const { savedAt, draft } = JSON.parse(raw);
    if (typeof savedAt === 'number' && now - savedAt < DAY_MS && isDraft(draft)) return draft;
  } catch {}
  clearDraft();
  return null;
}
