'use client';

import React, { useMemo, useState } from 'react';
import { DUR, EASE, STAGGER } from '@/lib/motion';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Car, MessagesSquare, Plus, Scale, Wrench } from 'lucide-react';
import { PublicNavbar } from '@/components/public/PublicNavbar';
import { PublicFooter } from '@/components/public/PublicFooter';
import { QuickCheck } from '@/components/home/QuickCheck';
import { Hero } from '@/components/home/Hero';
import { Reveal } from '@/components/home/fx';
import { SmallClaim } from '@/components/explainer/SmallClaim';
import { useAssistant } from '@/context/AssistantContext';
import { KNOWLEDGE } from '@/content/assistantKnowledge';
import { rupees } from '@/lib/claimCheck';
import { converse, Talk } from '@/lib/claimTalk';
import { EXAMPLE } from '@/lib/explainer';

/* ---------------------------------------------------------------- explainer */
function WhyItHappens() {
  return (
    <section className="bg-white px-5 py-20 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-3xl font-display text-4xl font-bold leading-[1] tracking-[-0.01em] text-ink-950 sm:text-6xl">A {rupees(EXAMPLE.bill)} bumper can cost more to claim.</h2>
        <div className="mt-12">
          <SmallClaim />
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- try it */
function TryIt() {
  return (
    <section className="bg-paper px-5 py-20 lg:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <h2 className="font-display text-4xl font-bold leading-[1] tracking-[-0.01em] text-ink-950 sm:text-6xl">Now try your own repair.</h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-600">Bigger bills often are worth claiming. Move the slider and watch the answer change.</p>
        </Reveal>
        <Reveal delay={STAGGER}>
          <QuickCheck />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- steps */
const STEPS = [
  { icon: Car, title: 'Pick your vehicle', body: 'Car, bike, taxi, truck, auto or bus. Just the year it was made will do.' },
  { icon: Wrench, title: 'Tap what’s damaged', body: 'Point at the part and type the workshop’s quote. Or upload it.' },
  { icon: Scale, title: 'Get a straight answer', body: 'Claim it or pay it yourself, and what each one costs you.' },
];

function Steps() {
  return (
    <section id="how-it-works" className="scroll-mt-24 bg-white px-5 py-20 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-display text-4xl font-bold leading-[1] tracking-[-0.01em] text-ink-950 sm:text-6xl">Three taps. One answer.</h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Reveal delay={i * STAGGER * 2}>
                <s.icon className="h-8 w-8 text-ink-950" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="mt-5 font-display text-2xl font-bold text-ink-950">{s.title}</h3>
                <p className="mt-2 max-w-sm leading-relaxed text-ink-500">{s.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- argue */
// A fictional case. The replies are the assistant's real ones, not written for this page.
const CASE: Talk = { used: [], facts: { bill: 12000, material: 'plastic', ncb: 35, age: 3, premium: 18000 } };
const OBJECTIONS = ['I’ve paid premiums for years', 'The workshop told me to claim', 'I can’t afford it right now', 'I’ll just switch insurer'];

function Argue() {
  const { open } = useAssistant();
  const [said, setSaid] = useState(OBJECTIONS[0]);
  const reply = useMemo(() => converse(said, CASE, { kind: 'none' }).reply.paragraphs, [said]);
  return (
    <section className="bg-ink-950 px-5 py-20 text-white lg:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <h2 className="font-display text-4xl font-bold leading-[1] tracking-[-0.01em] sm:text-6xl">Think we’re wrong? Argue.</h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-white/75">It takes a side, hears you out, and changes its mind when you have a good reason. It will also write the message to your insurer or workshop.</p>
          <button type="button" onClick={() => open()} className="vs-btn-signal mt-8">
            <MessagesSquare className="h-5 w-5" aria-hidden="true" /> Start talking
          </button>
        </Reveal>
        <Reveal delay={STAGGER}>
          <p className="text-white/75">You have a ₹12,000 bumper. We say pay it yourself. You say:</p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Pick what you would say">
            {OBJECTIONS.map((o) => (
              <button key={o} type="button" aria-pressed={said === o} onClick={() => setSaid(o)} className={`rounded-lg border px-4 py-2.5 text-left text-[15px] font-semibold transition-colors ${said === o ? 'border-signal bg-signal text-ink-950' : 'border-white/25 text-white hover:border-white/60'}`}>
                {o}
              </button>
            ))}
          </div>
          <div className="mt-8 min-h-56 sm:min-h-44" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={said} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: DUR.fast } }} transition={{ duration: DUR.base, ease: EASE }} className="space-y-3 text-xl leading-relaxed">
                {reply.map((t) => <p key={t}>{t}</p>)}
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- business */
function Business() {
  const rows = [
    { href: '/for-fleets', title: 'Run a fleet?', body: 'Get the cheapest claim-or-pay plan across every vehicle.' },
    { href: '/for-workshops', title: 'Run a workshop?', body: 'Show customers what their insurer will likely cover, before the work starts.' },
  ];
  return (
    <section className="bg-paper px-5 py-16">
      <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-2">
        {rows.map((o) => (
          <Link key={o.href} href={o.href} className="group flex items-center justify-between gap-6 rounded-xl bg-white p-6 transition-colors hover:bg-signal sm:p-8">
            <span>
              <span className="block font-display text-2xl font-bold text-ink-950">{o.title}</span>
              <span className="mt-1 block text-ink-600 group-hover:text-ink-900">{o.body}</span>
            </span>
            <ArrowRight className="h-6 w-6 shrink-0 text-ink-950 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- faq */
const FAQ_IDS = ['ncb', 'not-final', 'privacy', 'ledger'];

function Faq() {
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const faqs = FAQ_IDS.map((id) => KNOWLEDGE.find((k) => k.id === id)!).filter(Boolean);
  return (
    <section id="questions" className="scroll-mt-24 bg-white px-5 py-20 lg:py-28">
      <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal>
          <h2 className="font-display text-4xl font-bold leading-[1] tracking-[-0.01em] text-ink-950 sm:text-5xl">Fair questions.</h2>
        </Reveal>
        <div className="border-t border-ink-100">
          {faqs.map((f) => {
            const isOpen = openFaq === f.id;
            return (
              <div key={f.id} className="border-b border-ink-100">
                <button type="button" onClick={() => setOpenFaq(isOpen ? null : f.id)} aria-expanded={isOpen} className="group flex w-full items-center justify-between gap-6 py-6 text-left">
                  <span className="font-display text-xl font-medium tracking-tight text-ink-950 transition group-hover:translate-x-1 sm:text-2xl">{f.question}</span>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${isOpen ? 'rotate-45 bg-ink-950 text-signal' : 'bg-ink-50 text-ink-700 group-hover:bg-ink-100'}`}>
                    <Plus className="h-5 w-5" />
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="overflow-hidden">
                      <div className="max-w-2xl space-y-3 pb-7 text-[16px] leading-relaxed text-ink-600">
                        {f.answer.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- final cta */
function FinalCta() {
  return (
    <section className="bg-white px-3 pb-3">
      <div className="relative overflow-hidden rounded-2xl bg-signal px-6 py-24 text-center text-ink-950 sm:py-32">
        <div className="relative">
          <h2 className="mx-auto max-w-5xl font-display text-[clamp(3rem,10vw,8rem)] font-bold leading-[0.9] tracking-[-0.01em]">
            Know before
            <br />
            you claim.
          </h2>
          <p className="mx-auto mt-8 max-w-md text-balance text-lg text-ink-900">Free, and it takes two minutes.</p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/decision" className="vs-btn-primary px-7 py-4 text-base">
                Check my claim
              </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicNavbar tone="dark" />
      <main>
        <Hero />
        <WhyItHappens />
        <TryIt />
        <Steps />
        <Argue />
        <Business />
        <Faq />
        <FinalCta />
      </main>
      <PublicFooter />
    </div>
  );
}
