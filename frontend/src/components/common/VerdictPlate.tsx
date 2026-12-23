import type { Verdict } from '@/lib/claimCheck';

const WORDS: Record<Verdict['tone'], string> = { claim: 'Claim it', selfpay: 'Pay it yourself', close: 'Close call' };

/** Plate colours follow Indian number plates: green (electric), white (private), yellow (commercial). */
const PLATE: Record<Verdict['tone'], string> = {
  claim: 'bg-forest-600 text-white',
  selfpay: 'bg-white text-ink-900',
  close: 'bg-signal text-ink-900',
};

const SIZE = {
  sm: { plate: 'text-lg', strip: 'px-1.5 text-[8px]', face: 'px-3 pb-1 pt-1.5' },
  lg: { plate: 'text-4xl sm:text-5xl', strip: 'px-2.5 text-[11px]', face: 'px-5 pb-2 pt-3.5 sm:px-6' },
};

/** The answer, stamped on a number plate. The wording carries the meaning; colour only supports it. */
export function VerdictPlate({ tone, size = 'sm', className = '' }: { tone: Verdict['tone']; size?: keyof typeof SIZE; className?: string }) {
  const s = SIZE[size];
  return (
    <span className={`inline-flex items-stretch overflow-hidden rounded-md font-display font-bold leading-none ring-2 ring-ink-900 ${PLATE[tone]} ${s.plate} ${className}`}>
      <span aria-hidden="true" className={`flex items-end bg-plate-strip pb-1.5 tracking-normal text-white ${s.strip}`}>IND</span>
      <span className={`whitespace-nowrap uppercase tracking-[0.03em] ${s.face}`}>{WORDS[tone]}</span>
    </span>
  );
}
