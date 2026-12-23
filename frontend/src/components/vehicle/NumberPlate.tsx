/**
 * Registration styled like an Indian number plate: white for private vehicles,
 * yellow for commercial ones, green with white letters for private electric ones.
 */
export function NumberPlate({ value, commercial = false, electric = false, className = '' }: { value: string; commercial?: boolean; electric?: boolean; className?: string }) {
  const face = commercial ? 'bg-signal text-ink-900' : electric ? 'bg-forest-600 text-white' : 'bg-white text-ink-900';
  return (
    <span className={`inline-flex shrink-0 items-stretch overflow-hidden rounded-[4px] border-[1.5px] border-ink-900 font-display text-sm font-bold leading-none tracking-[0.06em] ${face} ${className}`}>
      <span aria-hidden="true" className="flex items-center bg-plate-strip px-1 text-[7px] tracking-normal text-white">IND</span>
      <span className="px-1.5 pb-0.5 pt-1">{value}</span>
    </span>
  );
}
