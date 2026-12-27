import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { AppShell } from '@/components/layout/Shell';
import { ClaimCheckFlow } from '@/components/claim-check/ClaimCheckFlow';

const title = 'Should I claim, or pay for the repair myself?';
const description = 'Enter the repair bill and a few policy details to see which costs you less, counting your lost No-Claim Bonus. Free, no account needed.';

/** Open to everyone, unlike the pages below it. An account is needed only to save. */
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/decision' },
  openGraph: { title, description, url: '/decision' },
  robots: { index: true, follow: true },
};

export default function ClaimDecisionPage() {
  return (
    <AppShell allowGuest>
      <Suspense fallback={<div className="vs-shimmer mx-auto h-96 max-w-3xl rounded-2xl" />}>
        <ClaimCheckFlow />
      </Suspense>
    </AppShell>
  );
}
