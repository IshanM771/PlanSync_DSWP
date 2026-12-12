import type {
  Group,
  MemberPreference,
  SupportedCity,
  Venue,
} from '../types/plansync';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function handleJsonResponse<T>(
  res: Response,
  isGoogleMaps = false
): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = (data as { error?: string | { message?: string; status?: string }; code?: string });
    const message =
      typeof errObj.error === 'string'
        ? errObj.error
        : errObj.error?.message || `Request failed (${res.status})`;
    const code =
      errObj.code ||
      (typeof errObj.error === 'object' ? errObj.error?.status : undefined);

    // Tier 2 quota defense: only fire on explicit Google Maps 429 or RESOURCE_EXHAUSTED
    if (isGoogleMaps && (res.status === 429 || code === 'RESOURCE_EXHAUSTED')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }

    throw new ApiError(message, res.status, code);
  }
  return data as T;
}

export async function createGroup(
  name: string,
  city: SupportedCity
): Promise<Group> {
  const res = await fetch('/api/groups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, city }),
  });
  return handleJsonResponse<Group>(res);
}

export async function getGroup(inviteCode: string): Promise<Group> {
  const normalized = inviteCode.trim().toUpperCase();
  const res = await fetch(`/api/groups/${encodeURIComponent(normalized)}`);
  return handleJsonResponse<Group>(res);
}

export async function submitMemberPreference(
  inviteCode: string,
  payload: Omit<MemberPreference, 'id' | 'submittedAt'>
): Promise<Group> {
  const normalized = inviteCode.trim().toUpperCase();
  const res = await fetch(
    `/api/groups/${encodeURIComponent(normalized)}/members`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return handleJsonResponse<Group>(res);
}

export async function removeMemberPreference(
  inviteCode: string,
  memberId: string
): Promise<Group> {
  const normalized = inviteCode.trim().toUpperCase();
  const res = await fetch(
    `/api/groups/${encodeURIComponent(normalized)}/members/${encodeURIComponent(memberId)}`,
    {
      method: 'DELETE',
    }
  );
  return handleJsonResponse<Group>(res);
}

export async function fetchOsmVenues(
  city: SupportedCity
): Promise<{ venues: Venue[]; fetchedAt: string; cached: boolean }> {
  const res = await fetch(`/api/osm/venues?city=${encodeURIComponent(city)}`);
  return handleJsonResponse<{
    venues: Venue[];
    fetchedAt: string;
    cached: boolean;
  }>(res);
}

export async function fetchGoogleNearbyVenues(
  lat: number,
  lng: number,
  radiusMeters: number
): Promise<{ venues: Venue[]; fetchedAt: string; origin: { lat: number; lng: number } }> {
  const res = await fetch('/api/google/nearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lng, radiusMeters }),
  });
  return handleJsonResponse<{
    venues: Venue[];
    fetchedAt: string;
    origin: { lat: number; lng: number };
  }>(res, true);
}

export async function fetchOpenReviewVenues(
  city: SupportedCity
): Promise<{
  venues: Venue[];
  fetchedAt: string;
  cached: boolean;
  totalReviewsScanned: number;
}> {
  const res = await fetch(
    `/api/openreviews/venues?city=${encodeURIComponent(city)}`
  );
  return handleJsonResponse<{
    venues: Venue[];
    fetchedAt: string;
    cached: boolean;
    totalReviewsScanned: number;
  }>(res);
}

export async function runPythonAnalysis(payload: {
  venues: Venue[];
  origin: { lat: number; lng: number };
  members: MemberPreference[];
  alpha: number;
  reviewWeight: number;
  topK: number;
  enforceBudgetCap: boolean;
}): Promise<import('../types/plansync').PythonAnalysisResponse> {
  const res = await fetch('/api/python/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<import('../types/plansync').PythonAnalysisResponse>(res);
}
