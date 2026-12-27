/**
 * The parts offered in the claim check for each kind of vehicle, and where each sits on
 * the damage drawing. Categories decide depreciation; `imt21` marks parts a commercial
 * policy leaves out without IMT 23. Only goods vehicles, autos and buses have those.
 */

import type { BodyType } from '@/lib/bodyType';
import { DAMAGE_PARTS, type DamagePart } from '@/lib/claimCheck';
import { KINDS, type VehicleKind } from '@/lib/vehicleKind';

const METAL = 'Metal part';
const PLASTIC = 'Plastic part';
const RUBBER = 'Rubber, reduced like plastic';
const LIST_ONLY = { x: -1, y: -1 };

const labour = (label = 'Labour'): DamagePart => ({ id: 'labour', label, hint: 'Workshop charges', category: 'labour', ...LIST_ONLY });
const paint: DamagePart = { id: 'paint', label: 'Paint', hint: 'Painting charges', category: 'labour', imt21: true, ...LIST_ONLY };

/** Side view, front on the right. */
const MOTORCYCLE: DamagePart[] = [
  { id: 'headlights', label: 'Headlight', hint: 'Plastic housing', category: 'plastic', x: 76, y: 35 },
  { id: 'side_mirror', label: 'Mirror', hint: PLASTIC, category: 'plastic', x: 62, y: 9 },
  { id: 'handlebar', label: 'Handlebar or levers', hint: METAL, category: 'metal', x: 66, y: 24 },
  { id: 'tank', label: 'Fuel tank', hint: METAL, category: 'metal', x: 52, y: 40 },
  { id: 'side_panel', label: 'Side panels', hint: PLASTIC, category: 'plastic', x: 37, y: 57 },
  { id: 'tail', label: 'Tail light or rear panel', hint: PLASTIC, category: 'plastic', x: 16, y: 43 },
  { id: 'exhaust', label: 'Silencer', hint: METAL, category: 'metal', x: 33, y: 78 },
  { id: 'engine', label: 'Engine casing or crash guard', hint: METAL, category: 'metal', x: 50, y: 66 },
  { id: 'fork', label: 'Front fork', hint: METAL, category: 'metal', x: 72, y: 53 },
  { id: 'front_mudguard', label: 'Front mudguard', hint: PLASTIC, category: 'plastic', x: 88, y: 53 },
  { id: 'wheel', label: 'Wheel rim', hint: METAL, category: 'metal', x: 78, y: 73 },
  { id: 'tyres', label: 'Tyre', hint: RUBBER, category: 'plastic', x: 22, y: 92 },
  labour('Labour & painting'),
];
const SCOOTER_AT: Record<string, [number, number]> = {
  headlights: [71, 25], side_mirror: [60, 8], handlebar: [59, 23], tail: [13, 57], side_panel: [35, 60], exhaust: [35, 80],
  fork: [68, 73], front_mudguard: [83, 63], wheel: [78, 82], tyres: [24, 91],
};
const SCOOTER: DamagePart[] = [
  { id: 'apron', label: 'Front panel', hint: PLASTIC, category: 'plastic', x: 70, y: 48 },
  ...MOTORCYCLE.filter((p) => p.x < 0 || SCOOTER_AT[p.id]).map((p) => (p.x < 0 ? p : { ...p, x: SCOOTER_AT[p.id][0], y: SCOOTER_AT[p.id][1] })),
];

/** Top view, front at the top. A cab-over truck has no bonnet; a pickup has one. */
const CAB_OVER: DamagePart[] = [
  { id: 'front_bumper', label: 'Front bumper', hint: METAL, category: 'metal', x: 50, y: 4, imt21: true },
  { id: 'headlights', label: 'Lamps', hint: 'Plastic housing', category: 'plastic', x: 24, y: 8, imt21: true },
  { id: 'windshield', label: 'Windshield', hint: 'Glass', category: 'glass', x: 50, y: 16 },
  { id: 'side_mirror', label: 'Side mirror', hint: PLASTIC, category: 'plastic', x: 88, y: 19 },
  { id: 'side_parts', label: 'Door or side panel', hint: METAL, category: 'metal', x: 15, y: 27, imt21: true },
  { id: 'cabin', label: 'Cabin or roof', hint: METAL, category: 'metal', x: 50, y: 28 },
  { id: 'load_body', label: 'Load body', hint: METAL, category: 'metal', x: 50, y: 56 },
  { id: 'chassis', label: 'Chassis or axle', hint: METAL, category: 'metal', x: 50, y: 74 },
  { id: 'mudguards', label: 'Mudguards', hint: PLASTIC, category: 'plastic', x: 86, y: 76, imt21: true },
  { id: 'tyres', label: 'Tyres or tubes', hint: RUBBER, category: 'plastic', x: 14, y: 80, imt21: true },
  { id: 'rear_bumper', label: 'Rear bumper', hint: METAL, category: 'metal', x: 50, y: 94, imt21: true },
  paint,
  labour('Other labour'),
];
const PICKUP_AT: Record<string, [number, number]> = { front_bumper: [50, 6], headlights: [26, 11], windshield: [50, 36], side_mirror: [88, 37], side_parts: [16, 50], cabin: [50, 51], load_body: [50, 74], chassis: [50, 85] };
const PICKUP: DamagePart[] = [
  { id: 'bonnet', label: 'Bonnet', hint: METAL, category: 'metal', x: 50, y: 23, imt21: true },
  ...CAB_OVER.map((p) => (PICKUP_AT[p.id] ? { ...p, x: PICKUP_AT[p.id][0], y: PICKUP_AT[p.id][1] } : p)),
];

const AUTO: DamagePart[] = [
  { id: 'headlights', label: 'Lamps', hint: 'Plastic housing', category: 'plastic', x: 50, y: 6, imt21: true },
  { id: 'bonnet', label: 'Front panel or bumper', hint: METAL, category: 'metal', x: 50, y: 17, imt21: true },
  { id: 'windshield', label: 'Windshield', hint: 'Glass', category: 'glass', x: 50, y: 29 },
  { id: 'side_mirror', label: 'Side mirror', hint: PLASTIC, category: 'plastic', x: 80, y: 33 },
  { id: 'cabin', label: 'Frame or body shell', hint: METAL, category: 'metal', x: 50, y: 46 },
  { id: 'hood', label: 'Roof cover', hint: 'Rexine or plastic', category: 'plastic', x: 50, y: 64 },
  { id: 'side_parts', label: 'Side panel', hint: METAL, category: 'metal', x: 17, y: 56, imt21: true },
  { id: 'mudguards', label: 'Mudguards', hint: PLASTIC, category: 'plastic', x: 86, y: 70, imt21: true },
  { id: 'tyres', label: 'Tyres or tubes', hint: RUBBER, category: 'plastic', x: 14, y: 78, imt21: true },
  { id: 'rear_bumper', label: 'Rear bumper', hint: METAL, category: 'metal', x: 50, y: 92, imt21: true },
  paint,
  labour('Other labour'),
];
const BUS: DamagePart[] = [
  { id: 'front_bumper', label: 'Front bumper', hint: METAL, category: 'metal', x: 50, y: 4, imt21: true },
  { id: 'headlights', label: 'Lamps', hint: 'Plastic housing', category: 'plastic', x: 24, y: 7, imt21: true },
  { id: 'windshield', label: 'Windshield', hint: 'Glass', category: 'glass', x: 50, y: 14 },
  { id: 'side_mirror', label: 'Side mirror', hint: PLASTIC, category: 'plastic', x: 88, y: 17 },
  { id: 'cabin', label: 'Roof or body frame', hint: METAL, category: 'metal', x: 50, y: 42 },
  { id: 'window', label: 'Side window', hint: 'Glass', category: 'glass', x: 85, y: 48 },
  { id: 'side_parts', label: 'Door or side panel', hint: METAL, category: 'metal', x: 15, y: 42, imt21: true },
  { id: 'chassis', label: 'Chassis or axle', hint: METAL, category: 'metal', x: 50, y: 66 },
  { id: 'mudguards', label: 'Mudguards', hint: PLASTIC, category: 'plastic', x: 86, y: 72, imt21: true },
  { id: 'tyres', label: 'Tyres or tubes', hint: RUBBER, category: 'plastic', x: 14, y: 80, imt21: true },
  { id: 'rear_bumper', label: 'Rear bumper', hint: METAL, category: 'metal', x: 50, y: 95, imt21: true },
  paint,
  labour('Other labour'),
];

export function partsFor(kind: VehicleKind, body: BodyType): DamagePart[] {
  if (body === 'scooter') return SCOOTER;
  if (body === 'motorcycle') return MOTORCYCLE;
  if (kind === 'goods') return body === 'truck' || body === 'minitruck' || body === 'auto' ? CAB_OVER : PICKUP;
  if (kind === 'passenger') return body === 'auto' ? AUTO : BUS;
  return DAMAGE_PARTS;
}

const IMT21_WORDS = /\b(lamps?|head ?lamps?|tail ?lamps?|lights?|head ?lights?|tail ?lights?|indicators?|tyres?|tires?|tubes?|mud ?guards?|mud ?flaps?|fenders?|bonnet|hood|bumpers?|side (?:part|panel)s?|doors?|paint\w*)\b/i;
/** Whether a line on a workshop quote names a part on the IMT 21 list. Goes by the words alone. */
export const isImt21Line = (kind: VehicleKind, label: string) => KINDS[kind].imt21 && IMT21_WORDS.test(label);
/** The same, but the user's own answer wins when they have given one. */
export const needsImt23 = (kind: VehicleKind, line: { label: string; imt21?: boolean }) => KINDS[kind].imt21 && (line.imt21 ?? isImt21Line(kind, line.label));
