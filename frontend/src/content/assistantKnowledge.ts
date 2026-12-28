/**
 * Curated knowledge base for the Faisla Assistant.
 *
 * General explanations of Indian motor insurance concepts, mostly for private cars, written for
 * non-experts. They describe common practice, not any specific policy: the
 * user's own policy wording and insurer always take precedence. Reviewed
 * against public IRDAI consumer material (policyholder.gov.in) and the India
 * Motor Tariff schedules that insurers commonly still follow.
 */

export interface KnowledgeLink {
  label: string;
  href: string;
}

export interface KnowledgeEntry {
  id: string;
  question: string;
  /** Words and phrases people actually type. */
  keywords: string[];
  answer: string[];
  links?: KnowledgeLink[];
  followUps?: string[];
  topic: 'basics' | 'claims' | 'money' | 'product' | 'privacy';
}

export const LAST_REVIEWED = 'December 2026';

export const KNOWLEDGE: KnowledgeEntry[] = [
  {
    id: 'idv',
    topic: 'basics',
    question: 'What is IDV?',
    keywords: ['idv', 'insured declared value', 'declared value', 'sum insured', 'car value', 'maximum payout', 'market value'],
    answer: [
      'IDV (Insured Declared Value) is the most your insurer will pay in a year. It is usually what you would get if the car were stolen or damaged beyond repair.',
      'It is roughly the showroom price minus depreciation for age. A commonly used schedule is 5% off for under 6 months, 15% up to 1 year, 20% up to 2 years, 30% up to 3, 40% up to 4 and 50% up to 5 years. Older cars have an IDV agreed with the insurer.',
      'A higher IDV means a higher premium but a bigger payout for a total loss. You can find your IDV on the first page of your policy schedule.',
    ],
    followUps: ['What happens if my car is a total loss?', 'How does depreciation reduce my claim?'],
  },
  {
    id: 'ncb',
    topic: 'money',
    question: 'How does No-Claim Bonus (NCB) work?',
    keywords: ['ncb', 'no claim bonus', 'no-claim bonus', 'no claim discount', 'bonus', 'discount', 'claim free', 'lose ncb', 'ncb reset'],
    answer: [
      'NCB is a discount on the own-damage part of your premium, earned for every year you do not make a claim. The usual steps are 20% after 1 claim-free year, then 25%, 35%, 45% and a maximum of 50% after 5 years.',
      'If you make a claim, the NCB usually drops to 0% at your next renewal. Losing a 35–50% discount can cost more than a small repair, which is why Faisla compares claiming with paying yourself.',
      'NCB belongs to you, not the car. You can usually carry it to a new car or a new insurer. Third-party premium is not discounted by NCB.',
    ],
    followUps: ['Should I claim or pay myself?', 'What is NCB protection?'],
  },
  {
    id: 'ncb-protect',
    topic: 'money',
    question: 'What is NCB protection?',
    keywords: ['ncb protection', 'ncb protect', 'protect ncb', 'ncb add-on', 'keep ncb'],
    answer: [
      'NCB protection is an optional add-on. It lets you make a limited number of claims (often one per year) without losing your No-Claim Bonus.',
      'If you have it, claiming usually costs you much less in future premiums. Check your policy schedule for “NCB Protect” or similar. Terms differ between insurers.',
    ],
    followUps: ['How does No-Claim Bonus (NCB) work?'],
  },
  {
    id: 'deductible',
    topic: 'money',
    question: 'What is a deductible?',
    keywords: ['deductible', 'excess', 'compulsory deductible', 'voluntary deductible', 'compulsory excess', 'pay first'],
    answer: [
      'The deductible (or “excess”) is the part of every own-damage claim that you always pay yourself.',
      'The compulsory deductible commonly applied to private cars is ₹1,000 for engines up to 1,500cc and ₹2,000 above 1,500cc. For bikes and scooters it is usually ₹100.',
      'A voluntary deductible is an extra amount you agree to pay in exchange for a lower premium. Both are added together when a claim is settled. Your policy schedule lists the exact amounts.',
    ],
    followUps: ['How was my estimated payout calculated?'],
  },
  {
    id: 'depreciation',
    topic: 'money',
    question: 'How does depreciation reduce my claim?',
    keywords: ['depreciation', 'dep', 'parts depreciation', 'why less', 'deduction', 'plastic', 'metal', 'rubber', 'glass', 'fibre', 'fiberglass'],
    answer: [
      'For replaced parts, insurers usually pay less than the new-part price, depending on the material and the car’s age.',
      'Commonly applied rates: rubber, nylon and plastic parts, and batteries, 50%. Fibreglass 30%. Glass 0%.',
      'Metal parts by car age: nil up to 6 months, 5% up to 1 year, 10% up to 2, 15% up to 3, 25% up to 4, 35% up to 5, 40% up to 10 years and 50% after that.',
      'Labour is not depreciated. A zero-depreciation add-on removes most of these deductions.',
    ],
    followUps: ['What is zero depreciation cover?', 'How was my estimated payout calculated?'],
  },
  {
    id: 'zero-dep',
    topic: 'basics',
    question: 'What is zero depreciation cover?',
    keywords: ['zero dep', 'zero depreciation', 'nil dep', 'nil depreciation', 'bumper to bumper', 'bumper-to-bumper'],
    answer: [
      'Zero-depreciation (also called “nil dep” or “bumper-to-bumper”) is an add-on. With it, the insurer pays for replaced parts without deducting depreciation.',
      'It usually still excludes consumables like oil, nuts and bolts, and it often limits how many claims per year qualify. It is most valuable for newer cars with costly plastic and fibre parts.',
    ],
    links: [{ label: 'Is it worth the price?', href: '/renewal' }],
    followUps: ['How does depreciation reduce my claim?'],
  },
  {
    id: 'claim-or-pay',
    topic: 'money',
    question: 'Should I claim or pay myself?',
    keywords: ['should i claim', 'claim or pay', 'pay myself', 'self pay', 'out of pocket', 'worth claiming', 'small repair', 'is it worth'],
    answer: [
      'Claiming makes sense when the insurer’s payout is clearly larger than what claiming costs you. That cost is your deductible, the depreciation you pay, and the No-Claim Bonus discount you lose at renewal.',
      'For small repairs, losing a 35–50% NCB often costs more than the repair itself, so paying yourself can be cheaper.',
      'Faisla’s claim check works this out with your own numbers and shows every step. Open it from “Check a claim”.',
    ],
    links: [{ label: 'Check a claim', href: '/decision' }],
    followUps: ['How does No-Claim Bonus (NCB) work?', 'How was my estimated payout calculated?'],
  },
  {
    id: 'payout-calc',
    topic: 'money',
    question: 'How was my estimated payout calculated?',
    keywords: ['how calculated', 'calculation', 'estimated payout', 'payout', 'how much will insurer pay', 'insurer pay', 'formula', 'breakdown'],
    answer: [
      'Faisla starts from your total repair bill. It subtracts depreciation on the parts (based on material and car age, unless you have zero-dep), then your deductible, and caps the result at your IDV.',
      'That gives the estimated insurer payout. Your out-of-pocket cost is the bill minus that payout.',
      'It then adds the No-Claim Bonus discount you would lose next year to compare claiming with paying yourself, and checks the same comparison over three years, because a bonus takes years to rebuild. If claiming is cheaper at first but costs more over three years, it says so. These are fixed published rules, not AI guesses. The final settlement is always decided by your insurer and surveyor.',
    ],
    followUps: ['How does depreciation reduce my claim?', 'Is this the amount my insurer will pay?'],
  },
  {
    id: 'not-final',
    topic: 'product',
    question: 'Is this the amount my insurer will pay?',
    keywords: ['trust', 'reliable', 'exact', 'guaranteed', 'final amount', 'will insurer pay', 'accurate', 'approve', 'approval', 'reject', 'settlement'],
    answer: [
      'No. Faisla gives an estimate using standard rules so that you can decide what to do. It does not approve or reject claims and is not connected to any insurer.',
      'Your insurer’s surveyor inspects the damage and settles the claim under your exact policy wording. Actual amounts can differ, for example because of add-ons, policy exclusions or the surveyor’s assessment of parts.',
    ],
    followUps: ['What does a surveyor do?'],
  },
  {
    id: 'documents',
    topic: 'claims',
    question: 'What documents do I need for a claim?',
    keywords: ['documents', 'papers', 'what do i need', 'required documents', 'fir', 'rc', 'driving licence', 'license', 'claim form', 'kyc'],
    answer: [
      'Insurers commonly ask for:',
      '• the claim form and a copy of the policy\n• the vehicle RC (registration certificate)\n• the driving licence of the person driving\n• the workshop repair estimate and photos of the damage\n• KYC details',
      'An FIR is usually needed for theft, a major accident, or when a third party is injured or their property is damaged. Check your insurer’s list, because requirements vary.',
    ],
    followUps: ['Cashless or reimbursement claim: what’s the difference?', 'How do I start a claim?'],
  },
  {
    id: 'start-claim',
    topic: 'claims',
    question: 'How do I start a claim?',
    keywords: ['start claim', 'file claim', 'raise claim', 'register claim', 'how to claim', 'claim process', 'intimate', 'inform insurer'],
    answer: [
      '1. Inform your insurer as soon as possible through their app, website or helpline. Most policies set a time limit.',
      '2. Take photos and do not repair the car before the insurer allows it.',
      '3. A surveyor inspects the damage.',
      '4. The workshop repairs the car. In a cashless claim the insurer pays the workshop directly; otherwise you pay and get reimbursed.',
      'Faisla does not file claims for you. Use it beforehand to check whether claiming is worth it.',
    ],
    followUps: ['What documents do I need for a claim?', 'Should I claim or pay myself?'],
  },
  {
    id: 'cashless',
    topic: 'claims',
    question: 'Cashless or reimbursement claim: what’s the difference?',
    keywords: ['cashless', 'reimbursement', 'network garage', 'network workshop', 'pay later', 'garage'],
    answer: [
      'Cashless: you repair at one of the insurer’s network workshops, and the insurer pays the workshop directly. You pay only your share (deductible, depreciation, anything not covered).',
      'Reimbursement: you repair at any workshop, pay the full bill, then submit bills to the insurer for repayment. That takes longer.',
    ],
    followUps: ['How do I start a claim?'],
  },
  {
    id: 'surveyor',
    topic: 'claims',
    question: 'What does a surveyor do?',
    keywords: ['surveyor', 'loss assessor', 'inspection', 'assessor', 'survey'],
    answer: [
      'A surveyor (loss assessor) is a licensed professional appointed by the insurer. They inspect the damage, decide which parts need repair or replacement, and assess the claim amount.',
      'Their report is a key input to what the insurer finally pays.',
    ],
  },
  {
    id: 'total-loss',
    topic: 'claims',
    question: 'What happens if my car is a total loss?',
    keywords: ['total loss', 'totaled', 'write off', 'written off', 'beyond repair', 'stolen', 'theft', 'constructive total loss'],
    answer: [
      'If the car is stolen, or the repair cost is too high compared with its value, the insurer may treat it as a total loss and pay up to the IDV, minus your deductible.',
      'Many policies treat repairs above about 75% of the IDV as a “constructive total loss”. Your policy wording sets the exact rule.',
    ],
    followUps: ['What is IDV?', 'Should I repair my car or sell it?'],
  },
  {
    id: 'repair-or-sell',
    topic: 'money',
    question: 'Should I repair my car or sell it?',
    keywords: ['sell', 'sell instead', 'repair or sell', 'not worth repairing', 'scrap', 'exchange', 'as is', 'resale', 'too expensive to repair', 'value'],
    answer: [
      'Compare what you are left with in each case. Repair and keep: the car’s value once repaired, minus what the repair costs you (on the cheaper of claiming or paying yourself). Sell as it is: the offer for the damaged car.',
      'So if a buyer offers more than (value after repair − your repair cost), selling comes out ahead. Accident-repaired cars often sell for less than undamaged ones, so use a realistic value.',
      'When the repair bill passes about 75% of the IDV, many policies treat the car as a total loss: the insurer may pay the IDV minus your deductible and keep the damaged car. That counts as a claim, so the No-Claim Bonus is lost too.',
      'The claim check shows this comparison automatically when the repair bill is large next to your IDV.',
    ],
    followUps: ['What happens if my car is a total loss?', 'What is IDV?'],
  },
  {
    id: 'third-party',
    topic: 'basics',
    question: 'What is third-party vs own-damage cover?',
    keywords: ['third party', 'third-party', 'own damage', 'od', 'tp', 'comprehensive', 'mandatory', 'liability'],
    answer: [
      'Third-party cover pays for injury or damage you cause to other people or their property. It is mandatory by law in India.',
      'Own-damage cover pays for damage to your own car. A comprehensive policy includes both.',
      'NCB, deductible and depreciation apply to own-damage claims. Faisla’s claim check is about own-damage repairs.',
    ],
    followUps: ['What are the four parts of a car or bike policy?'],
  },
  {
    id: 'four-part-policy',
    topic: 'basics',
    question: 'What are the four parts of a car or bike policy?',
    keywords: ['four layer', 'four-layer', 'four parts', '4 layer', 'new rules', 'december 2026', 'option form', 'occupant', 'pillion', 'passenger cover', 'irdai circular'],
    answer: [
      'Policies for private cars and two-wheelers issued from 15 December 2026 are set out in four sections, each with its own price: third-party liability, liability to the people riding with you, personal accident, and damage to your own vehicle.',
      'Third-party liability and personal accident cover for the owner are compulsory. You can opt out of the accident part if you already have that cover elsewhere. The other sections are your choice, and the insurer must have you fill in a form to record it.',
      'Look closely at the second section. It covers your legal liability to passengers or a pillion rider, but not to you or your immediate family. You can add it to a policy you already have.',
      'The change did not set new rules for depreciation, deductibles or No-Claim Bonus. Damage to your own vehicle still follows each insurer’s own terms.',
    ],
    links: [
      { label: 'Check a renewal quote', href: '/renewal' },
      { label: 'IRDAI circular, 2 November 2026', href: 'https://irdai.gov.in/document-detail?documentId=9987995' },
    ],
    followUps: ['What is third-party vs own-damage cover?', 'Which add-ons are worth buying?'],
  },
  {
    id: 'which-add-ons',
    topic: 'money',
    question: 'Which add-ons are worth buying?',
    keywords: ['add-on', 'add on', 'addon', 'add-ons', 'worth it', 'which cover', 'engine protection', 'roadside assistance', 'return to invoice', 'rti', 'consumables', 'renewal quote', 'choose policy', 'best plan'],
    answer: [
      'An add-on is worth it when it saves you more than it costs. Take what it would save on one repair and divide by how many years pass between repairs. That is the most it is worth paying each year.',
      'Zero depreciation and No-Claim Bonus protection often work best together. Zero depreciation raises what the insurer pays, and protection stops the claim costing you your bonus.',
      'Engine protection covers damage from flood water or leaking oil. Roadside assistance covers towing and call-outs. Return to invoice tops up the insured value to the price you paid if the vehicle is stolen or written off. These are for rare events, so it depends on where and how you drive.',
      'Faisla does not recommend insurers or policies. Enter the prices on your quote and it does the arithmetic.',
    ],
    links: [{ label: 'Check my renewal quote', href: '/renewal' }],
    followUps: ['What is zero depreciation cover?', 'What is NCB protection?'],
  },
  {
    id: 'bike-insurance',
    topic: 'basics',
    question: 'How is bike and scooter insurance different?',
    keywords: ['bike', 'scooter', 'scooty', 'two wheeler', 'two-wheeler', 'motorcycle', 'motorbike', 'activa'],
    answer: [
      'The main rules are the same as for a car: the same No-Claim Bonus steps, and the same cuts for age on replaced parts. The compulsory deductible is smaller, usually ₹100.',
      'The sums are smaller too. A bonus on a low premium is worth little, so claiming can make sense for a repair that would not be worth claiming on a car.',
      'The person riding behind you is not automatically covered. Ask about the section for a pillion rider when you buy or renew.',
    ],
    links: [{ label: 'Check a claim', href: '/decision' }, { label: 'Check a renewal quote', href: '/renewal' }],
    followUps: ['What are the four parts of a car or bike policy?', 'Which add-ons are worth buying?'],
  },
  {
    id: 'commercial-cover',
    topic: 'basics',
    question: 'What does commercial vehicle insurance leave out?',
    keywords: ['commercial', 'imt 23', 'imt23', 'imt-23', 'imt 21', 'truck', 'tempo', 'goods vehicle', 'goods carrier', 'auto rickshaw', 'bus', 'lorry', 'pickup'],
    answer: [
      'On goods vehicles, autos and buses, the basic policy does not pay for damage to lamps, tyres, tubes, mudguards, the bonnet, side parts, bumpers or paint, unless the vehicle is a total loss. Those are the parts most often damaged.',
      'An add-on called IMT 23 brings them back. In its standard form they are cut for age and you then pay half of what is left. Some insurers sell a fuller version without those cuts.',
      'Taxis are not on that list of exclusions. The No-Claim Bonus steps are the same as for a private car.',
      'The deductible depends on the type and weight of the vehicle, so use the one on your policy schedule.',
    ],
    links: [{ label: 'Is IMT 23 worth the price?', href: '/renewal' }],
    followUps: ['How does No-Claim Bonus (NCB) work?', 'How does fleet claim triage work?'],
  },
  {
    id: 'keep-bonus',
    topic: 'money',
    question: 'How do I keep my bonus when I sell or switch?',
    keywords: ['sell car', 'sold car', 'transfer ncb', 'ncb certificate', 'ncb letter', 'switch insurer', 'change insurer', 'new car bonus', '90 days', 'lapsed', 'expired policy', 'break in'],
    answer: [
      'The bonus is yours, not the vehicle’s. When you sell, it does not pass to the buyer. Ask your insurer for a letter confirming it.',
      'You can usually use it on your next vehicle if it is the same type, such as car to car. You will need proof that you sold the old one.',
      'If you change insurer, the new one can give you the same bonus when you show a renewal notice or that letter.',
      'Renew within 90 days of your policy ending or the bonus is lost. You are uninsured from the day it ends, so don’t drive in the gap.',
    ],
    links: [{ label: 'Check the bonus on my quote', href: '/renewal' }],
    followUps: ['How does No-Claim Bonus (NCB) work?'],
  },
  {
    id: 'premium-next-year',
    topic: 'money',
    question: 'What should I enter as next year’s premium?',
    keywords: ['premium', 'next year premium', 'renewal', 'base premium', 'how much premium', 'own damage premium'],
    answer: [
      'Use the own-damage premium before NCB from your current policy schedule, or a recent renewal quote. That is the amount the NCB discount is taken from.',
      'If you are not sure, your total premium is a reasonable starting point, but the estimate will be less precise. Faisla does not look this up for you.',
    ],
  },
  {
    id: 'ledger',
    topic: 'product',
    question: 'How does sealing a record work?',
    keywords: ['blockchain', 'ledger', 'fabric', 'hyperledger', 'verified', 'verification', 'tamper', 'fingerprint', 'hash', 'anchored', 'transaction', 'seal', 'sealed', 'integrity log'],
    answer: [
      'When you save a check, Faisla takes a fingerprint of it and adds that to a log that can only be added to. Each entry is chained to the one before, so if anyone edits the record later, or the log, the mismatch shows.',
      'It shows the record is unchanged, not that the damage really happened. And we run the log ourselves: it uses the same chaining idea as a blockchain, but it isn’t one.',
    ],
    links: [{ label: 'Check a record', href: '/verification' }],
    followUps: ['Why isn’t my record sealed yet?'],
  },
  {
    id: 'ledger-offline',
    topic: 'product',
    question: 'Why isn’t my record sealed yet?',
    keywords: ['ledger offline', 'not connected', 'pending', 'anchoring pending', 'ledger unavailable', 'why pending', 'retry', 'not sealed', 'ledger not working'],
    answer: [
      'The integrity log didn’t answer when you saved it. The record itself is safe. Open it under Verify and press “Seal it now”.',
      'Your estimate is not affected.',
    ],
    links: [{ label: 'Check a record', href: '/verification' }],
  },
  {
    id: 'what-is-clearclaim',
    topic: 'product',
    question: 'What is Faisla and who is it for?',
    keywords: ['what is faisla', 'what is clearclaim', 'about', 'who are you', 'what can you do', 'help', 'what does this do', 'faisla', 'clearclaim', 'product'],
    answer: [
      'Faisla tells you, before you call your insurer, whether a car insurance claim is worth it: what the insurer might pay, what you’d pay, and how your No-Claim Bonus would be affected.',
      'Car owners use the claim check and the repair-quote X-ray. Fleets use claim triage to decide across many vehicles at once. Workshops use it to show customers what their insurance is likely to cover.',
      'It is independent: not an insurer, not an IRDAI service, and not connected to VAHAN or insurer systems.',
    ],
    followUps: ['Should I claim or pay myself?', 'How does sealing a record work?'],
  },
  {
    id: 'repair-quote-xray',
    topic: 'product',
    question: 'What is the repair-quote X-ray?',
    keywords: ['x-ray', 'xray', 'repair quote', 'workshop quote', 'estimate breakdown', 'line by line', 'which parts', 'who pays'],
    answer: [
      'The X-ray takes a workshop quote and splits every line into what the insurer would likely pay and what you would pay, based on the part’s material and the vehicle’s age. For goods vehicles, autos and buses it also marks the parts that need the IMT 23 add-on.',
      'It highlights the lines costing you the most and points out where a repair instead of a replacement, or zero-dep cover, could reduce your share. It runs on your device and is free without signing up.',
    ],
    links: [{ label: 'Open the X-ray', href: '/xray' }],
    followUps: ['How does depreciation reduce my claim?', 'What is zero depreciation cover?'],
  },
  {
    id: 'fleet-triage',
    topic: 'product',
    question: 'How does fleet claim triage work?',
    keywords: ['fleet', 'many vehicles', 'multiple claims', 'triage', 'taxi', 'logistics', 'company cars', 'bulk'],
    answer: [
      'Fleet triage looks at all your incidents together and decides which to claim and which to pay directly, so the fleet’s total cost is lowest.',
      'No-Claim Bonus is lost once per vehicle, however many claims you make on it. So if one incident on a vehicle is already worth claiming, a smaller incident on the same vehicle can be claimed too at no extra NCB cost. Triage finds these combinations automatically.',
      'You can import incidents from a CSV, export the plan, and save the claims as records.',
      'For a goods vehicle that is off the road, “See affected parcels” shows which deliveries would lose their ride. It uses a sample truck from Piggyback, a sample parcel network, not your own deliveries.',
    ],
    links: [{ label: 'For fleets', href: '/for-fleets' }],
    followUps: ['How does No-Claim Bonus (NCB) work?'],
  },
  {
    id: 'demo',
    topic: 'product',
    question: 'What are “demo records”?',
    keywords: ['demo', 'sample', 'fake', 'example', 'demo record', 'sandbox', 'test data'],
    answer: [
      'Records labelled “Demo” are fictional sample vehicles and policies, there to let you explore Faisla. They are not real customers and not insurer data, even when they use real insurer names for realism.',
      'Add your own vehicle to see estimates for your car.',
    ],
    links: [{ label: 'Add my vehicle', href: '/onboarding' }],
  },
  {
    id: 'upload-policy',
    topic: 'product',
    question: 'How does policy upload work?',
    keywords: ['upload', 'pdf', 'extract', 'scan', 'policy document', 'estimate pdf', 'read my policy', 'document'],
    answer: [
      'You can upload your policy schedule or a workshop estimate as a PDF or a photo. Faisla reads fields such as IDV, NCB, deductible and repair totals using fixed rules (not AI), and shows them for you to check and correct before they are used.',
      'Scans and photos are read too, but digits can be misread, so check those values with extra care.',
    ],
    links: [{ label: 'Upload a document', href: '/decision/extract' }],
  },
  {
    id: 'compare-documents',
    topic: 'product',
    question: 'Can you check my settlement letter?',
    keywords: ['settlement letter', 'mismatch', 'compare', 'letter wrong', 'disagree', 'insurer letter', 'different deductible', 'paid less'],
    answer: [
      'Yes. Upload at least two of your policy, the workshop’s quote and the insurer’s settlement letter. Faisla compares the number plate, policy number, IDV, deductible, zero-dep cover, repair total and repair items, and shows the exact line from each.',
      'If a scan is unclear it says “not sure” instead of guessing. It shows where the papers differ, not who is right, so ask your insurer about anything it finds.',
    ],
    links: [{ label: 'Compare documents', href: '/decision/compare' }],
  },
  {
    id: 'privacy',
    topic: 'privacy',
    question: 'Who can see my vehicle data?',
    keywords: ['privacy', 'data', 'who can see', 'share', 'consent', 'revoke', 'dpdp', 'personal data', 'delete'],
    answer: [
      'Only you, unless you grant access. You can give a workshop, insurer or assessor time-limited access (30, 60 or 90 days) to a vehicle’s records and revoke it at any time from Data & Privacy.',
      'Faisla follows DPDP-aligned principles of consent and data minimisation. The assistant runs in your browser and sends nothing anywhere, unless you switch it to Claude AI, which sends your messages and claim figures to Anthropic.',
    ],
    links: [{ label: 'Data & Privacy', href: '/decision/consent' }],
  },
  {
    id: 'ai-scores',
    topic: 'product',
    question: 'Does Faisla use AI to score my claim?',
    keywords: ['ai', 'machine learning', 'ml', 'fraud score', 'fraud', 'severity', 'model', 'damage detection', 'photo analysis'],
    answer: [
      'Not for money. All payout figures come from fixed, published rules that you can inspect step by step.',
      'Machine-learning features such as fraud or severity scores are switched off, because Faisla does not have access to a validated claims dataset. Showing made-up scores would be misleading.',
    ],
  },
];

export const STARTER_QUESTIONS = [
  'Should I claim or pay myself?',
  'How does No-Claim Bonus (NCB) work?',
  'What is IDV?',
  'What documents do I need for a claim?',
];
