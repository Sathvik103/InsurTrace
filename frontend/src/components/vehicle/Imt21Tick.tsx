import React from 'react';

/** Lets the user correct our guess about whether a quote line is on the IMT 21 list. */
export function Imt21Tick({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex w-full items-center gap-2 pt-1 text-xs text-ink-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-ink-950" />
      Lamp, tyre, mudguard, bonnet, bumper, side part or paint
    </label>
  );
}
