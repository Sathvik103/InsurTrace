import Link from 'next/link';
import { PublicNavbar } from '@/components/public/PublicNavbar';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PageHero } from '@/components/public/PageHero';
import { Reveal } from '@/components/home/fx';
import { BRAND } from '@/lib/brand';

// Only what the system actually does today. Update this page when that changes.
const CONTROLS = [
  {
    title: 'Every request is checked on our server',
    body: 'Your sign-in token is verified by our server on each request. Your role (car owner, fleet, workshop and so on) comes from our database, never from your browser, so it can’t be changed by editing the page.',
  },
  {
    title: 'You see only your own records',
    body: 'You can open vehicles you registered and those an owner has shared with your organisation. Anything else returns “not found”, so other people’s records can’t even be confirmed to exist.',
  },
  {
    title: 'Sharing needs your permission',
    body: 'A workshop or insurer sees a vehicle’s records only after you grant access, for a period you choose. You can revoke it at any time, and grants and revocations are logged.',
  },
  {
    title: 'Uploads are handled carefully',
    body: 'Only PDFs up to 10 MB are accepted, and the file is checked to really be a PDF. It is read to extract the figures and is not stored.',
  },
  {
    title: 'Limits against abuse',
    body: 'Requests are rate-limited, and the site sends standard browser security headers. Sign-up can only create car owner, fleet or workshop accounts.',
  },
  {
    title: 'Tamper-evident records',
    body: 'Saved checks get a SHA-256 fingerprint. The fingerprint goes into an append-only log where each entry is chained to the one before; re-checking later shows whether the record was edited. We run that log ourselves, so it is not an independent witness. It proves the record is unchanged, not that the events in it happened.',
  },
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicNavbar tone="dark" />
      <main>
        <PageHero
          compact
          title="How we look after"
          accent="your records."
          body="Plain answers to what we protect and how. If something here stops being true, we change the page."
        />

        <section className="bg-paper px-5 py-24">
          <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-2 lg:grid-cols-3">
            {CONTROLS.map((c, i) => (
              <Reveal key={c.title}>
                <div className="h-full rounded-2xl bg-white p-7 ring-1 ring-ink-100">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-950 font-display text-base font-bold text-signal">{i + 1}</span>
                  <h2 className="mt-5 font-display text-xl font-bold tracking-tight text-ink-950">{c.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-500">{c.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="bg-white px-5 py-24">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <Reveal>
              <h2 className="font-display text-4xl font-bold leading-[1] tracking-[-0.01em] text-ink-950">What we don’t do.</h2>
            </Reveal>
            <ul className="border-t border-ink-100 text-lg text-ink-700">
              {[
                'Sell or share your data with insurers, brokers or advertisers',
                'Send anything to an insurer on your behalf',
                'Produce fraud or risk scores about you',
                'Keep the PDFs you upload',
              ].map((t) => (
                <li key={t} className="border-b border-ink-100 py-5">{t}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="px-5 pb-24">
          <p className="mx-auto max-w-6xl text-sm text-ink-500">
            Found a security problem? Email <a href={`mailto:${BRAND.contactEmail}?subject=Security`} className="font-semibold text-ink-950 underline-offset-2 hover:underline">{BRAND.contactEmail}</a>. See also the{' '}
            <Link href="/privacy" className="font-semibold text-ink-950 underline-offset-2 hover:underline">privacy notice</Link>.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
