import React from 'react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/public/PublicNavbar';
import { PublicFooter } from '@/components/public/PublicFooter';
import { Journeys } from '@/components/system/Journeys';
import { CalcDiagram } from '@/components/system/CalcDiagram';
import { SealDiagram } from '@/components/system/SealDiagram';
import { ReadingDiagram } from '@/components/system/ReadingDiagram';
import { DataModel } from '@/components/system/DataModel';
import { Stack } from '@/components/system/Stack';
import { Tradeoffs } from '@/components/system/Tradeoffs';
import { Scalability } from '@/components/system/Scalability';

const link = 'font-semibold text-ink-950 underline underline-offset-4';

/** /system: how Faisla is built. Facts in content/system.ts, sections in components/system. */
export default function SystemPage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicNavbar tone="dark" />
      <main>
        <Journeys />
        <CalcDiagram />
        <SealDiagram />
        <ReadingDiagram />
        <DataModel />
        <Stack />
        <Tradeoffs />
        <Scalability />
        <section className="bg-white px-5 py-14">
          <p className="mx-auto max-w-6xl leading-relaxed text-ink-600">
            The code is open: <a href="https://github.com/Sathvik103/InsurTrace" target="_blank" rel="noreferrer" className={link}>github.com/Sathvik103/InsurTrace</a>. For what we protect and how, see <Link href="/security" className={link}>Security</Link>.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
