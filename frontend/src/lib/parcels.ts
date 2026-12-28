/**
 * Which parcels would lose their ride while a goods vehicle is off the road.
 * The answer comes from Piggyback, a sample network of trucks and parcels, through
 * our API (backend/services/parcel_network.py). A sample truck stands in for the vehicle.
 */

import { bodyTypeOf } from '@/lib/bodyType';
import { kindOf } from '@/lib/vehicleKind';

export type TruckSize = 'small' | 'medium';

export interface AffectedParcels {
  status: 'ready';
  truck: { plate: string; size: string; home: string };
  days: number;
  trips: { route: string[]; leaves_at: string; under_way: boolean }[];
  parcels: {
    total: number;
    express: number;
    standard: number;
    economy: number;
    on_board: number;
    most_urgent: { id: string; priority: 'EXPRESS' | 'STANDARD' | 'ECONOMY'; to: string; due_in_h: number }[];
  };
  past_timetable: boolean;
  open_url: string;
}

type Reply = AffectedParcels | { status: 'waiting' };
type Asked = { id: string; make?: string; model?: string; usage_type?: string | null };

/** Only goods vehicles carry parcels, and only days off the road stop trips. */
export const canShowParcels = (v: Asked, daysOffRoad: number) => kindOf(v) === 'goods' && daysOffRoad > 0;

/** What to ask for. Only the length of the repair and which sample truck to use: nothing that identifies the vehicle. */
export function parcelsPath(v: Asked, days: number): string {
  const size: TruckSize = bodyTypeOf(v) === 'truck' ? 'medium' : 'small';
  // The same vehicle always gets the same sample truck, and most others get a different one.
  let slot = 0;
  for (const ch of v.id) slot = (slot * 31 + ch.charCodeAt(0)) % 1000;
  return `/api/v1/fleet/affected-parcels?size=${size}&days=${days}&slot=${slot}`;
}

export class TookTooLong extends Error {}

/** Asks until the answer is in. The sample network sleeps when idle, so the first one can take a minute. */
export async function untilReady(ask: () => Promise<Reply>, pause: () => Promise<void>, giveUpAt: number, now = Date.now): Promise<AffectedParcels> {
  for (;;) {
    const r = await ask();
    if (r.status === 'ready') return r;
    if (now() >= giveUpAt) throw new TookTooLong();
    await pause();
  }
}

const count = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;

export function headline(a: AffectedParcels): string {
  const n = a.parcels.total;
  return n ? `${count(n, 'parcel')} would lose ${n === 1 ? 'its' : 'their'} ride` : 'No parcels would lose their ride';
}

export function explain(a: AffectedParcels): string {
  const underWay = a.trips.filter((t) => t.under_way).length;
  const trips = a.trips.length
    ? `${count(a.trips.length, 'trip')} would stop${underWay ? (a.trips.length === 1 ? ', already under way' : `, ${underWay} of them already under way`) : ''}.`
    : 'No trips fall in that time.';
  const aboard = a.parcels.on_board ? ` ${count(a.parcels.on_board, 'parcel')} ${a.parcels.on_board === 1 ? 'is' : 'are'} on the truck now.` : '';
  return `If this sample ${a.truck.size} truck from ${a.truck.home} went off the road for ${count(a.days, 'day')}: ${trips}${aboard}`;
}

/** "1 express, 6 economy" */
export const mix = ({ express, standard, economy }: AffectedParcels['parcels']) =>
  Object.entries({ express, standard, economy }).filter(([, n]) => n > 0).map(([k, n]) => `${n.toLocaleString('en-IN')} ${k}`).join(', ');

/** "in 14 hours", "in 3 days", "overdue" */
export function due(hours: number): string {
  if (hours <= 0) return 'overdue';
  if (hours < 1) return 'due within the hour';
  return hours < 48 ? `due in ${count(Math.round(hours), 'hour')}` : `due in ${count(Math.round(hours / 24), 'day')}`;
}
