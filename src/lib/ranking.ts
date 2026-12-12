import type {
  AlgorithmSummaryMetrics,
  CandidateVenue,
  GroupConstraints,
  LatLng,
  MemberPreference,
  RankedVenue,
  RankingMethod,
  Venue,
  VenueCategory,
} from '../types/plansync';

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeGroupConstraints(
  members: MemberPreference[]
): GroupConstraints {
  if (members.length === 0) {
    return {
      strictestDistanceKm: 5,
      strictestBudgetEur: 35,
      overlapWindow: null,
    };
  }

  const strictestDistanceKm = Math.min(...members.map((m) => m.maxDistanceKm));
  const strictestBudgetEur = Math.min(...members.map((m) => m.maxBudgetEur));

  // Normalize end times past midnight (e.g., 02:00 -> 26:00) relative to start
  let latestStart = -Infinity;
  let earliestEnd = Infinity;

  for (const m of members) {
    const start = timeToMinutes(m.availableFrom);
    let end = timeToMinutes(m.availableTo);
    if (end <= start) end += 1440;
    if (start > latestStart) latestStart = start;
    if (end < earliestEnd) earliestEnd = end;
  }

  const overlapWindow =
    latestStart < earliestEnd
      ? `${minutesToTime(latestStart)}–${minutesToTime(earliestEnd)}`
      : null;

  return {
    strictestDistanceKm,
    strictestBudgetEur,
    overlapWindow,
  };
}

export interface FilteredCandidatesResult {
  candidates: CandidateVenue[];
  allWithDistance: CandidateVenue[];
  excludedByDistance: number;
  excludedByBudget: number;
  constraints: GroupConstraints;
}

export function filterCandidates(
  venues: Venue[],
  origin: LatLng,
  members: MemberPreference[],
  enforceBudgetCap: boolean
): FilteredCandidatesResult {
  const constraints = computeGroupConstraints(members);

  const allWithDistance: CandidateVenue[] = venues.map((venue) => ({
    ...venue,
    distanceKm: Number(haversineKm(origin, { lat: venue.lat, lng: venue.lng }).toFixed(2)),
  }));

  let excludedByDistance = 0;
  let excludedByBudget = 0;

  const candidates = allWithDistance.filter((v) => {
    if (v.distanceKm > constraints.strictestDistanceKm) {
      excludedByDistance += 1;
      return false;
    }
    if (enforceBudgetCap && v.estimatedBudgetEur > constraints.strictestBudgetEur) {
      excludedByBudget += 1;
      return false;
    }
    return true;
  });

  return {
    candidates,
    allWithDistance,
    excludedByDistance,
    excludedByBudget,
    constraints,
  };
}

function computeVenueStats(
  venue: CandidateVenue,
  members: MemberPreference[]
): {
  mean: number;
  minimum: number;
  maximum: number;
  disparity: number;
  memberRatings: { nickname: string; rating: number }[];
} {
  if (members.length === 0) {
    return {
      mean: 0,
      minimum: 0,
      maximum: 0,
      disparity: 0,
      memberRatings: [],
    };
  }

  const memberRatings = members.map((m) => ({
    nickname: m.nickname,
    rating: m.ratings[venue.category] ?? 3,
  }));

  const vals = memberRatings.map((r) => r.rating);
  const sum = vals.reduce((acc, val) => acc + val, 0);
  const mean = sum / vals.length;
  const minimum = Math.min(...vals);
  const maximum = Math.max(...vals);
  const disparity = maximum - minimum;

  return {
    mean: Number(mean.toFixed(3)),
    minimum: Number(minimum.toFixed(3)),
    maximum: Number(maximum.toFixed(3)),
    disparity: Number(disparity.toFixed(3)),
    memberRatings,
  };
}

export function rankByAllMethods(
  candidates: CandidateVenue[],
  members: MemberPreference[],
  alpha: number,
  reviewWeight = 0
): Record<RankingMethod, RankedVenue[]> {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  const clampedBeta = Math.max(0, Math.min(0.5, reviewWeight));

  const baseItems = candidates.map((venue) => {
    const stats = computeVenueStats(venue, members);
    return { venue, stats };
  });

  const buildRanked = (
    method: RankingMethod,
    scoreFn: (item: { venue: CandidateVenue; stats: ReturnType<typeof computeVenueStats> }) => number
  ): RankedVenue[] => {
    const scored = baseItems.map((item) => ({
      ...item.venue,
      ...item.stats,
      score: Number(scoreFn(item).toFixed(3)),
      rank: 0,
    }));

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Deterministic tie-breakers: higher popularity, then closer distance, then name
      if (b.rawPopularityScore !== a.rawPopularityScore) {
        return b.rawPopularityScore - a.rawPopularityScore;
      }
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return a.name.localeCompare(b.name);
    });

    return scored.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  };

  return {
    popularity: buildRanked('popularity', ({ venue }) => venue.popularityScore),
    average: buildRanked('average', ({ stats }) => stats.mean),
    fairness: buildRanked('fairness', ({ venue, stats }) => {
      const fairnessCore =
        clampedAlpha * stats.mean + (1 - clampedAlpha) * stats.minimum;
      if (clampedBeta > 0 && venue.rating !== null) {
        return (1 - clampedBeta) * fairnessCore + clampedBeta * venue.rating;
      }
      return fairnessCore;
    }),
  };
}

export function computeAlgorithmComparison(
  ranked: Record<RankingMethod, RankedVenue[]>,
  topK: number,
  alpha: number,
  reviewWeight = 0
): AlgorithmSummaryMetrics[] {
  const betaSuffix = reviewWeight > 0 ? `, β = ${reviewWeight.toFixed(2)}` : '';
  const methods: {
    method: RankingMethod;
    label: string;
    description: string;
  }[] = [
    {
      method: 'popularity',
      label: 'Popularity-Based',
      description: 'Ranks purely by crowd popularity or OSM metadata richness, ignoring group ratings.',
    },
    {
      method: 'average',
      label: 'Average-Preference',
      description: 'Maximizes group mean preference rating (score = mean).',
    },
    {
      method: 'fairness',
      label: `Fairness-Aware (α = ${alpha.toFixed(2)}${betaSuffix})`,
      description:
        reviewWeight > 0
          ? 'Blends group fairness (α·mean + (1−α)·min) with external review star rating (β).'
          : 'Balances group mean and least-satisfied member: α·mean + (1 − α)·min.',
    },
  ];

  return methods.map(({ method, label, description }) => {
    const slice = ranked[method].slice(0, topK);
    if (slice.length === 0) {
      return {
        method,
        label,
        description,
        topKMean: 0,
        topKMinimum: 0,
        topKDisparity: 0,
        topKCount: 0,
      };
    }

    const avgMean =
      slice.reduce((sum, v) => sum + v.mean, 0) / slice.length;
    const avgMin =
      slice.reduce((sum, v) => sum + v.minimum, 0) / slice.length;
    const avgDisparity =
      slice.reduce((sum, v) => sum + v.disparity, 0) / slice.length;

    return {
      method,
      label,
      description,
      topKMean: Number(avgMean.toFixed(2)),
      topKMinimum: Number(avgMin.toFixed(2)),
      topKDisparity: Number(avgDisparity.toFixed(2)),
      topKCount: slice.length,
    };
  });
}

export function computeCategoryStats(
  members: MemberPreference[],
  category: VenueCategory
): { mean: number; min: number; disparity: number } {
  if (members.length === 0) return { mean: 0, min: 0, disparity: 0 };
  const vals = members.map((m) => m.ratings[category]);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return {
    mean: Number(mean.toFixed(2)),
    min,
    disparity: max - min,
  };
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const escapeCell = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  const blob = new Blob([csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
