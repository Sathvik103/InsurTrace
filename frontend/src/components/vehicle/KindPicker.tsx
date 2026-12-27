import React from 'react';
import { Bus, Car, CarTaxiFront, Motorbike, Truck } from 'lucide-react';
import { KIND_IDS, KINDS, type VehicleKind } from '@/lib/vehicleKind';

const ICONS: Record<VehicleKind, typeof Car> = { car: Car, bike: Motorbike, taxi: CarTaxiFront, goods: Truck, passenger: Bus };

export function KindPicker({ value, onChange, className = 'sm:grid-cols-3' }: { value: VehicleKind; onChange: (kind: VehicleKind) => void; className?: string }) {
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`} role="group" aria-label="Vehicle type">
      {KIND_IDS.map((k) => {
        const Icon = ICONS[k];
        const on = value === k;
        return (
          <button key={k} type="button" aria-pressed={on} onClick={() => onChange(k)} className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${on ? 'border-ink-950 bg-ink-950 text-white' : 'border-ink-200 bg-white text-ink-900 hover:border-ink-400'}`}>
            <Icon className="h-6 w-6 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{KINDS[k].label}</span>
              <span className={`block text-xs ${on ? 'text-white/80' : 'text-ink-500'}`}>{KINDS[k].hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
