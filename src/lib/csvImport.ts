import { CITY_CENTERS } from '../data/demoData';
import type {
  SupportedCity,
  Venue,
  VenueCategory,
} from '../types/plansync';

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB cap for client safety

const DEFAULT_BUDGET_BY_CATEGORY: Record<VenueCategory, number> = {
  cafe: 14,
  pub: 20,
  restaurant: 26,
  bar: 28,
  nightclub: 34,
};

function parseCsvLines(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normalizeCategory(raw: string, name: string): VenueCategory {
  const text = `${raw} ${name}`.toLowerCase();
  if (text.includes('nightclub') || text.includes('night club') || text.includes('club') || text.includes('disco')) {
    return 'nightclub';
  }
  if (text.includes('pub') || text.includes('brauhaus') || text.includes('tavern') || text.includes('brewery')) {
    return 'pub';
  }
  if (text.includes('cafe') || text.includes('café') || text.includes('coffee') || text.includes('roast') || text.includes('bakery')) {
    return 'cafe';
  }
  if (text.includes('bar') || text.includes('cocktail') || text.includes('lounge') || text.includes('wine')) {
    return 'bar';
  }
  return 'restaurant';
}

function parsePriceOrBudget(raw: string, category: VenueCategory): {
  priceLevel: number | null;
  budgetEur: number;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { priceLevel: null, budgetEur: DEFAULT_BUDGET_BY_CATEGORY[category] };
  }
  const numeric = Number(trimmed.replace(/[€$,\s]/g, ''));
  if (Number.isFinite(numeric) && numeric >= 5 && numeric <= 300) {
    const level = numeric <= 16 ? 1 : numeric <= 30 ? 2 : numeric <= 50 ? 3 : 4;
    return { priceLevel: level, budgetEur: Math.round(numeric) };
  }
  const symbolCount = (trimmed.match(/[€$]/g) || []).length;
  if (symbolCount > 0) {
    const level = Math.min(4, Math.max(1, symbolCount));
    const map: Record<number, number> = { 1: 14, 2: 26, 3: 42, 4: 68 };
    return { priceLevel: level, budgetEur: map[level] };
  }
  return { priceLevel: null, budgetEur: DEFAULT_BUDGET_BY_CATEGORY[category] };
}

function safeHttpUrl(raw: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export interface CsvParseResult {
  venues: Venue[];
  skippedRows: number;
}

/**
 * Parses a TripAdvisor / Kaggle / custom venue reviews CSV file into PlanSync Venue objects.
 * Supports flexible column names:
 * - name / title / venue / restaurant_name
 * - category / cuisine / type / amenity
 * - lat / latitude, lng / lon / longitude (falls back to city center jitter if omitted)
 * - rating / stars / score
 * - review_count / reviews_count / num_reviews / reviews
 * - price / price_level / budget / estimated_budget_eur
 * - address / location
 * - review_summary / review / opinion / comment
 * - url / web_url / link
 */
export function parseVenuesCsv(
  rawText: string,
  fallbackCity: SupportedCity,
  fileName: string
): CsvParseResult {
  if (rawText.length > MAX_CSV_BYTES) {
    throw new Error('CSV file exceeds the 2 MB limit.');
  }

  const rows = parseCsvLines(rawText);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one venue row.');
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findCol = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headers.indexOf(alias);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const nameIdx = findCol(['name', 'venuename', 'restaurantname', 'title', 'place']);
  if (nameIdx < 0) {
    throw new Error(
      'Could not find a "name" column in the CSV header. Download the template to see expected columns.'
    );
  }

  const catIdx = findCol(['category', 'amenity', 'type', 'cuisine', 'subcategory']);
  const latIdx = findCol(['lat', 'latitude']);
  const lngIdx = findCol(['lng', 'lon', 'long', 'longitude']);
  const ratingIdx = findCol(['rating', 'stars', 'score', 'tripadvisorrating']);
  const countIdx = findCol(['reviewcount', 'numreviews', 'numberofreviews', 'reviewscount', 'count']);
  const priceIdx = findCol(['budget', 'estimatedbudgeteur', 'price', 'pricelevel', 'pricerange']);
  const addrIdx = findCol(['address', 'formattedaddress', 'street', 'location']);
  const summaryIdx = findCol(['reviewsummary', 'review', 'opinion', 'summary', 'reviews', 'comment']);
  const urlIdx = findCol(['url', 'weburl', 'link', 'tripadvisorurl']);

  const center = CITY_CENTERS[fallbackCity];
  const venues: Venue[] = [];
  let skippedRows = 0;

  for (let i = 1; i < Math.min(rows.length, 251); i++) {
    const r = rows[i];
    const name = (r[nameIdx] || '').trim();
    if (!name) {
      skippedRows += 1;
      continue;
    }

    const rawLat = latIdx >= 0 ? Number(r[latIdx]) : NaN;
    const rawLng = lngIdx >= 0 ? Number(r[lngIdx]) : NaN;
    const hasCoords =
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      rawLat >= -90 &&
      rawLat <= 90 &&
      rawLng >= -180 &&
      rawLng <= 180;

    // Deterministic gentle offset around city center only when CSV omits coordinates
    const angle = (i * 137.5 * Math.PI) / 180;
    const distDeg = 0.004 + (i % 6) * 0.0022;
    const lat = hasCoords ? rawLat : Number((center.lat + Math.sin(angle) * distDeg).toFixed(5));
    const lng = hasCoords ? rawLng : Number((center.lng + Math.cos(angle) * distDeg * 1.4).toFixed(5));

    const category = normalizeCategory(catIdx >= 0 ? r[catIdx] || '' : '', name);

    const parsedRating = ratingIdx >= 0 ? Number(r[ratingIdx]) : NaN;
    const rating =
      Number.isFinite(parsedRating) && parsedRating > 0 && parsedRating <= 5
        ? Number(parsedRating.toFixed(1))
        : null;

    const parsedCount =
      countIdx >= 0
        ? Number((r[countIdx] || '').replace(/[^\d]/g, ''))
        : NaN;
    const reviewCount =
      Number.isFinite(parsedCount) && parsedCount >= 0
        ? Math.round(parsedCount)
        : rating !== null
        ? 10
        : null;

    const rawPop =
      rating !== null && reviewCount !== null
        ? Number((rating * Math.log(1 + reviewCount)).toFixed(2))
        : 0;
    const popularityScore = Math.min(100, Math.round((rawPop / 42.6) * 100));

    const { priceLevel, budgetEur } = parsePriceOrBudget(
      priceIdx >= 0 ? r[priceIdx] || '' : '',
      category
    );

    const reviewText = summaryIdx >= 0 ? (r[summaryIdx] || '').trim() : '';
    const externalUrl = urlIdx >= 0 ? safeHttpUrl(r[urlIdx] || '') : undefined;

    venues.push({
      id: `csv-${i}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
      name,
      category,
      source: 'openreviews',
      city: fallbackCity,
      lat,
      lng,
      address:
        (addrIdx >= 0 ? r[addrIdx] : '') ||
        `${fallbackCity} (imported from ${fileName})`,
      rating,
      reviewCount,
      priceLevel,
      estimatedBudgetEur: budgetEur,
      popularityScore,
      rawPopularityScore: rawPop,
      popularityNote:
        rating !== null && reviewCount !== null
          ? `CSV dataset popularity (${fileName}): ${rating.toFixed(1)} × ln(1 + ${reviewCount}) = ${rawPop.toFixed(2)}`
          : `Imported from ${fileName}`,
      reviewSummary:
        reviewText ||
        `Imported from ${fileName}${rating !== null ? ` with ${rating.toFixed(1)}★ rating` : ''}.`,
      openReviews: {
        originLabel: `CSV Import (${fileName})`,
        webUrl: externalUrl,
        reviews: reviewText
          ? [
              {
                id: `csv-rev-${i}`,
                title: 'Imported review excerpt',
                text: reviewText,
                rating: rating ?? 0,
                author: fileName,
                url: externalUrl,
              },
            ]
          : [],
      },
      reviewsUri: externalUrl,
    });
  }

  if (venues.length === 0) {
    throw new Error('No valid venue rows were found in the uploaded CSV.');
  }

  return { venues, skippedRows };
}

interface SyntheticCsvRow {
  name: string;
  category: VenueCategory;
  dLat: number;
  dLng: number;
  rating: number;
  reviewCount: number;
  budget: number;
  street: string;
  reviewSummary: string;
  url: string;
}

const SYNTHETIC_ROWS_BY_CITY: Record<SupportedCity, SyntheticCsvRow[]> = {
  Magdeburg: [
    // Restaurants (4) — wide rating & budget spread to test β slider and strict budget cap
    {
      name: 'Elbterrassen Kitchen',
      category: 'restaurant',
      dLat: 0.0042,
      dLng: 0.0061,
      rating: 4.8,
      reviewCount: 640,
      budget: 24,
      street: 'Schleinufer 14, 39104 Magdeburg',
      reviewSummary: 'Highly rated seasonal German-Mediterranean kitchen with river views, generous vegan options, and attentive group service.',
      url: 'https://example.org/reviews/elbterrassen-kitchen',
    },
    {
      name: 'Trattoria Domplatz',
      category: 'restaurant',
      dLat: -0.0055,
      dLng: 0.0038,
      rating: 4.4,
      reviewCount: 410,
      budget: 22,
      street: 'Domplatz 9, 39104 Magdeburg',
      reviewSummary: 'Wood-fired sourdough pizzas and fresh pasta near the cathedral; lively atmosphere and fair prices for student groups.',
      url: 'https://example.org/reviews/trattoria-domplatz',
    },
    {
      name: 'Saffron & Cedar Bistro',
      category: 'restaurant',
      dLat: 0.0085,
      dLng: -0.0072,
      rating: 4.9,
      reviewCount: 295,
      budget: 21,
      street: 'Breiter Weg 182, 39104 Magdeburg',
      reviewSummary: 'Standout Levantine mezze platters ideal for sharing; reviewers consistently highlight warm hospitality and balanced spice.',
      url: 'https://example.org/reviews/saffron-cedar',
    },
    {
      name: 'Atelier Goldener Hirsch',
      category: 'restaurant',
      dLat: 0.0155,
      dLng: 0.0145,
      rating: 3.8,
      reviewCount: 190,
      budget: 54,
      street: 'Fürstenwallstraße 20, 39104 Magdeburg',
      reviewSummary: 'Upscale tasting menu with polished presentation, though multiple reviews note small portions and high prices.',
      url: 'https://example.org/reviews/atelier-goldener-hirsch',
    },

    // Cafés (4) — high consensus category with contrasting ratings (3.7 to 4.9)
    {
      name: 'Kaffeehaus Hasselbach',
      category: 'cafe',
      dLat: -0.0088,
      dLng: -0.0024,
      rating: 4.9,
      reviewCount: 520,
      budget: 13,
      street: 'Otto-von-Guericke-Str. 45, 39104 Magdeburg',
      reviewSummary: 'Single-origin pour-overs, homemade cardamom buns, and spacious wooden tables where mixed groups easily find common ground.',
      url: 'https://example.org/reviews/kaffeehaus-hasselbach',
    },
    {
      name: 'Rösterei Stadtfeld',
      category: 'cafe',
      dLat: 0.0068,
      dLng: -0.0165,
      rating: 4.6,
      reviewCount: 340,
      budget: 12,
      street: 'Olvenstedter Str. 28, 39108 Magdeburg',
      reviewSummary: 'Neighborhood micro-roastery with sunny sidewalk seating, oat flat whites, and relaxed weekend brunch crowd.',
      url: 'https://example.org/reviews/roesterei-stadtfeld',
    },
    {
      name: 'Café Elbblick Pavillon',
      category: 'cafe',
      dLat: 0.0025,
      dLng: 0.0112,
      rating: 4.2,
      reviewCount: 230,
      budget: 15,
      street: 'Petriförder 3, 39104 Magdeburg',
      reviewSummary: 'Pleasant riverside cakes and iced lattes; seating fills quickly on sunny afternoons.',
      url: 'https://example.org/reviews/cafe-elbblick',
    },
    {
      name: 'Campus Express Espresso',
      category: 'cafe',
      dLat: 0.0172,
      dLng: 0.0084,
      rating: 3.7,
      reviewCount: 95,
      budget: 10,
      street: 'Universitätsplatz 6, 39106 Magdeburg',
      reviewSummary: 'Quick affordable coffee near OVGU lectures, but cramped interior and lukewarm pastries draw mixed feedback.',
      url: 'https://example.org/reviews/campus-express',
    },

    // Pubs (4) — balanced mid-budget category
    {
      name: 'Alte Hopfenhalle Brauhaus',
      category: 'pub',
      dLat: -0.0042,
      dLng: -0.0055,
      rating: 4.7,
      reviewCount: 780,
      budget: 19,
      street: 'Sternstraße 18, 39104 Magdeburg',
      reviewSummary: 'Unfiltered house-brewed pilsner, pretzels, and hearty pub plates; praised for friendly staff and comfortable noise levels.',
      url: 'https://example.org/reviews/alte-hopfenhalle',
    },
    {
      name: 'The Copper Kettle Pub',
      category: 'pub',
      dLat: -0.0096,
      dLng: -0.0041,
      rating: 4.5,
      reviewCount: 465,
      budget: 18,
      street: 'Liebigstraße 7, 39104 Magdeburg',
      reviewSummary: 'Cozy pub quiz nights, wide stout and cider taps, and generous booths suited to 4–8 friends.',
      url: 'https://example.org/reviews/copper-kettle',
    },
    {
      name: 'Sudhaus Buckau',
      category: 'pub',
      dLat: -0.0245,
      dLng: 0.0062,
      rating: 4.3,
      reviewCount: 310,
      budget: 20,
      street: 'Schönebecker Str. 88, 39104 Magdeburg',
      reviewSummary: 'Industrial-chic craft beer hall in Buckau with rotating regional IPAs; slightly farther from city center.',
      url: 'https://example.org/reviews/sudhaus-buckau',
    },
    {
      name: 'Eckkneipe Nord',
      category: 'pub',
      dLat: 0.0285,
      dLng: -0.0095,
      rating: 3.6,
      reviewCount: 84,
      budget: 14,
      street: 'Lübecker Str. 52, 39124 Magdeburg',
      reviewSummary: 'No-frills local tavern with cheap draft beer, though dated decor and limited non-alcoholic options.',
      url: 'https://example.org/reviews/eckkneipe-nord',
    },

    // Bars (4)
    {
      name: 'Botanica Cocktail Salon',
      category: 'bar',
      dLat: -0.0064,
      dLng: -0.0031,
      rating: 4.8,
      reviewCount: 890,
      budget: 28,
      street: 'Hasselbachplatz 4, 39104 Magdeburg',
      reviewSummary: 'Signature botanical cocktails and zero-proof infusions in an acoustic-friendly room; booking advised on Fridays.',
      url: 'https://example.org/reviews/botanica-salon',
    },
    {
      name: 'Vino & Vinyl Lounge',
      category: 'bar',
      dLat: 0.0031,
      dLng: -0.0049,
      rating: 4.6,
      reviewCount: 510,
      budget: 25,
      street: 'Hegelstraße 15, 39104 Magdeburg',
      reviewSummary: 'Natural German wines, curated soul records at conversational volume, and artisanal cheese boards.',
      url: 'https://example.org/reviews/vino-vinyl',
    },
    {
      name: 'Skyline Rooftop Bar',
      category: 'bar',
      dLat: 0.0052,
      dLng: 0.0028,
      rating: 4.1,
      reviewCount: 1120,
      budget: 38,
      street: 'Ernst-Reuter-Allee 31, 39104 Magdeburg',
      reviewSummary: 'Popular sunset terrace overlooking the Elbe, though reviews criticize slow bar service and steep drink prices.',
      url: 'https://example.org/reviews/skyline-rooftop',
    },
    {
      name: 'Neon Shot Corner',
      category: 'bar',
      dLat: -0.0102,
      dLng: -0.0012,
      rating: 3.6,
      reviewCount: 245,
      budget: 18,
      street: 'Hallische Str. 11, 39104 Magdeburg',
      reviewSummary: 'Very loud party bar with cheap drink specials; fun for late-night crowds but difficult for conversation.',
      url: 'https://example.org/reviews/neon-shot-corner',
    },

    // Nightclubs (4) — super high review counts so Popularity-Based picks them first
    {
      name: 'Nachtwerk Megaclub',
      category: 'nightclub',
      dLat: 0.0092,
      dLng: 0.0118,
      rating: 4.7,
      reviewCount: 3420,
      budget: 36,
      street: 'Hafenstraße 22, 39106 Magdeburg',
      reviewSummary: 'Massive industrial techno warehouse with acclaimed sound system and international DJs; polarizing for guests seeking calm venues.',
      url: 'https://example.org/reviews/nachtwerk-megaclub',
    },
    {
      name: 'Klangfabrik Elbe',
      category: 'nightclub',
      dLat: -0.0115,
      dLng: 0.0086,
      rating: 4.6,
      reviewCount: 2150,
      budget: 32,
      street: 'Sandbreite 8, 39104 Magdeburg',
      reviewSummary: 'Two-floor house and indie-dance club with outdoor courtyard; long weekend queues and high door cover.',
      url: 'https://example.org/reviews/klangfabrik-elbe',
    },
    {
      name: 'Pulse Underground Club',
      category: 'nightclub',
      dLat: -0.0079,
      dLng: -0.0068,
      rating: 4.1,
      reviewCount: 1280,
      budget: 26,
      street: 'Julius-Bremer-Str. 10, 39104 Magdeburg',
      reviewSummary: 'Energetic student club nights until 5 AM; affordable entry but cramped dancefloor after midnight.',
      url: 'https://example.org/reviews/pulse-underground',
    },
    {
      name: 'Far Horizon Warehouse',
      category: 'nightclub',
      dLat: 0.0445,
      dLng: 0.0295,
      rating: 4.8,
      reviewCount: 1890,
      budget: 45,
      street: 'Industriehafen Nord 99, 39126 Magdeburg',
      reviewSummary: 'Cult open-air rave venue outside the center (~5.4 km away) — tests distance constraint filtering.',
      url: 'https://example.org/reviews/far-horizon-warehouse',
    },
  ],

  Berlin: [
    // Restaurants (4)
    {
      name: 'Spreebogen Kitchen',
      category: 'restaurant',
      dLat: 0.0052,
      dLng: -0.0091,
      rating: 4.8,
      reviewCount: 1180,
      budget: 25,
      street: 'Linienstraße 118, 10115 Berlin',
      reviewSummary: 'Seasonal modern European plates with strong vegetarian choices, warm lighting, and easy table sharing for groups.',
      url: 'https://example.org/reviews/spreebogen-kitchen',
    },
    {
      name: 'Osteria Rosenthaler',
      category: 'restaurant',
      dLat: 0.0094,
      dLng: -0.0032,
      rating: 4.5,
      reviewCount: 860,
      budget: 23,
      street: 'Torstraße 94, 10119 Berlin',
      reviewSummary: 'Handmade tagliatelle and wood-oven pizzas; bustling Mitte vibe with reliable service.',
      url: 'https://example.org/reviews/osteria-rosenthaler',
    },
    {
      name: 'Zatar & Olive Kreuzberg',
      category: 'restaurant',
      dLat: -0.0172,
      dLng: 0.0124,
      rating: 4.9,
      reviewCount: 615,
      budget: 19,
      street: 'Oranienstraße 42, 10969 Berlin',
      reviewSummary: 'Beloved Levantine dining room with generous mezze feasts and top marks for value and dietary inclusivity.',
      url: 'https://example.org/reviews/zatar-olive',
    },
    {
      name: 'Maison Verre Fine Dining',
      category: 'restaurant',
      dLat: -0.0041,
      dLng: -0.0155,
      rating: 3.9,
      reviewCount: 340,
      budget: 58,
      street: 'Friedrichstraße 176, 10117 Berlin',
      reviewSummary: 'Formal French tasting room; refined plating but pricey wine pairings and stiff atmosphere.',
      url: 'https://example.org/reviews/maison-verre',
    },

    // Cafés (4)
    {
      name: 'Kaffeewerk Mitte',
      category: 'cafe',
      dLat: 0.0065,
      dLng: 0.0042,
      rating: 4.9,
      reviewCount: 940,
      budget: 14,
      street: 'Alte Schönhauser Str. 29, 10119 Berlin',
      reviewSummary: 'Award-winning specialty espresso, pistachio croissants, and calm courtyard seating loved across all age groups.',
      url: 'https://example.org/reviews/kaffeewerk-mitte',
    },
    {
      name: 'Bohnengold Prenzlauer Berg',
      category: 'cafe',
      dLat: 0.0185,
      dLng: 0.0078,
      rating: 4.6,
      reviewCount: 620,
      budget: 13,
      street: 'Kastanienallee 64, 10119 Berlin',
      reviewSummary: 'Bright neighborhood café with house-roasted filter brews and big weekend brunch tables.',
      url: 'https://example.org/reviews/bohnengold-pberg',
    },
    {
      name: 'Spreeufer Konditorei',
      category: 'cafe',
      dLat: -0.0028,
      dLng: -0.0064,
      rating: 4.2,
      reviewCount: 410,
      budget: 15,
      street: 'Monbijouplatz 5, 10178 Berlin',
      reviewSummary: 'Classic Berlin cakes and cappuccino right by the water; busy with tourists at midday.',
      url: 'https://example.org/reviews/spreeufer-konditorei',
    },
    {
      name: 'Alexanderplatz Quick Brew',
      category: 'cafe',
      dLat: 0.0018,
      dLng: 0.0085,
      rating: 3.6,
      reviewCount: 275,
      budget: 11,
      street: 'Karl-Liebknecht-Str. 13, 10178 Berlin',
      reviewSummary: 'Convenient transit-hub coffee stand, though noisy surroundings and inconsistent espresso shots.',
      url: 'https://example.org/reviews/alex-quick-brew',
    },

    // Pubs (4)
    {
      name: 'Brauhaus Hackescher Hof',
      category: 'pub',
      dLat: 0.0034,
      dLng: -0.0029,
      rating: 4.7,
      reviewCount: 1340,
      budget: 21,
      street: 'Rosenthaler Str. 40, 10178 Berlin',
      reviewSummary: 'Craft lagers brewed on-site with Bavarian snacks and cozy vaulted brick rooms ideal for mixed groups.',
      url: 'https://example.org/reviews/brauhaus-hackescher',
    },
    {
      name: 'The Thirsty Fox Pub',
      category: 'pub',
      dLat: -0.0095,
      dLng: 0.0055,
      rating: 4.5,
      reviewCount: 790,
      budget: 19,
      street: 'Köpenicker Str. 76, 10179 Berlin',
      reviewSummary: 'Friendly English-German pub with trivia nights, local pale ales, and non-alcoholic craft taps.',
      url: 'https://example.org/reviews/thirsty-fox',
    },
    {
      name: 'Kreuzberg Hopfenstube',
      category: 'pub',
      dLat: -0.0215,
      dLng: 0.0092,
      rating: 4.3,
      reviewCount: 510,
      budget: 18,
      street: 'Bergmannstraße 31, 10961 Berlin',
      reviewSummary: 'Relaxed corner pub with rotating Berlin microbrews and heated outdoor benches.',
      url: 'https://example.org/reviews/kreuzberg-hopfenstube',
    },
    {
      name: 'Spätkneipe Wedding',
      category: 'pub',
      dLat: 0.0325,
      dLng: -0.0215,
      rating: 3.7,
      reviewCount: 130,
      budget: 13,
      street: 'Müllerstraße 48, 13353 Berlin',
      reviewSummary: 'Old-school neighborhood pub with cheap pints, smoky corners, and minimal food options.',
      url: 'https://example.org/reviews/spaetkneipe-wedding',
    },

    // Bars (4)
    {
      name: 'Velvet Juniper Bar',
      category: 'bar',
      dLat: 0.0071,
      dLng: -0.0074,
      rating: 4.8,
      reviewCount: 1480,
      budget: 29,
      street: 'Auguststraße 58, 10119 Berlin',
      reviewSummary: 'Inventive seasonal cocktails and zero-proof botanicals in a dimly lit townhouse with comfortable seating.',
      url: 'https://example.org/reviews/velvet-juniper',
    },
    {
      name: 'Canal Wine & Aperitivo',
      category: 'bar',
      dLat: -0.0155,
      dLng: 0.0185,
      rating: 4.6,
      reviewCount: 830,
      budget: 24,
      street: 'Paul-Lincke-Ufer 19, 10999 Berlin',
      reviewSummary: 'Relaxed Landwehr Canal aperitivo bar with natural wines, olives, and golden-hour ambiance.',
      url: 'https://example.org/reviews/canal-aperitivo',
    },
    {
      name: 'Panorama 360 Skybar',
      category: 'bar',
      dLat: 0.0012,
      dLng: 0.0062,
      rating: 4.0,
      reviewCount: 1920,
      budget: 42,
      street: 'Panoramastraße 1A, 10178 Berlin',
      reviewSummary: 'Famous skyline views draw huge crowds, but reviewers note high drink prices and strict table minimums.',
      url: 'https://example.org/reviews/panorama-skybar',
    },
    {
      name: 'Electric Lime Shots',
      category: 'bar',
      dLat: -0.0062,
      dLng: 0.0225,
      rating: 3.6,
      reviewCount: 410,
      budget: 18,
      street: 'Simon-Dach-Str. 14, 10245 Berlin',
      reviewSummary: 'Loud party bar popular with pub crawls; crowded floor and little space for quiet conversation.',
      url: 'https://example.org/reviews/electric-lime',
    },

    // Nightclubs (4)
    {
      name: 'Kraftwerk Bass Hall',
      category: 'nightclub',
      dLat: -0.0084,
      dLng: 0.0148,
      rating: 4.8,
      reviewCount: 3850,
      budget: 38,
      street: 'Köpenicker Str. 70, 10179 Berlin',
      reviewSummary: 'World-famous concrete techno cathedral with unmatched acoustics and strict door; polarizing for non-clubbers.',
      url: 'https://example.org/reviews/kraftwerk-bass-hall',
    },
    {
      name: 'Spreewerk Club & Garden',
      category: 'nightclub',
      dLat: -0.0108,
      dLng: 0.0295,
      rating: 4.6,
      reviewCount: 2740,
      budget: 34,
      street: 'Holzmarktstraße 25, 10243 Berlin',
      reviewSummary: 'Riverside house and electronic club open through Sunday afternoon; high popularity score across review sites.',
      url: 'https://example.org/reviews/spreewerk-club',
    },
    {
      name: 'Subbass Vault Mitte',
      category: 'nightclub',
      dLat: 0.0046,
      dLng: 0.0019,
      rating: 4.1,
      reviewCount: 1520,
      budget: 27,
      street: 'Dircksenstraße 47, 10178 Berlin',
      reviewSummary: 'Dark basement electro club right under the S-Bahn arches; affordable entry but intense strobe lights.',
      url: 'https://example.org/reviews/subbass-vault',
    },
    {
      name: 'Rummelsburg Bay Rave',
      category: 'nightclub',
      dLat: -0.0265,
      dLng: 0.0725,
      rating: 4.7,
      reviewCount: 2210,
      budget: 44,
      street: 'Köpenicker Chaussee 35, 10317 Berlin',
      reviewSummary: 'Iconic lakeside warehouse club (~5.8 km from Mitte) — ideal for testing Haversine distance filtering.',
      url: 'https://example.org/reviews/rummelsburg-bay',
    },
  ],
};

function escapeCsvField(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function getSyntheticCsvFileName(city: SupportedCity): string {
  return `plansync-synthetic-reviews-${city.toLowerCase()}.csv`;
}

export function buildSyntheticReviewsCsv(city: SupportedCity): string {
  const center = CITY_CENTERS[city];
  const rows = SYNTHETIC_ROWS_BY_CITY[city];
  const header =
    'name,category,lat,lng,rating,review_count,budget,address,review_summary,url';
  const body = rows.map((r) =>
    [
      escapeCsvField(r.name),
      r.category,
      (center.lat + r.dLat).toFixed(5),
      (center.lng + r.dLng).toFixed(5),
      r.rating.toFixed(1),
      r.reviewCount,
      r.budget,
      escapeCsvField(r.street),
      escapeCsvField(r.reviewSummary),
      escapeCsvField(r.url),
    ].join(',')
  );
  return [header, ...body].join('\n');
}

export function downloadTripAdvisorCsvTemplate(city: SupportedCity): void {
  const csv = buildSyntheticReviewsCsv(city);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = getSyntheticCsvFileName(city);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
