export type VenueCategory = 'restaurant' | 'cafe' | 'nightclub' | 'bar' | 'pub';

export const VENUE_CATEGORIES: VenueCategory[] = [
  'restaurant',
  'cafe',
  'nightclub',
  'bar',
  'pub',
];

export const CATEGORY_LABELS: Record<VenueCategory, string> = {
  restaurant: 'Restaurant',
  cafe: 'Café',
  nightclub: 'Nightclub',
  bar: 'Bar',
  pub: 'Pub',
};

export const CATEGORY_COLORS: Record<VenueCategory, string> = {
  restaurant: '#0f766e',
  cafe: '#b45309',
  nightclub: '#7c3aed',
  bar: '#0369a1',
  pub: '#15803d',
};

export type SupportedCity = 'Magdeburg' | 'Berlin';

export type DataSource = 'demo' | 'osm' | 'google' | 'openreviews';

export type RankingMethod = 'popularity' | 'average' | 'fairness';

export type NavPage = 'home' | 'group' | 'discover' | 'lab';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MemberPreference {
  id: string;
  nickname: string;
  ratings: Record<VenueCategory, number>; // 1..5
  maxBudgetEur: number;
  maxDistanceKm: number;
  availableFrom: string; // e.g., "18:00"
  availableTo: string; // e.g., "23:00"
  consentGiven: boolean;
  submittedAt: string;
}

export interface Group {
  inviteCode: string;
  name: string;
  city: SupportedCity;
  createdAt: string;
  members: MemberPreference[];
}

export interface GoogleReviewSummary {
  text: string;
  disclosureText?: string;
  reviewsUri?: string;
  flagContentUri?: string;
}

export interface CommunityReview {
  id: string;
  title: string;
  text: string;
  rating: number;
  publishedDate?: string;
  tripType?: string;
  author?: string;
  url?: string;
}

export interface OpenReviewsMeta {
  originLabel: string; // e.g., "Mangrove Open Reviews (CC BY 4.0)" or "CSV Import (file.csv)"
  webUrl?: string;
  osmId?: string;
  reviews: CommunityReview[];
}

export interface Venue {
  id: string;
  name: string;
  category: VenueCategory;
  source: DataSource;
  city?: SupportedCity;
  lat: number;
  lng: number;
  address: string;
  rating: number | null; // 0..5 (Google / Demo / Open Reviews; null for OSM)
  reviewCount: number | null;
  priceLevel: number | null; // 1..4
  estimatedBudgetEur: number;
  /** Group-independent popularity metric:
   * - Demo / Google / Open Reviews: rating * ln(1 + reviewCount) normalized to 0..100
   * - OSM: 0..100 metadata richness score
   */
  popularityScore: number; // 0..100 normalized for display & cross-comparison
  rawPopularityScore: number; // raw rating * ln(1 + reviewCount) or OSM richness
  popularityNote: string;
  reviewSummary: string;
  googleReviewSummary?: GoogleReviewSummary;
  openReviews?: OpenReviewsMeta;
  googleMapsUri?: string;
  reviewsUri?: string;
  website?: string;
  openingHours?: string;
  osmRichnessFields?: string[];
}

export interface CandidateVenue extends Venue {
  distanceKm: number;
}

export interface RankedVenue extends CandidateVenue {
  rank: number;
  mean: number;
  minimum: number;
  maximum: number;
  disparity: number;
  score: number;
  memberRatings: { nickname: string; rating: number }[];
}

export interface AlgorithmSummaryMetrics {
  method: RankingMethod;
  label: string;
  description: string;
  topKMean: number;
  topKMinimum: number;
  topKDisparity: number;
  topKCount: number;
}

export interface GroupConstraints {
  strictestDistanceKm: number;
  strictestBudgetEur: number;
  overlapWindow: string | null;
}

export interface PythonAnalysisMethodMetric extends AlgorithmSummaryMetrics {
  jainsFairness: number;
  giniInequality: number;
}

export interface RankCorrelationItem {
  pair: string;
  spearmanRho: number | null;
  kendallTau: number | null;
}

export interface AlphaSensitivityPoint {
  alpha: number;
  topKMean: number;
  topKMinimum: number;
  topKDisparity: number;
  jainsFairness: number;
  giniInequality: number;
}

export interface PythonAnalysisResponse {
  engine: string;
  constraints: GroupConstraints;
  totalVenues: number;
  eligibleVenues: number;
  excludedByDistance: number;
  excludedByBudget: number;
  comparison: PythonAnalysisMethodMetric[];
  correlations: RankCorrelationItem[];
  alphaSensitivity: AlphaSensitivityPoint[];
}
