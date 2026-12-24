import React from 'react';
import Link from 'next/link';
import { BRAND } from '@/lib/brand';

/**
 * The mark: an F drawn as a road that forks. One way is claiming, the other is
 * paying yourself; yellow is the one to take. Also in app/icon.svg and
 * app/opengraph-image.tsx.
 */
export function BrandMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#12296f" />
      <path d="M13.5 32v-3.5a7 7 0 0 1 7-7H27" stroke="#ffc81e" strokeWidth="5.5" />
      <path d="M13.5 32V17.5a7 7 0 0 1 7-7H31" stroke="#ffffff" strokeWidth="5.5" />
    </svg>
  );
}

/** The name on its own. Colour is inherited, so it works on any background. */
export function Wordmark({ className = '' }: { className?: string }) {
  return <span className={`font-display font-bold leading-none tracking-[-0.01em] ${className}`}>{BRAND.name}</span>;
}

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  asLink?: boolean;
  href?: string;
  inverted?: boolean;
}

const SIZES = { sm: { mark: 28, text: 'text-xl' }, md: { mark: 32, text: 'text-2xl' }, lg: { mark: 40, text: 'text-3xl' }, xl: { mark: 52, text: 'text-4xl' } };

export function BrandLogo({ size = 'md', className = '', asLink, href = '/', inverted }: LogoProps) {
  const s = SIZES[size];
  const body = (
    <span className={`inline-flex items-center gap-2.5 ${inverted ? 'text-white' : 'text-ink-950'} ${className}`}>
      <BrandMark size={s.mark} />
      <Wordmark className={`${s.text} pt-[0.12em]`} />
    </span>
  );
  return asLink ? (
    <Link href={href} aria-label={`${BRAND.name} home`}>
      {body}
    </Link>
  ) : (
    body
  );
}
