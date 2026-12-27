import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PublicNavbar } from '@/components/public/PublicNavbar';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PageHero } from '@/components/public/PageHero';
import { RenewalHelper, RenewalLinks } from '@/components/renewal/RenewalHelper';

export const metadata: Metadata = {
  title: 'Insurance renewal check: which add-ons are worth it for your car, bike or commercial vehicle',
  description:
    'Enter the prices on your motor insurance renewal quote. See which add-ons pay for themselves, whether your No-Claim Bonus is right and if own-damage cover is still worth it. Cars, bikes, scooters, taxis and goods vehicles.',
  alternates: { canonical: '/renewal' },
};

export default function RenewalPage() {
  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar tone="dark" />
      <PageHero
        compact
        title="Renewing? Check the quote"
        accent="before you pay."
        body="See which add-ons would save you more than they cost, and whether your bonus is right. For cars, bikes, scooters and commercial vehicles. We don’t sell insurance."
        actions={<RenewalLinks />}
      />
      <main className="relative z-10 mx-auto -mt-8 max-w-5xl px-4 pb-24">
        <Suspense fallback={<div className="vs-surface h-96" />}>
          <RenewalHelper />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}
