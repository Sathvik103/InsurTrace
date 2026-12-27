/**
 * Fleet claim triage. For every vehicle with incidents, finds which incidents
 * to claim and which to pay directly so the fleet's total cost is lowest.
 *
 * Why this is better than deciding each incident alone: No-Claim Bonus is lost
 * once per vehicle per policy year, however many claims are made. If one
 * incident on a vehicle is already worth claiming, a second incident on the
 * same vehicle no longer carries an NCB cost.
 *
 * By default the bonus is priced over three renewals, like the claim check,
 * because it takes years to rebuild. That assumes no other claims in those years.
 * Fleets that claim most years can price next year's renewal only.
 *
 * All money figures come from the deterministic engine (lib/engine.ts).
 */

import { engineInput, type RepairLine, totalLines } from '@/lib/claimCheck';
import { calculateDecision } from '@/lib/engine';
import type { VehicleKind } from '@/lib/vehicleKind';

export type IncidentMaterial = 'metal' | 'plastic' | 'glass' | 'labour' | 'mixed';

export interface FleetVehicle {
  id: string;
  label: string;
  registration: string;
  ageYears: number;
  idv: number;
  ncb: number;
  zeroDep: boolean;
  premium: number;
  deductible: number;
  downtimePerDay: number;
  /** Left out means a car. */
  kind?: VehicleKind;
  imt23?: boolean;
}

export interface Incident {
  id: string;
  vehicleId: string;
  description: string;
  amount: number;
  material: IncidentMaterial;
  daysOffRoad: number;
  /** Set once the claim record was saved, so it is never saved twice. */
  savedAt?: string;
  /** Loaded from the built-in sample month, not entered by the user. */
  sample?: boolean;
}

/** How many renewals of lost bonus to count. */
export type NcbYears = 1 | 3;

export interface IncidentPlan {
  incident: Incident;
  decision: 'CLAIM' | 'PAY';
  /** What the fleet pays now if this incident is claimed. */
  claimOutOfPocket: number;
  insurerPays: number;
  downtimeCost: number;
}

export interface VehiclePlan {
  vehicle: FleetVehicle;
  incidents: IncidentPlan[];
  /** Bonus lost over the chosen number of renewals. */
  ncbLoss: number;
  /** Bonus lost at the next renewal alone, as stored on claim records. */
  ncbLossNextYear: number;
  planCost: number;
  claimAllCost: number;
  payAllCost: number;
  /** True when claiming one incident made another worth claiming too. */
  bundled: boolean;
}

export interface FleetPlan {
  vehicles: VehiclePlan[];
  planCost: number;
  claimAllCost: number;
  payAllCost: number;
  ncbAtRisk: number;
  downtimeCost: number;
  claims: number;
  missingData: string[];
}

function items(v: FleetVehicle, i: Incident): RepairLine[] {
  if (i.material === 'glass' || i.material === 'labour') return [{ category: i.material, cost: i.amount }];
  return totalLines(v.kind ?? 'car', i.amount, i.material);
}

function evaluate(v: FleetVehicle, i: Incident) {
  return calculateDecision(
    engineInput({ vehicleAgeYears: v.ageYears, idv: v.idv, deductible: v.deductible, ncbPercentage: v.ncb, zeroDep: v.zeroDep, nextYearPremium: v.premium, kind: v.kind, imt23: v.imt23 }, items(v, i))
  );
}

export function planVehicle(v: FleetVehicle, incidents: Incident[], years: NcbYears = 3): VehiclePlan {
  const evals = incidents.map((i) => evaluate(v, i));
  // NCB impact depends only on the vehicle's NCB and premium, not the incident.
  const ncbLossNextYear = evals[0]?.future_ncb_impact ?? 0;
  const ncbLoss = years === 1 ? ncbLossNextYear : (evals[0]?.simulation_3_year.reduce((s, y) => s + y.difference, 0) ?? 0);
  const costOf = (claims: boolean[]) =>
    incidents.reduce((c, i, k) => c + (claims[k] ? evals[k].immediate_out_of_pocket : i.amount), 0) + (claims.some(Boolean) ? ncbLoss : 0);

  // The bonus is lost once however many claims are made, so only two plans can be
  // cheapest: claim nothing, or claim every incident the insurer pays towards.
  // That makes this exact for any number of incidents. Ties go to fewer claims.
  const worthwhile = evals.map((e) => e.estimated_payout > 0.005);
  const payouts = evals.reduce((s, e) => s + e.estimated_payout, 0);
  const claimAny = payouts > ncbLoss + 0.005;
  const claimed = worthwhile.map((w) => claimAny && w);

  const plans: IncidentPlan[] = incidents.map((i, k) => ({
    incident: i,
    decision: claimed[k] ? 'CLAIM' : 'PAY',
    claimOutOfPocket: evals[k].immediate_out_of_pocket,
    insurerPays: evals[k].estimated_payout,
    downtimeCost: i.daysOffRoad * v.downtimePerDay,
  }));

  // "Bundled" = some claimed incident would not be worth claiming on its own.
  const bundled = plans.some((p, k) => p.decision === 'CLAIM' && incidents[k].amount - evals[k].immediate_out_of_pocket < ncbLoss);

  return {
    vehicle: v,
    incidents: plans,
    ncbLoss,
    ncbLossNextYear,
    planCost: costOf(claimed),
    claimAllCost: costOf(incidents.map(() => true)),
    payAllCost: costOf(incidents.map(() => false)),
    bundled,
  };
}

export function planFleet(vehicles: FleetVehicle[], incidents: Incident[], years: NcbYears = 3): FleetPlan {
  const missing = new Set<string>();
  const byVehicle = new Map<string, Incident[]>();
  for (const i of incidents) {
    if (!(i.amount > 0)) continue;
    byVehicle.set(i.vehicleId, [...(byVehicle.get(i.vehicleId) || []), i]);
  }
  const plans: VehiclePlan[] = [];
  for (const [vid, list] of byVehicle) {
    const v = vehicles.find((x) => x.id === vid);
    if (!v) continue;
    if (!(v.premium > 0)) missing.add(`${v.label} (${v.registration}): renewal premium`);
    if (!(v.idv > 0)) missing.add(`${v.label} (${v.registration}): IDV`);
    plans.push(planVehicle(v, list, years));
  }
  const sum = (f: (p: VehiclePlan) => number) => plans.reduce((s, p) => s + f(p), 0);
  return {
    vehicles: plans,
    planCost: sum((p) => p.planCost),
    claimAllCost: sum((p) => p.claimAllCost),
    payAllCost: sum((p) => p.payAllCost),
    ncbAtRisk: sum((p) => (p.incidents.some((i) => i.decision === 'CLAIM') ? p.ncbLoss : 0)),
    downtimeCost: sum((p) => p.incidents.reduce((s, i) => s + i.downtimeCost, 0)),
    claims: sum((p) => p.incidents.filter((i) => i.decision === 'CLAIM').length),
    missingData: [...missing],
  };
}

/** Splits CSV text into rows, honouring quotes, so "1,20,000" stays one value. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };
  const src = text.replace(/^\uFEFF/, ''); // Excel adds a byte-order mark
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') cell += src[++i];
      else quoted = false;
    } else if (ch === '"' && !cell.trim()) {
      cell = '';
      quoted = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') endRow();
    else cell += ch;
  }
  endRow();
  return rows;
}

/** Quotes a text cell, and stops spreadsheets running text such as "=1+1" as a formula. */
const csvText = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;

/** CSV columns: registration,description,amount,material,days_off_road */
export function parseIncidentsCsv(text: string, vehicles: FleetVehicle[]): { incidents: Omit<Incident, 'id'>[]; errors: string[] } {
  const rows = csvRows(text);
  const errors: string[] = [];
  const out: Omit<Incident, 'id'>[] = [];
  const header = rows[0]?.[0].toLowerCase().startsWith('registration') ? 1 : 0;
  const norm = (s: string) => s.replace(/[\s-]/g, '').toUpperCase();
  rows.slice(header).forEach((cells, idx) => {
    const [reg, description = '', amount = '', material = 'mixed', days = '0'] = cells;
    const v = vehicles.find((x) => norm(x.registration) === norm(reg || ''));
    const amt = Number(amount.replace(/[₹,\s]/g, ''));
    const mat = (['metal', 'plastic', 'glass', 'labour', 'mixed'].includes(material.toLowerCase()) ? material.toLowerCase() : 'mixed') as IncidentMaterial;
    if (!v) errors.push(`Row ${idx + 1 + header}: no vehicle with registration "${reg}"`);
    else if (!(amt > 0)) errors.push(`Row ${idx + 1 + header}: amount "${amount}" is not a number`);
    else out.push({ vehicleId: v.id, description, amount: amt, material: mat, daysOffRoad: Math.max(0, Number(days) || 0) });
  });
  return { incidents: out, errors };
}

export function planToCsv(plan: FleetPlan): string {
  const lines = ['registration,vehicle,description,amount,decision,you_pay_if_claimed,insurer_pays_if_claimed,ncb_cost_for_vehicle,downtime_cost'];
  for (const vp of plan.vehicles) {
    for (const ip of vp.incidents) {
      lines.push(
        [csvText(vp.vehicle.registration), csvText(vp.vehicle.label), csvText(ip.incident.description), ip.incident.amount, ip.decision === 'CLAIM' ? 'claim' : 'pay directly', Math.round(ip.claimOutOfPocket), Math.round(ip.insurerPays), Math.round(vp.ncbLoss), Math.round(ip.downtimeCost)].join(',')
      );
    }
  }
  return lines.join('\n');
}
