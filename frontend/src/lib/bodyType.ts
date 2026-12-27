/**
 * Body style of a vehicle, inferred from its make and model. Drives the
 * illustrations (side view and damage diagram); never used in any calculation.
 */

export type BodyType = 'hatchback' | 'sedan' | 'suv' | 'mpv' | 'van' | 'pickup' | 'minitruck' | 'truck' | 'auto' | 'bus' | 'motorcycle' | 'scooter';

export const BODY_LABEL: Record<BodyType, string> = {
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  suv: 'SUV',
  mpv: 'MPV',
  van: 'Van',
  pickup: 'Pickup',
  minitruck: 'Mini truck',
  truck: 'Truck',
  auto: 'Auto',
  bus: 'Bus',
  motorcycle: 'Motorcycle',
  scooter: 'Scooter',
};

// Order matters: the first match wins, so specific names ("bolero maxi truck")
// come before broader ones ("bolero").
const RULES: [BodyType, string[]][] = [
  ['minitruck', ['ace', 'super carry', 'jeeto', 'dost', 'supro mini', 'intra v', 'zor grand']],
  ['pickup', ['maxi truck', 'pik-up', 'pikup', 'pickup', 'pick-up', 'camper', 'yodha', 'd-max', 'hilux', 'intra', 'bolero city']],
  ['van', ['eeco', 'omni', 'winger', 'urbania', 'traveller', 'supro van', 'versa']],
  ['mpv', ['innova', 'ertiga', 'xl6', 'carens', 'triber', 'marazzo', 'rumion', 'carnival', 'invicto', 'lodgy', 'mobilio', 'evalia']],
  [
    'suv',
    [
      'creta', 'nexon', 'brezza', 'venue', 'seltos', 'sonet', 'punch', 'harrier', 'safari', 'scorpio', 'xuv', 'thar', 'fortuner', 'hector',
      'astor', 'kushaq', 'taigun', 'kiger', 'magnite', 'grand vitara', 'hyryder', 'elevate', 'exter', 'fronx', 'jimny', 'alcazar', 'tucson',
      'compass', 'meridian', 'bolero', 'urban cruiser', 'windsor', 'zs ev', 'curvv', 'ecosport', 'duster', 'gloster', 'kodiaq', 'tiguan', 'sierra', 'aircross',
    ],
  ],
  [
    'sedan',
    ['dzire', 'city', 'ciaz', 'verna', 'aura', 'amaze', 'slavia', 'virtus', 'tigor', 'rapid', 'vento', 'sunny', 'civic', 'corolla', 'camry', 'octavia', 'superb', 'elantra', 'xcent', 'etios', 'aspire', 'zest'],
  ],
  [
    'hatchback',
    ['swift', 'alto', 'wagon', 'celerio', 'baleno', 'ignis', 'presso', 'i10', 'i20', 'tiago', 'altroz', 'kwid', 'polo', 'glanza', 'jazz', 'santro', 'c3', 'comet', 'micra', 'redi', 'figo', 'beat', 'brio', 'eon'],
  ],
];

// Checked only when the vehicle is known to be of that kind, because the names clash with cars.
const SCOOTERS = [
  'activa', 'jupiter', 'access', 'ntorq', 'dio', 'fascino', 'ray', 'rayzr', 'burgman', 'pleasure', 'destini', 'maestro', 'aerox', 'chetak', 'iqube',
  'ola', 's1', 'ather', '450x', '450s', 'rizta', 'vida', 'vespa', 'aprilia', 'avenis', 'grazia', 'aviator', 'wego', 'zest', 'scooty', 'scooter', 'ampere', 'okinawa', 'xoom',
];
const AUTOS = ['rickshaw', 'auto', 'ape', 'compact re', 'maxima', 'gogo', 'alfa', 'treo', 'king', 'gem', 'gemini', 'bajaj', 'piaggio', 'tvs', 'atul', 'e-rickshaw'];
const BUSES = ['bus', 'starbus', 'viking', 'skyline', 'lynx', 'cruzio', 'ashok leyland', 'eicher', 'bharatbenz', 'sml isuzu', 'volvo', 'magna'];
const TRUCKS = ['truck', 'tipper', 'lorry', 'ultra', 'prima', 'signa', 'lpt', 'sfc', '407', '709', '909', '1109', 'ecomet', 'boss', 'partner', 'pro', 'blazo', 'furio', 'bharatbenz', 'eicher', 'ashok leyland', 'sml isuzu'];

const names = (name: string, words: string[]) => words.some((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(name));

export function bodyTypeOf(v: { make?: string; model?: string; usage_type?: string | null }): BodyType {
  const name = `${v.make ?? ''} ${v.model ?? ''}`.toLowerCase();
  if (v.usage_type === 'TWO_WHEELER') return names(name, SCOOTERS) ? 'scooter' : 'motorcycle';
  for (const [type, words] of RULES) if (names(name, words)) return type;
  if (v.usage_type === 'BUS') return 'bus';
  if (v.usage_type === 'PASSENGER_COMMERCIAL') return names(name, BUSES) ? 'bus' : names(name, AUTOS) ? 'auto' : 'van';
  if (v.usage_type === 'GOODS_CARRIER' && names(name, TRUCKS)) return 'truck';
  if (v.usage_type === 'GOODS_CARRIER') return 'pickup';
  return v.usage_type === 'TAXI' ? 'sedan' : 'hatchback';
}

// Real-world paint shades. Each vehicle keeps the same colour (hash of its id).
const PAINTS = [
  { body: '#e9edf3', shade: '#c3ccd9' }, // pearl white
  { body: '#9aa5b4', shade: '#6f7b8c' }, // metallic silver
  { body: '#1f3d2e', shade: '#11241a' }, // midnight blue
  { body: '#a3262c', shade: '#6e171c' }, // fire red
  { body: '#2c3138', shade: '#16191e' }, // graphite
  { body: '#8a5a3c', shade: '#5e3b26' }, // ocean blue
  { body: '#6c7346', shade: '#474c2c' }, // olive
  { body: '#c8a96a', shade: '#957a45' }, // champagne
];

export function paintFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PAINTS[h % PAINTS.length];
}

/** Private electric vehicles carry green plates in India. */
export const isElectric = (v: { fuel_type?: string | null }) => /^(electric|ev|bev)$/i.test((v.fuel_type ?? '').trim());
