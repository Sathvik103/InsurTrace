import { LegalPage } from '@/components/public/LegalPage';

export default function DisclaimerPage() {
  return (
    <LegalPage
      title="What our numbers"
      accent="can and can’t tell you."
      intro="Faisla is a decision-support tool. It is not an insurer, broker or corporate agent registered with IRDAI, and it gives no insurance or financial advice."
      updated="December 2026"
      sections={[
        {
          id: 'estimates',
          title: 'Estimates, not settlements',
          body: <p>Results are calculated from the policy details and repair figures you enter, using the depreciation schedule commonly applied in Indian motor insurance (General Regulation 8 of the former India Motor Tariff), your deductible and your IDV. Your policy wording, endorsements and the surveyor’s findings can change the actual amount.</p>,
        },
        {
          id: 'commercial',
          title: 'Goods vehicles, autos and buses',
          body: <p>Standard commercial policies (endorsement IMT 21) leave out lamps, tyres, tubes, mudguards, bonnet, side parts, bumpers and paint, except in a total loss. With the IMT 23 add-on we assume the insurer pays half of those parts after depreciation. We count doors as side parts. When you upload a quote, we go by the words on each line, so check which lines are marked.</p>,
        },
        {
          id: 'ncb',
          title: 'No-Claim Bonus',
          body: <p>We assume the usual rule: a claim resets the No-Claim Bonus to 0% at renewal, unless you have an NCB-protection add-on. Check your own policy for how your insurer applies it.</p>,
        },
        {
          id: 'renewal',
          title: 'Renewal check',
          body: <p>The renewal check compares the add-on prices you enter with what each add-on would save on a repair you describe. It assumes a steady premium and one such repair every so many years. It doesn’t recommend an insurer or a policy, and add-on terms differ, so read the wording before you buy.</p>,
        },
        {
          id: 'repair-or-sell',
          title: 'Repair or sell',
          body: <p>The repair-or-sell comparison uses the values you enter for the car after repair and any offer for it as it is. It is arithmetic, not a valuation. The 75%-of-IDV total-loss line is a common policy rule, not a universal one; your insurer decides whether a car is a total loss.</p>,
        },
        {
          id: 'documents',
          title: 'Reading documents',
          body: <p>Figures read from a PDF are suggestions. Each one is marked with where it came from, and you should check them before relying on the result. Scanned or photographed pages can’t be read yet.</p>,
        },
        {
          id: 'ledger',
          title: 'What a sealed record proves',
          body: <p>A sealed fingerprint shows a saved record hasn’t changed since it was saved. It does not show that an accident, repair or inspection happened as described. The integrity log is run by Faisla, not by an independent party.</p>,
        },
      ]}
    />
  );
}
