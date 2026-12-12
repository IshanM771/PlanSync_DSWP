import { createGroup, submitMemberPreference } from '../lib/api';
import {
  VENUE_CATEGORIES,
  type Group,
  type MemberPreference,
  type SupportedCity,
  type VenueCategory,
} from '../types/plansync';

export type MemberDraft = Omit<MemberPreference, 'id' | 'submittedAt'>;

export interface SyntheticGroupPreset {
  id: string;
  name: string;
  city: SupportedCity;
  testFocus: string;
  strictestBudgetEur: number;
  strictestDistanceKm: number;
  members: MemberDraft[];
}

export const SYNTHETIC_GROUP_PRESETS: SyntheticGroupPreset[] = [
  {
    id: 'magdeburg-polarized',
    name: 'Polarized Nightlife vs. Café (Test)',
    city: 'Magdeburg',
    testFocus:
      'Strong nightclub conflict (5 vs. 1) vs. high-consensus cafés & restaurants. Best for seeing Popularity vs. Fairness-Aware divergence.',
    strictestBudgetEur: 24,
    strictestDistanceKm: 4.0,
    members: [
      {
        nickname: 'Lukas',
        ratings: { restaurant: 3, cafe: 4, nightclub: 5, bar: 5, pub: 4 },
        maxBudgetEur: 44,
        maxDistanceKm: 6.0,
        availableFrom: '19:00',
        availableTo: '02:00',
        consentGiven: true,
      },
      {
        nickname: 'Ananya',
        ratings: { restaurant: 5, cafe: 5, nightclub: 1, bar: 2, pub: 3 },
        maxBudgetEur: 24,
        maxDistanceKm: 4.0,
        availableFrom: '18:00',
        availableTo: '22:30',
        consentGiven: true,
      },
      {
        nickname: 'Jonas',
        ratings: { restaurant: 4, cafe: 4, nightclub: 5, bar: 4, pub: 4 },
        maxBudgetEur: 36,
        maxDistanceKm: 5.0,
        availableFrom: '19:00',
        availableTo: '01:00',
        consentGiven: true,
      },
      {
        nickname: 'Meera',
        ratings: { restaurant: 5, cafe: 5, nightclub: 1, bar: 3, pub: 4 },
        maxBudgetEur: 28,
        maxDistanceKm: 4.5,
        availableFrom: '18:30',
        availableTo: '23:00',
        consentGiven: true,
      },
    ],
  },
  {
    id: 'magdeburg-budget-students',
    name: 'Tight Student Budget Squad (Test)',
    city: 'Magdeburg',
    testFocus:
      'Strict €18 budget cap and 3.0 km walking radius. Stress-tests budget & Haversine distance filtering across 5 students.',
    strictestBudgetEur: 18,
    strictestDistanceKm: 3.0,
    members: [
      {
        nickname: 'Timo',
        ratings: { restaurant: 4, cafe: 5, nightclub: 2, bar: 2, pub: 5 },
        maxBudgetEur: 18,
        maxDistanceKm: 3.0,
        availableFrom: '17:30',
        availableTo: '22:00',
        consentGiven: true,
      },
      {
        nickname: 'Riya',
        ratings: { restaurant: 5, cafe: 5, nightclub: 1, bar: 3, pub: 4 },
        maxBudgetEur: 20,
        maxDistanceKm: 3.5,
        availableFrom: '18:00',
        availableTo: '22:30',
        consentGiven: true,
      },
      {
        nickname: 'Felix',
        ratings: { restaurant: 3, cafe: 4, nightclub: 4, bar: 4, pub: 5 },
        maxBudgetEur: 24,
        maxDistanceKm: 4.0,
        availableFrom: '18:00',
        availableTo: '23:30',
        consentGiven: true,
      },
      {
        nickname: 'Hannah',
        ratings: { restaurant: 4, cafe: 5, nightclub: 1, bar: 2, pub: 4 },
        maxBudgetEur: 22,
        maxDistanceKm: 3.0,
        availableFrom: '17:00',
        availableTo: '21:30',
        consentGiven: true,
      },
      {
        nickname: 'Dev',
        ratings: { restaurant: 4, cafe: 4, nightclub: 3, bar: 3, pub: 5 },
        maxBudgetEur: 20,
        maxDistanceKm: 3.5,
        availableFrom: '18:00',
        availableTo: '23:00',
        consentGiven: true,
      },
    ],
  },
  {
    id: 'berlin-mixed-friday',
    name: 'Mixed Berlin Friday Crew (Test)',
    city: 'Berlin',
    testFocus:
      'Five distinct taste profiles (foodie, café lover, pub regular, cocktail fan, techno clubber). Ideal for testing α and β sliders.',
    strictestBudgetEur: 25,
    strictestDistanceKm: 4.0,
    members: [
      {
        nickname: 'Clara',
        ratings: { restaurant: 5, cafe: 4, nightclub: 1, bar: 4, pub: 3 },
        maxBudgetEur: 32,
        maxDistanceKm: 4.0,
        availableFrom: '18:30',
        availableTo: '23:00',
        consentGiven: true,
      },
      {
        nickname: 'Niklas',
        ratings: { restaurant: 3, cafe: 3, nightclub: 5, bar: 5, pub: 4 },
        maxBudgetEur: 45,
        maxDistanceKm: 6.0,
        availableFrom: '19:30',
        availableTo: '03:00',
        consentGiven: true,
      },
      {
        nickname: 'Sofia',
        ratings: { restaurant: 4, cafe: 5, nightclub: 2, bar: 3, pub: 4 },
        maxBudgetEur: 25,
        maxDistanceKm: 4.5,
        availableFrom: '18:00',
        availableTo: '23:30',
        consentGiven: true,
      },
      {
        nickname: 'Arjun',
        ratings: { restaurant: 5, cafe: 4, nightclub: 2, bar: 4, pub: 5 },
        maxBudgetEur: 30,
        maxDistanceKm: 5.0,
        availableFrom: '19:00',
        availableTo: '00:00',
        consentGiven: true,
      },
      {
        nickname: 'Lena',
        ratings: { restaurant: 4, cafe: 5, nightclub: 1, bar: 4, pub: 4 },
        maxBudgetEur: 28,
        maxDistanceKm: 4.0,
        availableFrom: '18:30',
        availableTo: '23:00',
        consentGiven: true,
      },
    ],
  },
  {
    id: 'berlin-high-consensus',
    name: 'High-Consensus Dinner & Drinks (Test)',
    city: 'Berlin',
    testFocus:
      'Control group with closely aligned tastes and generous €45 / 6.0 km constraints. Verifies that Average-Preference and Fairness-Aware converge.',
    strictestBudgetEur: 45,
    strictestDistanceKm: 6.0,
    members: [
      {
        nickname: 'Elena',
        ratings: { restaurant: 5, cafe: 4, nightclub: 3, bar: 5, pub: 4 },
        maxBudgetEur: 50,
        maxDistanceKm: 6.5,
        availableFrom: '19:00',
        availableTo: '23:30',
        consentGiven: true,
      },
      {
        nickname: 'Marcus',
        ratings: { restaurant: 5, cafe: 4, nightclub: 3, bar: 4, pub: 5 },
        maxBudgetEur: 45,
        maxDistanceKm: 6.0,
        availableFrom: '19:00',
        availableTo: '00:00',
        consentGiven: true,
      },
      {
        nickname: 'Nadia',
        ratings: { restaurant: 4, cafe: 4, nightclub: 3, bar: 5, pub: 4 },
        maxBudgetEur: 55,
        maxDistanceKm: 7.0,
        availableFrom: '18:30',
        availableTo: '23:30',
        consentGiven: true,
      },
      {
        nickname: 'Tobias',
        ratings: { restaurant: 5, cafe: 3, nightclub: 4, bar: 4, pub: 5 },
        maxBudgetEur: 48,
        maxDistanceKm: 6.0,
        availableFrom: '19:00',
        availableTo: '00:30',
        consentGiven: true,
      },
    ],
  },
];

export async function seedSyntheticGroup(
  preset: SyntheticGroupPreset
): Promise<Group> {
  let group = await createGroup(preset.name, preset.city);
  for (const member of preset.members) {
    group = await submitMemberPreference(group.inviteCode, member);
  }
  return group;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildSyntheticGroupsCsv(): string {
  const header =
    'group_name,city,nickname,restaurant,cafe,nightclub,bar,pub,max_budget_eur,max_distance_km,available_from,available_to';
  const rows: string[] = [header];
  for (const preset of SYNTHETIC_GROUP_PRESETS) {
    for (const m of preset.members) {
      rows.push(
        [
          escapeCsvCell(preset.name),
          preset.city,
          escapeCsvCell(m.nickname),
          m.ratings.restaurant,
          m.ratings.cafe,
          m.ratings.nightclub,
          m.ratings.bar,
          m.ratings.pub,
          m.maxBudgetEur,
          m.maxDistanceKm.toFixed(1),
          m.availableFrom,
          m.availableTo,
        ].join(',')
      );
    }
  }
  return rows.join('\n');
}

export function downloadSyntheticGroupsCsv(): void {
  triggerCsvDownload(
    'plansync-synthetic-user-groups.csv',
    buildSyntheticGroupsCsv()
  );
}

export function exportGroupMembersCsv(group: Group): void {
  const header =
    'group_name,city,invite_code,nickname,restaurant,cafe,nightclub,bar,pub,max_budget_eur,max_distance_km,available_from,available_to';
  const rows = [
    header,
    ...group.members.map((m) =>
      [
        escapeCsvCell(group.name),
        group.city,
        group.inviteCode,
        escapeCsvCell(m.nickname),
        m.ratings.restaurant,
        m.ratings.cafe,
        m.ratings.nightclub,
        m.ratings.bar,
        m.ratings.pub,
        m.maxBudgetEur,
        m.maxDistanceKm.toFixed(1),
        m.availableFrom,
        m.availableTo,
      ].join(',')
    ),
  ];
  triggerCsvDownload(
    `plansync-group-${group.inviteCode.toLowerCase()}-members.csv`,
    rows.join('\n')
  );
}

function parseCsvRows(raw: string): string[][] {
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

const TIME_RE = /^\d{2}:\d{2}$/;

/**
 * Parses a CSV of member preferences (supports the downloaded synthetic groups CSV
 * or a custom member CSV with nickname + category ratings).
 */
export function parseGroupMembersCsv(rawText: string): MemberDraft[] {
  if (rawText.length > 1024 * 1024) {
    throw new Error('Member CSV exceeds the 1 MB limit.');
  }
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one member row.');
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headers.indexOf(alias);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const nickIdx = findCol(['nickname', 'name', 'member', 'user']);
  if (nickIdx < 0) {
    throw new Error(
      'Missing "nickname" column in CSV header. Download the synthetic groups CSV to see the expected format.'
    );
  }

  const catCols: Record<VenueCategory, number> = {
    restaurant: findCol(['restaurant', 'restaurants']),
    cafe: findCol(['cafe', 'cafes', 'coffee']),
    nightclub: findCol(['nightclub', 'nightclubs', 'club']),
    bar: findCol(['bar', 'bars']),
    pub: findCol(['pub', 'pubs']),
  };

  const budgetIdx = findCol(['maxbudgeteur', 'budget', 'maxbudget']);
  const distIdx = findCol(['maxdistancekm', 'distance', 'maxdistance']);
  const fromIdx = findCol(['availablefrom', 'from', 'start']);
  const toIdx = findCol(['availableto', 'to', 'end']);

  const members: MemberDraft[] = [];

  for (let i = 1; i < Math.min(rows.length, 51); i++) {
    const r = rows[i];
    const nickname = (r[nickIdx] || '').trim().slice(0, 40);
    if (!nickname) continue;

    const ratings = {} as Record<VenueCategory, number>;
    for (const cat of VENUE_CATEGORIES) {
      const idx = catCols[cat];
      const val = idx >= 0 ? Number(r[idx]) : 3;
      ratings[cat] = Number.isFinite(val)
        ? Math.min(5, Math.max(1, Math.round(val)))
        : 3;
    }

    const rawBudget = budgetIdx >= 0 ? Number(r[budgetIdx]) : 30;
    const maxBudgetEur = Number.isFinite(rawBudget)
      ? Math.min(200, Math.max(5, Math.round(rawBudget)))
      : 30;

    const rawDist = distIdx >= 0 ? Number(r[distIdx]) : 4.0;
    const maxDistanceKm = Number.isFinite(rawDist)
      ? Number(Math.min(25, Math.max(0.5, rawDist)).toFixed(1))
      : 4.0;

    const rawFrom = fromIdx >= 0 ? (r[fromIdx] || '').trim() : '';
    const rawTo = toIdx >= 0 ? (r[toIdx] || '').trim() : '';

    members.push({
      nickname,
      ratings,
      maxBudgetEur,
      maxDistanceKm,
      availableFrom: TIME_RE.test(rawFrom) ? rawFrom : '18:00',
      availableTo: TIME_RE.test(rawTo) ? rawTo : '23:00',
      consentGiven: true,
    });
  }

  if (members.length === 0) {
    throw new Error('No valid member rows were found in the uploaded CSV.');
  }

  return members;
}
