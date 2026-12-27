/** What to settle at each point in a vehicle's life. Shown on /renewal; wording follows the vehicle type. */

import type { VehicleKind } from '@/lib/vehicleKind';

export interface CycleStage {
  id: string;
  title: string;
  points: string[];
  link: { label: string; href: string };
}

export function coverCycle(kind: VehicleKind): CycleStage[] {
  const personal = kind === 'car' || kind === 'bike';
  const limited = kind === 'goods' || kind === 'passenger';
  const noun = kind === 'bike' ? 'two-wheeler' : kind === 'car' ? 'car' : 'vehicle';
  return [
    {
      id: 'buying',
      title: 'Buying cover',
      points: [
        personal
          ? 'You must have third-party cover and personal accident cover for the owner, unless you already have accident cover elsewhere. The rest is your choice.'
          : 'Third-party cover is required by law. Damage to your own vehicle is optional, though a lender may insist on it.',
        personal
          ? `Third-party cover does not automatically protect ${kind === 'bike' ? 'the person riding behind you' : 'everyone riding with you'}. Since 15 December 2026 the insurer must offer that as a separate choice, with its own price.`
          : limited
            ? 'The basic policy leaves out lamps, tyres, mudguards, bumpers, bonnet, side parts and paint. Ask for IMT 23 if you want them covered.'
            : 'Check that the policy says the vehicle is used for hire. A private policy does not cover hire or reward.',
      ],
      link: personal ? { label: 'The four parts of a policy', href: '/learn/four-part-policy' } : { label: 'Commercial cover explained', href: '/learn/commercial-cover' },
    },
    {
      id: 'during',
      title: 'When something breaks',
      points: ['Compare the insurer’s share with the bonus you would lose before you call them. Small repairs are often cheaper to pay for yourself.'],
      link: kind === 'bike' || limited ? { label: 'Should I claim or pay?', href: '/learn/claim-or-pay' } : { label: 'Check a claim', href: '/decision' },
    },
    {
      id: 'renewing',
      title: 'Before you renew',
      points: ['Check the bonus on the quote, then each add-on against what it would save you.', 'Renew before the policy ends. Your bonus is lost if you leave a gap of more than 90 days.'],
      link: { label: 'Use the check above', href: '#check' },
    },
    {
      id: 'older',
      title: `When the ${noun} gets old`,
      points: ['The most you can be paid falls each year with the insured value. Compare it with what own-damage cover costs. Third-party cover stays compulsory for as long as you drive it.'],
      link: { label: 'What is IDV?', href: '/learn/idv' },
    },
    {
      id: 'selling',
      title: 'Selling or switching',
      points: [`The bonus belongs to you, not the ${noun}. Ask your insurer for a letter confirming it, then use it on your next vehicle of the same type.`],
      link: { label: 'Keeping your bonus', href: '/learn/keep-bonus' },
    },
  ];
}
