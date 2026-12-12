import type {
  LatLng,
  MemberPreference,
  SupportedCity,
  Venue,
} from '../types/plansync';

export const CITY_CENTERS: Record<SupportedCity, LatLng> = {
  Magdeburg: { lat: 52.1205, lng: 11.6276 },
  Berlin: { lat: 52.52, lng: 13.405 },
};

/**
 * Three illustrative demo profiles automatically loaded in the Data Science Lab
 * when no real group with members exists yet.
 *
 * Designed to clearly demonstrate trade-offs across the three ranking approaches:
 * - Maya: loves cafés & restaurants, strongly dislikes nightclubs (1)
 * - Liam: loves nightclubs (5) & bars (5), dislikes cafés (2)
 * - Sofia: loves pubs (5), restaurants (4), cafés (4), dislikes nightclubs (1)
 *
 * Notice:
 * - Popularity-based puts the hyper-popular nightclub #1 (despite Maya & Sofia rating it 1 -> min=1, disparity=4).
 * - Average-preference favors restaurants/bars (high mean, moderate disparity).
 * - Fairness-aware (alpha=0.5 or lower) lifts balanced venues like restaurants/cafés/pubs where nobody is unhappy (high min, low disparity).
 */
export const DEMO_MEMBER_PROFILES: MemberPreference[] = [
  {
    id: 'demo-maya',
    nickname: 'Maya (Demo)',
    ratings: {
      restaurant: 4,
      cafe: 5,
      nightclub: 1,
      bar: 2,
      pub: 3,
    },
    maxBudgetEur: 28,
    maxDistanceKm: 4.5,
    availableFrom: '18:00',
    availableTo: '23:00',
    consentGiven: true,
    submittedAt: '2026-10-15T17:00:00.000Z',
  },
  {
    id: 'demo-liam',
    nickname: 'Liam (Demo)',
    ratings: {
      restaurant: 4,
      cafe: 2,
      nightclub: 5,
      bar: 5,
      pub: 4,
    },
    maxBudgetEur: 45,
    maxDistanceKm: 6.0,
    availableFrom: '19:00',
    availableTo: '02:00',
    consentGiven: true,
    submittedAt: '2026-10-15T17:05:00.000Z',
  },
  {
    id: 'demo-sofia',
    nickname: 'Sofia (Demo)',
    ratings: {
      restaurant: 4,
      cafe: 4,
      nightclub: 1,
      bar: 4,
      pub: 5,
    },
    maxBudgetEur: 32,
    maxDistanceKm: 5.0,
    availableFrom: '18:30',
    availableTo: '23:30',
    consentGiven: true,
    submittedAt: '2026-10-15T17:12:00.000Z',
  },
];

function computeGoogleStylePopularity(rating: number, reviewCount: number): {
  raw: number;
  normalized: number;
} {
  const raw = rating * Math.log(1 + reviewCount);
  // Reference scale: 5.0 * ln(1 + 5000) ≈ 42.6 -> map to 0..100 cleanly
  const normalized = Math.min(100, Math.round((raw / 42.6) * 100));
  return { raw: Number(raw.toFixed(2)), normalized };
}

function buildDemoVenue(
  v: Omit<Venue, 'source' | 'popularityScore' | 'rawPopularityScore' | 'popularityNote'> & {
    rating: number;
    reviewCount: number;
  }
): Venue {
  const { raw, normalized } = computeGoogleStylePopularity(v.rating, v.reviewCount);
  return {
    ...v,
    source: 'demo',
    rawPopularityScore: raw,
    popularityScore: normalized,
    popularityNote: `Synthetic popularity: ${v.rating.toFixed(1)} × ln(1 + ${v.reviewCount}) = ${raw.toFixed(2)}`,
  };
}

/**
 * 7 synthetic venues for Magdeburg (Default Offline Demo)
 */
export const DEMO_VENUES_MAGDEBURG: Venue[] = [
  buildDemoVenue({
    id: 'demo-md-1',
    name: 'Pulse Factory Club',
    category: 'nightclub',
    city: 'Magdeburg',
    lat: 52.1268,
    lng: 11.6352,
    address: 'Halberstädter Str. 42, 39112 Magdeburg',
    rating: 4.8,
    reviewCount: 3840,
    priceLevel: 3,
    estimatedBudgetEur: 36,
    reviewSummary:
      'Synthetic summary: High-energy late-night techno venue praised for its sound system and lighting, though quieter guests frequently mention heavy crowds, long queues, and steep drink prices.',
    openingHours: 'Fri–Sat 22:00–05:00',
  }),
  buildDemoVenue({
    id: 'demo-md-2',
    name: 'Elbe Roastery & Café',
    category: 'cafe',
    city: 'Magdeburg',
    lat: 52.1231,
    lng: 11.6318,
    address: 'Breiter Weg 118, 39104 Magdeburg',
    rating: 4.7,
    reviewCount: 640,
    priceLevel: 1,
    estimatedBudgetEur: 14,
    reviewSummary:
      'Synthetic summary: Calm specialty coffeehouse with house-roasted beans, homemade cakes, and spacious wooden tables well suited for unhurried group conversation.',
    openingHours: 'Mon–Sun 08:30–20:00',
  }),
  buildDemoVenue({
    id: 'demo-md-3',
    name: 'Hasselbach Bistro & Kitchen',
    category: 'restaurant',
    city: 'Magdeburg',
    lat: 52.1182,
    lng: 11.6242,
    address: 'Hasselbachplatz 6, 39104 Magdeburg',
    rating: 4.6,
    reviewCount: 1180,
    priceLevel: 2,
    estimatedBudgetEur: 25,
    reviewSummary:
      'Synthetic summary: Seasonal European kitchen with generous vegetarian and shared-plate options; groups appreciate the balanced acoustics and consistent table service.',
    openingHours: 'Tue–Sun 12:00–22:30',
  }),
  buildDemoVenue({
    id: 'demo-md-4',
    name: 'Copper & Rye Cocktail Bar',
    category: 'bar',
    city: 'Magdeburg',
    lat: 52.1249,
    lng: 11.6215,
    address: 'Otto-von-Guericke-Str. 29, 39104 Magdeburg',
    rating: 4.7,
    reviewCount: 1920,
    priceLevel: 3,
    estimatedBudgetEur: 32,
    reviewSummary:
      'Synthetic summary: Dimly lit craft cocktail lounge with inventive seasonal drinks and vinyl playlists; popular on weekends with limited seating for larger parties.',
    openingHours: 'Wed–Sun 18:00–02:00',
  }),
  buildDemoVenue({
    id: 'demo-md-5',
    name: 'Alte Brauerei Taproom',
    category: 'pub',
    city: 'Magdeburg',
    lat: 52.1159,
    lng: 11.6331,
    address: 'Sternstraße 19, 39104 Magdeburg',
    rating: 4.5,
    reviewCount: 890,
    priceLevel: 2,
    estimatedBudgetEur: 20,
    reviewSummary:
      'Synthetic summary: Neighborhood craft pub serving regional pilsners, non-alcoholic brews, and warm pretzels in a relaxed courtyard setting.',
    openingHours: 'Mon–Sun 16:00–00:30',
  }),
  buildDemoVenue({
    id: 'demo-md-6',
    name: 'Domviertel Trattoria',
    category: 'restaurant',
    city: 'Magdeburg',
    lat: 52.1214,
    lng: 11.6388,
    address: 'Domplatz 11, 39104 Magdeburg',
    rating: 4.4,
    reviewCount: 510,
    priceLevel: 2,
    estimatedBudgetEur: 24,
    reviewSummary:
      'Synthetic summary: Wood-fired sourdough pizzas and fresh pasta steps from the cathedral; welcoming staff and reliable value for mixed-taste student groups.',
    openingHours: 'Mon–Sun 11:30–22:30',
  }),
  buildDemoVenue({
    id: 'demo-md-7',
    name: 'Velvet Basement Lounge',
    category: 'nightclub',
    city: 'Magdeburg',
    lat: 52.1319,
    lng: 11.6164,
    address: 'Walther-Rathenau-Str. 74, 39106 Magdeburg',
    rating: 4.6,
    reviewCount: 2450,
    priceLevel: 3,
    estimatedBudgetEur: 34,
    reviewSummary:
      'Synthetic summary: Iconic underground dance floor with guest DJs and late hours; loved by nightlife regulars, but too loud for conversation-focused outings.',
    openingHours: 'Fri–Sat 23:00–06:00',
  }),
];

/**
 * 7 synthetic venues for Berlin (Offline Demo when Berlin is active)
 */
export const DEMO_VENUES_BERLIN: Venue[] = [
  buildDemoVenue({
    id: 'demo-be-1',
    name: 'Substation 94 Club',
    category: 'nightclub',
    city: 'Berlin',
    lat: 52.5112,
    lng: 13.4426,
    address: 'Köpenicker Str. 94, 10179 Berlin',
    rating: 4.8,
    reviewCount: 4120,
    priceLevel: 3,
    estimatedBudgetEur: 38,
    reviewSummary:
      'Synthetic summary: Renowned industrial club with marathon weekend sets; huge crowd appeal for electronic music fans, polarizing for guests seeking relaxed conversation.',
    openingHours: 'Fri–Mon 23:00–08:00',
  }),
  buildDemoVenue({
    id: 'demo-be-2',
    name: 'Spreewerk Specialty Café',
    category: 'cafe',
    city: 'Berlin',
    lat: 52.5236,
    lng: 13.3982,
    address: 'Torstraße 144, 10119 Berlin',
    rating: 4.7,
    reviewCount: 720,
    priceLevel: 1,
    estimatedBudgetEur: 15,
    reviewSummary:
      'Synthetic summary: Bright minimalist roastery offering pour-overs, pastries, and quiet corner booths ideal for catching up without shouting.',
    openingHours: 'Mon–Sun 08:00–19:30',
  }),
  buildDemoVenue({
    id: 'demo-be-3',
    name: 'Mitte Harvest Table',
    category: 'restaurant',
    city: 'Berlin',
    lat: 52.5261,
    lng: 13.4094,
    address: 'Linienstraße 88, 10119 Berlin',
    rating: 4.6,
    reviewCount: 1340,
    priceLevel: 2,
    estimatedBudgetEur: 26,
    reviewSummary:
      'Synthetic summary: Modern neighborhood kitchen featuring seasonal sharing plates and plant-forward mains; consistently high marks for accommodating mixed groups.',
    openingHours: 'Tue–Sun 12:00–23:00',
  }),
  buildDemoVenue({
    id: 'demo-be-4',
    name: 'Amber Glass Cocktail Bar',
    category: 'bar',
    city: 'Berlin',
    lat: 52.5158,
    lng: 13.4188,
    address: 'Oranienstraße 51, 10969 Berlin',
    rating: 4.7,
    reviewCount: 2180,
    priceLevel: 3,
    estimatedBudgetEur: 33,
    reviewSummary:
      'Synthetic summary: Intimate mixology bar known for botanical infusions and moody jazz; draws lively crowds after 21:00 with premium drink pricing.',
    openingHours: 'Tue–Sun 18:00–02:30',
  }),
  buildDemoVenue({
    id: 'demo-be-5',
    name: 'Kiez Brauhaus & Pub',
    category: 'pub',
    city: 'Berlin',
    lat: 52.5295,
    lng: 13.4148,
    address: 'Kastanienallee 34, 10435 Berlin',
    rating: 4.5,
    reviewCount: 960,
    priceLevel: 2,
    estimatedBudgetEur: 21,
    reviewSummary:
      'Synthetic summary: Unpretentious craft beer tavern with rotating local taps, pub fare, and long communal tables suited for casual group meetups.',
    openingHours: 'Mon–Sun 15:00–01:00',
  }),
  buildDemoVenue({
    id: 'demo-be-6',
    name: 'Rosenthaler Osteria',
    category: 'restaurant',
    city: 'Berlin',
    lat: 52.5278,
    lng: 13.4015,
    address: 'Rosenthaler Str. 62, 10119 Berlin',
    rating: 4.5,
    reviewCount: 590,
    priceLevel: 2,
    estimatedBudgetEur: 24,
    reviewSummary:
      'Synthetic summary: Warm neighborhood trattoria offering handmade pasta, crisp salads, and fair prices; praised for speedy service and friendly atmosphere.',
    openingHours: 'Mon–Sun 11:30–22:30',
  }),
  buildDemoVenue({
    id: 'demo-be-7',
    name: 'Klangraum Nightclub',
    category: 'nightclub',
    city: 'Berlin',
    lat: 52.5074,
    lng: 13.4281,
    address: 'Revaler Str. 18, 10245 Berlin',
    rating: 4.6,
    reviewCount: 2680,
    priceLevel: 3,
    estimatedBudgetEur: 35,
    reviewSummary:
      'Synthetic summary: Multi-room clubbing staple with international lineups and late closing times; thrilling for club enthusiasts, tiring for casual diners.',
    openingHours: 'Fri–Sun 23:00–07:00',
  }),
];

export function getDemoVenuesForCity(city: SupportedCity): Venue[] {
  return city === 'Berlin' ? DEMO_VENUES_BERLIN : DEMO_VENUES_MAGDEBURG;
}
