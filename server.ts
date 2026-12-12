import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import type { Request, Response } from 'express';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '1mb' }));

// ---------- Types (Node native type-stripping compatible) ----------

type VenueCategory = 'restaurant' | 'cafe' | 'nightclub' | 'bar' | 'pub';
type SupportedCity = 'Magdeburg' | 'Berlin';

interface MemberPreference {
  id: string;
  nickname: string;
  ratings: Record<VenueCategory, number>;
  maxBudgetEur: number;
  maxDistanceKm: number;
  availableFrom: string;
  availableTo: string;
  consentGiven: boolean;
  submittedAt: string;
}

interface Group {
  inviteCode: string;
  name: string;
  city: SupportedCity;
  createdAt: string;
  members: MemberPreference[];
}

interface CommunityReviewPayload {
  id: string;
  title: string;
  text: string;
  rating: number;
  publishedDate?: string;
  tripType?: string;
  author?: string;
  url?: string;
}

interface VenuePayload {
  id: string;
  name: string;
  category: VenueCategory;
  source: 'osm' | 'google' | 'openreviews';
  city?: SupportedCity;
  lat: number;
  lng: number;
  address: string;
  rating: number | null;
  reviewCount: number | null;
  priceLevel: number | null;
  estimatedBudgetEur: number;
  popularityScore: number;
  rawPopularityScore: number;
  popularityNote: string;
  reviewSummary: string;
  googleReviewSummary?: {
    text: string;
    disclosureText?: string;
    reviewsUri?: string;
    flagContentUri?: string;
  };
  openReviews?: {
    originLabel: string;
    webUrl?: string;
    osmId?: string;
    reviews: CommunityReviewPayload[];
  };
  googleMapsUri?: string;
  reviewsUri?: string;
  website?: string;
  openingHours?: string;
  osmRichnessFields?: string[];
}

function sanitizeExternalUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

// ---------- File-backed Group Persistence ----------

const DATA_DIR = path.resolve(process.cwd(), '.data');
const GROUPS_FILE = path.join(DATA_DIR, 'groups.json');

function loadGroupsFromDisk(): Record<string, Group> {
  try {
    if (!fs.existsSync(GROUPS_FILE)) return {};
    const raw = fs.readFileSync(GROUPS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveGroupsToDisk(store: Record<string, Group>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(GROUPS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist groups file:', err);
  }
}

const groupsStore: Record<string, Group> = loadGroupsFromDisk();

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateInviteCode(): string {
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(8);
    code = Array.from(bytes)
      .map((b) => INVITE_ALPHABET[b % INVITE_ALPHABET.length])
      .join('');
    if (!groupsStore[code]) return code;
  }
  return code;
}

const VALID_CATEGORIES: VenueCategory[] = [
  'restaurant',
  'cafe',
  'nightclub',
  'bar',
  'pub',
];

const DEFAULT_BUDGET_BY_CATEGORY: Record<VenueCategory, number> = {
  cafe: 14,
  pub: 20,
  restaurant: 26,
  bar: 28,
  nightclub: 34,
};

// ---------- Group API Routes ----------

app.post('/api/groups', (req: Request, res: Response) => {
  const { name, city } = req.body as { name?: string; city?: string };
  const trimmedName = typeof name === 'string' ? name.trim() : '';

  if (trimmedName.length < 2 || trimmedName.length > 60) {
    res.status(400).json({ error: 'Group name must be between 2 and 60 characters.' });
    return;
  }
  if (city !== 'Magdeburg' && city !== 'Berlin') {
    res.status(400).json({ error: 'City must be either Magdeburg or Berlin.' });
    return;
  }

  const inviteCode = generateInviteCode();
  const group: Group = {
    inviteCode,
    name: trimmedName,
    city,
    createdAt: new Date().toISOString(),
    members: [],
  };

  groupsStore[inviteCode] = group;
  saveGroupsToDisk(groupsStore);
  res.status(201).json(group);
});

app.get('/api/groups/:code', (req: Request, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const group = groupsStore[code];
  if (!group) {
    res.status(404).json({ error: `No group found for invite code "${code}".` });
    return;
  }
  res.json(group);
});

app.post('/api/groups/:code/members', (req: Request, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const group = groupsStore[code];
  if (!group) {
    res.status(404).json({ error: `Group "${code}" not found.` });
    return;
  }

  const body = req.body as Partial<MemberPreference>;
  const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
  if (nickname.length < 1 || nickname.length > 40) {
    res.status(400).json({ error: 'Nickname must be between 1 and 40 characters.' });
    return;
  }
  if (!body.consentGiven) {
    res.status(400).json({ error: 'Anonymous data consent is required to submit preferences.' });
    return;
  }

  const ratings = {} as Record<VenueCategory, number>;
  for (const cat of VALID_CATEGORIES) {
    const val = Number(body.ratings?.[cat]);
    if (!Number.isFinite(val) || val < 1 || val > 5) {
      res.status(400).json({ error: `Rating for ${cat} must be between 1 and 5.` });
      return;
    }
    ratings[cat] = Math.round(val);
  }

  const maxBudgetEur = Number(body.maxBudgetEur);
  const maxDistanceKm = Number(body.maxDistanceKm);
  if (!Number.isFinite(maxBudgetEur) || maxBudgetEur < 5 || maxBudgetEur > 250) {
    res.status(400).json({ error: 'Max budget must be between €5 and €250.' });
    return;
  }
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 0.5 || maxDistanceKm > 25) {
    res.status(400).json({ error: 'Max distance must be between 0.5 km and 25 km.' });
    return;
  }

  const availableFrom =
    typeof body.availableFrom === 'string' && /^\d{2}:\d{2}$/.test(body.availableFrom)
      ? body.availableFrom
      : '18:00';
  const availableTo =
    typeof body.availableTo === 'string' && /^\d{2}:\d{2}$/.test(body.availableTo)
      ? body.availableTo
      : '23:00';

  const existingIndex = group.members.findIndex(
    (m) => m.nickname.toLowerCase() === nickname.toLowerCase()
  );

  const member: MemberPreference = {
    id:
      existingIndex >= 0
        ? group.members[existingIndex].id
        : crypto.randomUUID(),
    nickname,
    ratings,
    maxBudgetEur: Math.round(maxBudgetEur),
    maxDistanceKm: Number(maxDistanceKm.toFixed(1)),
    availableFrom,
    availableTo,
    consentGiven: true,
    submittedAt: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    group.members[existingIndex] = member;
  } else {
    group.members.push(member);
  }

  saveGroupsToDisk(groupsStore);
  res.json(group);
});

app.delete('/api/groups/:code/members/:memberId', (req: Request, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const memberId = String(req.params.memberId || '');
  const group = groupsStore[code];
  if (!group) {
    res.status(404).json({ error: `Group "${code}" not found.` });
    return;
  }

  group.members = group.members.filter((m) => m.id !== memberId);
  saveGroupsToDisk(groupsStore);
  res.json(group);
});

// ---------- OpenStreetMap Overpass API Proxy ----------

const OSM_CITY_CONFIG: Record<
  SupportedCity,
  { lat: number; lng: number; radiusMeters: number }
> = {
  Magdeburg: { lat: 52.1205, lng: 11.6276, radiusMeters: 2800 },
  Berlin: { lat: 52.52, lng: 13.405, radiusMeters: 2400 },
};

interface OsmCacheEntry {
  venues: VenuePayload[];
  fetchedAt: string;
  expiresAt: number;
}

const osmCache: Record<string, OsmCacheEntry> = {};

function computeOsmRichness(tags: Record<string, string>): {
  score: number;
  fields: string[];
} {
  const checks: { label: string; points: number; present: boolean }[] = [
    {
      label: 'website',
      points: 20,
      present: Boolean(tags.website || tags['contact:website'] || tags.url),
    },
    {
      label: 'opening_hours',
      points: 20,
      present: Boolean(tags.opening_hours),
    },
    {
      label: 'cuisine',
      points: 15,
      present: Boolean(tags.cuisine),
    },
    {
      label: 'address',
      points: 20,
      present: Boolean(tags['addr:street'] || tags['addr:housenumber']),
    },
    {
      label: 'phone',
      points: 12,
      present: Boolean(tags.phone || tags['contact:phone']),
    },
    {
      label: 'brand / wikidata',
      points: 13,
      present: Boolean(tags.brand || tags.wikidata || tags.wikipedia),
    },
  ];

  let score = 0;
  const fields: string[] = [];
  for (const c of checks) {
    if (c.present) {
      score += c.points;
      fields.push(c.label);
    }
  }
  return { score: Math.min(100, score), fields };
}

function formatOsmAddress(tags: Record<string, string>, city: SupportedCity): string {
  const street = [tags['addr:street'], tags['addr:housenumber']]
    .filter(Boolean)
    .join(' ');
  const cityPart = [tags['addr:postcode'], tags['addr:city'] || city]
    .filter(Boolean)
    .join(' ');
  if (street && cityPart) return `${street}, ${cityPart}`;
  if (street) return `${street}, ${city}`;
  return `${city} (exact street not tagged in OSM)`;
}

app.get('/api/osm/venues', async (req: Request, res: Response) => {
  const cityParam = req.query.city === 'Berlin' ? 'Berlin' : 'Magdeburg';
  const cached = osmCache[cityParam];
  if (cached && cached.expiresAt > Date.now()) {
    res.json({
      venues: cached.venues,
      fetchedAt: cached.fetchedAt,
      cached: true,
    });
    return;
  }

  const cfg = OSM_CITY_CONFIG[cityParam];
  const overpassQuery = `
    [out:json][timeout:20];
    (
      node["amenity"~"^(restaurant|cafe|nightclub|bar|pub)$"]["name"](around:${cfg.radiusMeters},${cfg.lat},${cfg.lng});
      way["amenity"~"^(restaurant|cafe|nightclub|bar|pub)$"]["name"](around:${cfg.radiusMeters},${cfg.lat},${cfg.lng});
    );
    out center 80;
  `;

  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  type OverpassPayload = {
    elements?: Array<{
      id: number;
      type: string;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  };

  let rawData: OverpassPayload | null = null;
  let lastError = 'Unable to reach Overpass API';

  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 16000);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'PlanSync-University-Prototype/1.0 (Data Science WS 2026/27)',
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) {
        lastError = `Overpass responded with HTTP ${response.status}`;
        continue;
      }
      rawData = (await response.json()) as OverpassPayload;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Overpass network timeout';
    }
  }

  if (!rawData || !Array.isArray(rawData.elements)) {
    res.status(502).json({
      error: `OpenStreetMap Overpass API is temporarily unavailable (${lastError}). Try again shortly or switch to Offline Demo.`,
    });
    return;
  }

  const seenNames = new Set<string>();
  const venues: VenuePayload[] = [];

  for (const el of rawData.elements) {
    const tags = el.tags || {};
    const name = tags.name?.trim();
    const amenity = tags.amenity as VenueCategory;
    if (!name || !VALID_CATEGORIES.includes(amenity)) continue;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;

    const dedupeKey = `${name.toLowerCase()}-${amenity}`;
    if (seenNames.has(dedupeKey)) continue;
    seenNames.add(dedupeKey);

    const { score, fields } = computeOsmRichness(tags);
    const cuisineText = tags.cuisine
      ? `Cuisine: ${tags.cuisine.replace(/;/g, ', ')}. `
      : '';
    const hoursText = tags.opening_hours
      ? `Opening hours: ${tags.opening_hours}. `
      : '';
    const richnessText =
      fields.length > 0
        ? `OSM metadata tags present: ${fields.join(', ')}.`
        : 'Minimal OSM metadata tagged (name and coordinates only).';

    venues.push({
      id: `osm-${el.type}-${el.id}`,
      name,
      category: amenity,
      source: 'osm',
      city: cityParam,
      lat,
      lng,
      address: formatOsmAddress(tags, cityParam),
      rating: null,
      reviewCount: null,
      priceLevel: null,
      estimatedBudgetEur: DEFAULT_BUDGET_BY_CATEGORY[amenity],
      popularityScore: score,
      rawPopularityScore: score,
      popularityNote: `OSM metadata richness proxy (${score}/100): ${fields.length > 0 ? fields.join(', ') : 'none'}`,
      reviewSummary: `${cuisineText}${hoursText}OpenStreetMap does not host star reviews. ${richnessText}`,
      website: tags.website || tags['contact:website'] || tags.url,
      openingHours: tags.opening_hours,
      osmRichnessFields: fields,
    });
  }

  // Sort by metadata richness descending and cap to 60 for clean UI & balanced category representation
  venues.sort((a, b) => b.popularityScore - a.popularityScore);
  const capped = venues.slice(0, 60);

  const fetchedAt = new Date().toISOString();
  osmCache[cityParam] = {
    venues: capped,
    fetchedAt,
    expiresAt: Date.now() + 10 * 60 * 1000,
  };

  res.json({ venues: capped, fetchedAt, cached: false });
});

// ---------- Google Places API (New) Nearby Search Proxy ----------

const GOOGLE_PRICE_TO_NUM: Record<string, number> = {
  PRICE_LEVEL_FREE: 1,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

const PRICE_NUM_TO_EUR: Record<number, number> = {
  1: 14,
  2: 26,
  3: 45,
  4: 75,
};

function mapGoogleTypesToCategory(
  primaryType?: string,
  types?: string[]
): VenueCategory {
  const all = [primaryType, ...(types || [])].filter(Boolean) as string[];
  for (const t of all) {
    if (t === 'night_club') return 'nightclub';
    if (t === 'pub') return 'pub';
    if (t === 'bar' || t.endsWith('_bar') || t === 'cocktail_bar' || t === 'wine_bar') {
      return 'bar';
    }
    if (t === 'cafe' || t === 'coffee_shop' || t.includes('cafe')) return 'cafe';
    if (t === 'restaurant' || t.endsWith('_restaurant')) return 'restaurant';
  }
  return 'restaurant';
}

interface GooglePlaceResult {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  primaryType?: string;
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  googleMapsUri?: string;
  googleMapsLinks?: { reviewsUri?: string; placeUri?: string };
  editorialSummary?: { text?: string };
  reviewSummary?: {
    text?: { text?: string };
    disclosureText?: { text?: string };
    reviewsUri?: string;
    flagContentUri?: string;
  };
  websiteUri?: string;
}

app.post('/api/google/nearby', async (req: Request, res: Response) => {
  const apiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'Google Maps API key is not configured on the server. Enable Google Maps or use Offline Demo / OpenStreetMap.',
    });
    return;
  }

  const { lat, lng, radiusMeters } = req.body as {
    lat?: number;
    lng?: number;
    radiusMeters?: number;
  };

  const latitude = Number(lat);
  const longitude = Number(lng);
  const radius = Math.max(250, Math.min(10000, Number(radiusMeters) || 2000));

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    return;
  }

  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.primaryType',
    'places.types',
    'places.rating',
    'places.userRatingCount',
    'places.priceLevel',
    'places.googleMapsUri',
    'places.googleMapsLinks',
    'places.editorialSummary',
    'places.reviewSummary',
    'places.websiteUri',
  ].join(',');

  try {
    const response = await fetch(
      'https://places.googleapis.com/v1/places:searchNearby',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          includedTypes: ['restaurant', 'cafe', 'night_club', 'bar', 'pub'],
          maxResultCount: 20,
          rankPreference: 'POPULARITY',
          languageCode: 'en',
          locationRestriction: {
            circle: {
              center: { latitude, longitude },
              radius,
            },
          },
        }),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      places?: GooglePlaceResult[];
      error?: { message?: string; status?: string; code?: number };
    };

    if (!response.ok) {
      const status = response.status;
      const errStatus = payload.error?.status;
      const errMessage =
        payload.error?.message || `Google Places API error (HTTP ${status})`;
      res.status(status).json({
        error: errMessage,
        code: errStatus,
      });
      return;
    }

    const places = Array.isArray(payload.places) ? payload.places : [];
    const venues: VenuePayload[] = [];

    for (const p of places) {
      const pLat = p.location?.latitude;
      const pLng = p.location?.longitude;
      if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;

      const category = mapGoogleTypesToCategory(p.primaryType, p.types);
      const rating = typeof p.rating === 'number' ? p.rating : null;
      const reviewCount =
        typeof p.userRatingCount === 'number' ? p.userRatingCount : null;

      const rawPop =
        rating !== null && reviewCount !== null
          ? Number((rating * Math.log(1 + reviewCount)).toFixed(2))
          : 0;
      const normalizedPop = Math.min(100, Math.round((rawPop / 42.6) * 100));

      const priceNum = p.priceLevel
        ? GOOGLE_PRICE_TO_NUM[p.priceLevel] ?? null
        : null;
      const estimatedBudgetEur = priceNum
        ? PRICE_NUM_TO_EUR[priceNum]
        : DEFAULT_BUDGET_BY_CATEGORY[category];

      const aiSummaryText = p.reviewSummary?.text?.text;
      const editorialText = p.editorialSummary?.text;
      const reviewsUri =
        p.reviewSummary?.reviewsUri ||
        p.googleMapsLinks?.reviewsUri ||
        p.googleMapsUri;

      venues.push({
        id: `gmp-${p.id || crypto.randomUUID()}`,
        name: p.displayName?.text || 'Unnamed Venue',
        category,
        source: 'google',
        lat: pLat,
        lng: pLng,
        address: p.formattedAddress || 'Address unavailable',
        rating,
        reviewCount,
        priceLevel: priceNum,
        estimatedBudgetEur,
        popularityScore: normalizedPop,
        rawPopularityScore: rawPop,
        popularityNote:
          rating !== null && reviewCount !== null
            ? `Google Maps popularity: ${rating.toFixed(1)} × ln(1 + ${reviewCount}) = ${rawPop.toFixed(2)}`
            : 'No rating data available',
        reviewSummary:
          aiSummaryText ||
          editorialText ||
          'No AI review summary is available for this venue in the current region. Open Google Maps to browse visitor reviews.',
        googleReviewSummary: aiSummaryText
          ? {
              text: aiSummaryText,
              disclosureText: p.reviewSummary?.disclosureText?.text,
              reviewsUri: p.reviewSummary?.reviewsUri || reviewsUri,
              flagContentUri: p.reviewSummary?.flagContentUri,
            }
          : undefined,
        googleMapsUri: p.googleMapsUri || p.googleMapsLinks?.placeUri,
        reviewsUri,
        website: p.websiteUri,
      });
    }

    res.json({
      venues,
      fetchedAt: new Date().toISOString(),
      origin: { lat: latitude, lng: longitude },
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? `Failed to contact Google Places API: ${err.message}`
          : 'Failed to contact Google Places API.',
    });
  }
});

// ---------- Mangrove Open Reviews API Proxy (100% Free, CC BY 4.0, No API Key) ----------

const MANGROVE_CITY_CONFIG: Record<
  SupportedCity,
  { lat: number; lng: number; radiusMeters: number }
> = {
  Magdeburg: { lat: 52.1205, lng: 11.6276, radiusMeters: 15000 },
  Berlin: { lat: 52.52, lng: 13.405, radiusMeters: 6000 },
};

interface OpenReviewsCacheEntry {
  venues: VenuePayload[];
  fetchedAt: string;
  totalReviewsScanned: number;
  expiresAt: number;
}

const openReviewsCache: Record<string, OpenReviewsCacheEntry> = {};

const NON_HOSPITALITY_TOKENS = [
  'rewe',
  'edeka',
  'lidl',
  'aldi',
  'penny',
  'netto',
  'kaufland',
  'rossmann',
  'dm-drogerie',
  'apotheke',
  'bibliothek',
  'library',
  'museum',
  'bundestag',
  'sparkasse',
  'postbank',
  'bahnhof',
  'krankenhaus',
  'schule',
  'universität',
  'spielplatz',
  'kindergarten',
  'tankstelle',
  'friedhof',
  'grocery',
  'supermarket',
  'lebensmittel',
  'drogerie',
  'buchhandlung',
  'fahrrad',
  'bike',
];

const EXCLUDED_MAPCOMPLETE_THEMES = [
  'museums.html',
  'libraries.html',
  'shops.html',
  'toilets.html',
  'charging_stations',
  'bicycle',
  'recycling',
  'benches',
  'playgrounds',
  'drinking_water',
  'nature',
];

function classifyMangroveVenue(
  name: string,
  opinion: string,
  clientId: string
): VenueCategory | null {
  const lowerClient = clientId.toLowerCase();
  const lowerName = name.toLowerCase();
  const combined = `${lowerName} ${opinion.toLowerCase()}`;

  if (EXCLUDED_MAPCOMPLETE_THEMES.some((t) => lowerClient.includes(t))) {
    // Allow explicit cafés even if tagged under shops.html
    if (!lowerName.includes('café') && !lowerName.includes('cafe') && !lowerName.includes('coffee') && !lowerName.includes('roast')) {
      return null;
    }
  }

  if (NON_HOSPITALITY_TOKENS.some((tok) => lowerName.includes(tok))) {
    return null;
  }

  if (
    combined.includes('nightclub') ||
    combined.includes('night club') ||
    combined.includes('techno') ||
    combined.includes('disco') ||
    lowerName.includes('club')
  ) {
    return 'nightclub';
  }
  if (
    lowerName.includes('pub') ||
    lowerName.includes('brauhaus') ||
    lowerName.includes('kneipe') ||
    lowerName.includes('taproom') ||
    lowerName.includes('tavern') ||
    combined.includes('craft beer')
  ) {
    return 'pub';
  }
  if (
    lowerName.includes('café') ||
    lowerName.includes('cafe') ||
    lowerName.includes('coffee') ||
    lowerName.includes('kaffee') ||
    lowerName.includes('roast') ||
    lowerName.includes('espresso') ||
    lowerName.includes('bäckerei') ||
    lowerName.includes('bakery')
  ) {
    return 'cafe';
  }
  if (
    lowerName.includes('bar') ||
    lowerName.includes('cocktail') ||
    lowerName.includes('lounge') ||
    lowerName.includes('weinbar')
  ) {
    return 'bar';
  }

  // Keep entries from food/cafes_and_pubs themes or with clear food/drink keywords
  const isFoodTheme =
    lowerClient.includes('food.html') ||
    lowerClient.includes('cafes_and_pubs') ||
    lowerClient.includes('restaurant');
  const hasFoodSignal =
    combined.includes('food') ||
    combined.includes('essen') ||
    combined.includes('pizza') ||
    combined.includes('burger') ||
    combined.includes('restaurant') ||
    combined.includes('bistro') ||
    combined.includes('kitchen') ||
    combined.includes('küche') ||
    combined.includes('imbiss') ||
    combined.includes('gasthaus') ||
    combined.includes('vegan') ||
    combined.includes('taco') ||
    combined.includes('sushi') ||
    combined.includes('kebab') ||
    combined.includes('döner') ||
    combined.includes('kantine') ||
    combined.includes('pommes') ||
    combined.includes('coffee') ||
    combined.includes('kaffee') ||
    combined.includes('drink') ||
    combined.includes('beer') ||
    combined.includes('bier');

  if (isFoodTheme || hasFoodSignal) {
    return 'restaurant';
  }
  return null;
}

function parseGeoSub(sub: string): {
  lat: number | null;
  lng: number | null;
  name: string | null;
} {
  if (!sub || !sub.startsWith('geo:')) {
    return { lat: null, lng: null, name: null };
  }
  const withoutScheme = sub.slice(4);
  const [coordsPart, queryPart] = withoutScheme.split('?');
  const [latStr, lngStr] = (coordsPart || '').split(',');
  const lat = Number(latStr);
  const lng = Number(lngStr);

  let name: string | null = null;
  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    const q = params.get('q');
    if (q && q.trim()) {
      name = q.trim();
    }
  }

  return {
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    name,
  };
}

interface MangroveReviewEntry {
  signature?: string;
  payload?: {
    iat?: number;
    sub?: string;
    rating?: number;
    opinion?: string;
    metadata?: {
      client_id?: string;
      nickname?: string;
      osm_id?: string;
    };
  };
  geo?: {
    coordinates?: { lat?: number; lon?: number };
  };
}

app.get('/api/openreviews/venues', async (req: Request, res: Response) => {
  const cityParam: SupportedCity =
    req.query.city === 'Berlin' ? 'Berlin' : 'Magdeburg';
  const cached = openReviewsCache[cityParam];
  if (cached && cached.expiresAt > Date.now()) {
    res.json({
      venues: cached.venues,
      fetchedAt: cached.fetchedAt,
      cached: true,
      totalReviewsScanned: cached.totalReviewsScanned,
    });
    return;
  }

  const cfg = MANGROVE_CITY_CONFIG[cityParam];
  const subQuery = `geo:${cfg.lat},${cfg.lng}?u=${cfg.radiusMeters}`;
  const url = `https://api.mangrove.reviews/reviews?sub=${encodeURIComponent(subQuery)}&limit=200`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        'User-Agent': 'PlanSync-University-Prototype/1.0 (Data Science WS 2026/27)',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      res.status(502).json({
        error: `Mangrove Open Reviews API returned HTTP ${response.status}. Try again shortly or import a CSV dataset.`,
      });
      return;
    }

    const payload = (await response.json()) as {
      reviews?: MangroveReviewEntry[];
    };
    const rawReviews = Array.isArray(payload.reviews) ? payload.reviews : [];

    type AggBucket = {
      name: string;
      category: VenueCategory;
      lat: number;
      lng: number;
      sub: string;
      osmId?: string;
      ratings5: number[];
      reviews: CommunityReviewPayload[];
    };

    const grouped: Record<string, AggBucket> = {};

    for (const entry of rawReviews) {
      const p = entry.payload;
      if (!p || !p.sub) continue;

      const parsed = parseGeoSub(p.sub);
      const lat = parsed.lat ?? entry.geo?.coordinates?.lat ?? null;
      const lng = parsed.lng ?? entry.geo?.coordinates?.lon ?? null;
      const name = parsed.name;
      if (!name || lat === null || lng === null) continue;

      const opinion = typeof p.opinion === 'string' ? p.opinion.trim() : '';
      const clientId = p.metadata?.client_id || '';
      const category = classifyMangroveVenue(name, opinion, clientId);
      if (!category) continue;

      const rawRating100 = typeof p.rating === 'number' ? p.rating : null;
      const starRating =
        rawRating100 !== null
          ? Number(Math.max(1, Math.min(5, rawRating100 / 20)).toFixed(1))
          : null;

      const key = `${name.toLowerCase()}@${lat.toFixed(3)},${lng.toFixed(3)}`;
      if (!grouped[key]) {
        grouped[key] = {
          name,
          category,
          lat,
          lng,
          sub: p.sub,
          osmId: p.metadata?.osm_id,
          ratings5: [],
          reviews: [],
        };
      }

      if (starRating !== null) {
        grouped[key].ratings5.push(starRating);
      }

      const publishedDate =
        typeof p.iat === 'number' && p.iat > 0
          ? new Date(p.iat * 1000).toISOString().slice(0, 10)
          : undefined;

      grouped[key].reviews.push({
        id: entry.signature?.slice(0, 16) || crypto.randomUUID(),
        title:
          starRating !== null
            ? `${starRating.toFixed(1)}★ Community Review`
            : 'Community Review',
        text: opinion || 'Rated via Mangrove Open Reviews (no written text).',
        rating: starRating ?? 0,
        publishedDate,
        author: p.metadata?.nickname || 'OpenStreetMap / Mangrove Reviewer',
        url: `https://mangrove.reviews/list?sub=${encodeURIComponent(p.sub)}`,
      });
    }

    const venues: VenuePayload[] = Object.entries(grouped).map(
      ([, bucket], idx) => {
        const reviewCount = bucket.reviews.length;
        const avgRating =
          bucket.ratings5.length > 0
            ? Number(
                (
                  bucket.ratings5.reduce((a, b) => a + b, 0) /
                  bucket.ratings5.length
                ).toFixed(1)
              )
            : null;

        // Scale popularity cleanly for open-data review counts:
        // rating * ln(1 + reviewCount) normalized against 5 * ln(1 + 25) ≈ 16.3
        const rawPop =
          avgRating !== null
            ? Number((avgRating * Math.log(1 + reviewCount)).toFixed(2))
            : 0;
        const normalizedPop = Math.min(100, Math.round((rawPop / 16.3) * 100));

        const topOpinion = bucket.reviews.find(
          (r) =>
            r.text &&
            !r.text.startsWith('Rated via Mangrove Open Reviews')
        )?.text;

        const mangroveUrl = `https://mangrove.reviews/list?sub=${encodeURIComponent(bucket.sub)}`;

        return {
          id: `mangrove-${cityParam.toLowerCase()}-${idx}-${bucket.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 20)}`,
          name: bucket.name,
          category: bucket.category,
          source: 'openreviews',
          city: cityParam,
          lat: bucket.lat,
          lng: bucket.lng,
          address: `${cityParam} (${bucket.lat.toFixed(4)}, ${bucket.lng.toFixed(4)})`,
          rating: avgRating,
          reviewCount,
          priceLevel: null,
          estimatedBudgetEur: DEFAULT_BUDGET_BY_CATEGORY[bucket.category],
          popularityScore: normalizedPop,
          rawPopularityScore: rawPop,
          popularityNote:
            avgRating !== null
              ? `Mangrove Open Reviews: ${avgRating.toFixed(1)}★ × ln(1 + ${reviewCount}) = ${rawPop.toFixed(2)}`
              : 'Community entry via Mangrove Open Reviews',
          reviewSummary:
            topOpinion ||
            `Community-rated venue on Mangrove Open Reviews (${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}, CC BY 4.0).`,
          openReviews: {
            originLabel: 'Mangrove Open Reviews (CC BY 4.0 · Free)',
            webUrl: sanitizeExternalUrl(mangroveUrl),
            osmId: bucket.osmId,
            reviews: bucket.reviews.slice(0, 8),
          },
          reviewsUri: sanitizeExternalUrl(mangroveUrl),
        };
      }
    );

    venues.sort((a, b) => b.popularityScore - a.popularityScore);
    const capped = venues.slice(0, 50);

    const fetchedAt = new Date().toISOString();
    openReviewsCache[cityParam] = {
      venues: capped,
      fetchedAt,
      totalReviewsScanned: rawReviews.length,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };

    res.json({
      venues: capped,
      fetchedAt,
      cached: false,
      totalReviewsScanned: rawReviews.length,
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? `Failed to contact Mangrove Open Reviews API: ${err.message}`
          : 'Failed to contact Mangrove Open Reviews API.',
    });
  }
});

// ---------- Python Data Science Engine Endpoint ----------

const PYTHON_ENGINE_PATH = path.resolve(
  process.cwd(),
  'python',
  'ranking_engine.py'
);

app.post('/api/python/analyze', (req: Request, res: Response) => {
  const body = req.body as {
    venues?: unknown;
    origin?: { lat?: unknown; lng?: unknown };
    members?: unknown;
    alpha?: unknown;
    reviewWeight?: unknown;
    topK?: unknown;
    enforceBudgetCap?: unknown;
  };

  if (!Array.isArray(body?.venues) || !Array.isArray(body?.members)) {
    res.status(400).json({ error: 'venues and members arrays are required.' });
    return;
  }

  const originLat = Number(body.origin?.lat);
  const originLng = Number(body.origin?.lng);
  if (
    !Number.isFinite(originLat) ||
    !Number.isFinite(originLng) ||
    originLat < -90 ||
    originLat > 90 ||
    originLng < -180 ||
    originLng > 180
  ) {
    res.status(400).json({ error: 'Valid origin lat/lng coordinates are required.' });
    return;
  }

  const sanitizedVenues = body.venues.slice(0, 300).map((raw, idx) => {
    const v = (raw ?? {}) as Record<string, unknown>;
    const cat = VALID_CATEGORIES.includes(v.category as VenueCategory)
      ? (v.category as VenueCategory)
      : 'restaurant';
    const lat = Number(v.lat);
    const lng = Number(v.lng);
    return {
      id: typeof v.id === 'string' ? v.id.slice(0, 120) : `v-${idx}`,
      name: typeof v.name === 'string' ? v.name.slice(0, 140) : `Venue ${idx + 1}`,
      category: cat,
      lat: Number.isFinite(lat) ? lat : originLat,
      lng: Number.isFinite(lng) ? lng : originLng,
      rating:
        typeof v.rating === 'number' && Number.isFinite(v.rating)
          ? Math.max(0, Math.min(5, v.rating))
          : null,
      reviewCount:
        typeof v.reviewCount === 'number' && Number.isFinite(v.reviewCount)
          ? Math.max(0, Math.round(v.reviewCount))
          : null,
      estimatedBudgetEur:
        typeof v.estimatedBudgetEur === 'number' &&
        Number.isFinite(v.estimatedBudgetEur)
          ? Math.max(0, Math.min(500, Math.round(v.estimatedBudgetEur)))
          : DEFAULT_BUDGET_BY_CATEGORY[cat],
      popularityScore:
        typeof v.popularityScore === 'number' && Number.isFinite(v.popularityScore)
          ? Math.max(0, Math.min(100, v.popularityScore))
          : 0,
      rawPopularityScore:
        typeof v.rawPopularityScore === 'number' &&
        Number.isFinite(v.rawPopularityScore)
          ? v.rawPopularityScore
          : 0,
    };
  });

  const sanitizedMembers = body.members.slice(0, 50).map((raw, idx) => {
    const m = (raw ?? {}) as Record<string, unknown>;
    const rawRatings = (m.ratings ?? {}) as Record<string, unknown>;
    const ratings = {} as Record<VenueCategory, number>;
    for (const cat of VALID_CATEGORIES) {
      const val = Number(rawRatings[cat]);
      ratings[cat] = Number.isFinite(val)
        ? Math.max(1, Math.min(5, Math.round(val)))
        : 3;
    }
    const maxBudgetEur = Number(m.maxBudgetEur);
    const maxDistanceKm = Number(m.maxDistanceKm);
    return {
      nickname:
        typeof m.nickname === 'string' && m.nickname.trim()
          ? m.nickname.trim().slice(0, 40)
          : `Member ${idx + 1}`,
      ratings,
      maxBudgetEur: Number.isFinite(maxBudgetEur)
        ? Math.max(5, Math.min(300, Math.round(maxBudgetEur)))
        : 30,
      maxDistanceKm: Number.isFinite(maxDistanceKm)
        ? Math.max(0.5, Math.min(50, maxDistanceKm))
        : 5.0,
      availableFrom:
        typeof m.availableFrom === 'string' ? m.availableFrom.slice(0, 8) : '18:00',
      availableTo:
        typeof m.availableTo === 'string' ? m.availableTo.slice(0, 8) : '23:00',
    };
  });

  const alphaNum = Number(body.alpha);
  const betaNum = Number(body.reviewWeight);
  const topKNum = Number(body.topK);

  const enginePayload = {
    venues: sanitizedVenues,
    origin: { lat: originLat, lng: originLng },
    members: sanitizedMembers,
    alpha: Number.isFinite(alphaNum) ? Math.max(0, Math.min(1, alphaNum)) : 0.5,
    reviewWeight: Number.isFinite(betaNum)
      ? Math.max(0, Math.min(0.5, betaNum))
      : 0,
    topK: Number.isFinite(topKNum)
      ? Math.max(1, Math.min(10, Math.round(topKNum)))
      : 5,
    enforceBudgetCap: Boolean(body.enforceBudgetCap),
  };

  let settled = false;
  const child = spawn('python3', [PYTHON_ENGINE_PATH], {
    shell: false,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      child.kill('SIGKILL');
      res.status(504).json({ error: 'Python analysis engine timed out.' });
    }
  }, 5000);

  child.stdout.setEncoding('utf-8');
  child.stdout.on('data', (chunk: string) => {
    if (stdout.length < 2 * 1024 * 1024) {
      stdout += chunk;
    }
  });

  child.stderr.setEncoding('utf-8');
  child.stderr.on('data', (chunk: string) => {
    if (stderr.length < 16384) {
      stderr += chunk;
    }
  });

  child.on('error', () => {
    if (!settled) {
      settled = true;
      clearTimeout(timer);
      res.status(500).json({ error: 'Python 3 runtime is unavailable on the server.' });
    }
  });

  child.on('close', (code) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (code !== 0) {
      console.error('Python engine error:', stderr.slice(0, 500));
      res.status(500).json({ error: 'Python evaluation engine failed to compute results.' });
      return;
    }
    try {
      const parsed = JSON.parse(stdout);
      res.json(parsed);
    } catch {
      res.status(500).json({ error: 'Invalid response from Python evaluation engine.' });
    }
  });

  child.stdin.write(JSON.stringify(enginePayload));
  child.stdin.end();
});

// ---------- Vite Dev Middleware / Production Static Serving ----------

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PlanSync server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
