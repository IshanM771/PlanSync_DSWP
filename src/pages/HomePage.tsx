import {
  ArrowRight,
  Check,
  Copy,
  FileDown,
  FlaskConical,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  downloadSyntheticGroupsCsv,
  seedSyntheticGroup,
  SYNTHETIC_GROUP_PRESETS,
  type SyntheticGroupPreset,
} from '../data/syntheticGroups';
import { createGroup, getGroup } from '../lib/api';
import type { Group, NavPage, SupportedCity } from '../types/plansync';

interface HomePageProps {
  activeGroup: Group | null;
  onGroupActivated: (group: Group) => void;
  onNavigate: (page: NavPage) => void;
}

export function HomePage({
  activeGroup,
  onGroupActivated,
  onNavigate,
}: HomePageProps) {
  const [groupName, setGroupName] = useState('');
  const [city, setCity] = useState<SupportedCity>('Magdeburg');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdGroup, setCreatedGroup] = useState<Group | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [seedingPresetId, setSeedingPresetId] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);

  const handleLoadSyntheticGroup = async (preset: SyntheticGroupPreset) => {
    setSeedError(null);
    setSeedingPresetId(preset.id);
    try {
      const group = await seedSyntheticGroup(preset);
      onGroupActivated(group);
      onNavigate('group');
    } catch (err) {
      setSeedError(
        err instanceof Error
          ? err.message
          : 'Unable to load synthetic test group.'
      );
    } finally {
      setSeedingPresetId(null);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (groupName.trim().length < 2) {
      setCreateError('Please enter a group name (at least 2 characters).');
      return;
    }
    setCreating(true);
    try {
      const group = await createGroup(groupName.trim(), city);
      setCreatedGroup(group);
      onGroupActivated(group);
      setGroupName('');
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Unable to create group.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setJoinError('Enter the 8-character invite code shared by your group.');
      return;
    }
    setJoining(true);
    try {
      const group = await getGroup(cleaned);
      onGroupActivated(group);
      setJoinCode('');
      onNavigate('group');
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Unable to find that group.'
      );
    } finally {
      setJoining(false);
    }
  };

  const copyCreatedCode = () => {
    if (!createdGroup) return;
    void navigator.clipboard?.writeText(createdGroup.inviteCode).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10">
      {/* Hero Section */}
      <section className="pt-2 space-y-5">
        <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
          Group Activity Recommender · Multi-Algorithm Comparison
        </p>
        <div className="space-y-4 max-w-3xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.12]">
            Great plans start together
          </h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            Friends rarely agree on a single venue. PlanSync collects individual tastes,
            budget caps, and walking distances, then compares popularity, average-preference,
            and fairness-aware rankings side by side so no one gets left out.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('lab')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <FlaskConical className="w-4 h-4" aria-hidden="true" />
            <span>Explore Data Science Lab</span>
          </button>

          {activeGroup && (
            <button
              type="button"
              onClick={() => onNavigate('group')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Continue to {activeGroup.name}</span>
              <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Two Side-by-Side Group Action Cards */}
      <section
        aria-label="Create or join a group"
        className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch"
      >
        {/* Create Group Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Create a group
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Start a new outing in Magdeburg or Berlin and share the generated 8-character invite code with your friends.
            </p>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="create-group-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Group name
                </label>
                <input
                  id="create-group-name"
                  type="text"
                  required
                  maxLength={60}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. Friday Seminar Crew"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label
                  htmlFor="create-group-city"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  City
                </label>
                <select
                  id="create-group-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value as SupportedCity)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="Magdeburg">Magdeburg</option>
                  <option value="Berlin">Berlin</option>
                </select>
              </div>

              {createError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {createError}
                </p>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-950 text-sm font-medium transition-colors disabled:opacity-50"
              >
                {creating ? 'Creating group…' : 'Create group & generate code'}
              </button>
            </form>
          </div>

          {createdGroup && (
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Group created · {createdGroup.city}
                  </p>
                  <p className="font-mono text-lg font-semibold tracking-widest text-teal-700 dark:text-teal-400">
                    {createdGroup.inviteCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copyCreatedCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy code</span>
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('group')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
              >
                <span>Add your preferences in My Group</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Join Group Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Join a group
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Received an invite code from a friend? Enter it below to submit your ratings and constraints to their group.
            </p>

            <form onSubmit={handleJoin} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="join-invite-code"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  8-character invite code
                </label>
                <input
                  id="join-invite-code"
                  type="text"
                  required
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. MD7K9P2Q"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm tracking-widest uppercase text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400"
                />
              </div>

              {joinError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {joinError}
                </p>
              )}

              <button
                type="submit"
                disabled={joining}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium transition-colors disabled:opacity-50"
              >
                {joining ? 'Joining group…' : 'Join group'}
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Just testing the ranking algorithms? Open the{' '}
              <button
                type="button"
                onClick={() => onNavigate('lab')}
                className="font-medium text-teal-700 dark:text-teal-400 underline hover:text-teal-800"
              >
                Data Science Lab
              </button>{' '}
              directly — it loads 3 illustrative demo profiles and 7 synthetic venues out of the box.
            </p>
          </div>
        </div>
      </section>

      {/* Synthetic User Groups Dataset (One-Click Testing) */}
      <section aria-labelledby="synthetic-groups-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2
              id="synthetic-groups-heading"
              className="text-xl font-semibold text-slate-900 dark:text-slate-50"
            >
              Synthetic test groups
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Load a pre-built synthetic group (with 4–5 members &amp; invite code) to test fairness trade-offs, budget caps, and distance limits immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadSyntheticGroupsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Groups CSV (18 profiles)</span>
          </button>
        </div>

        {seedError && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {seedError}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SYNTHETIC_GROUP_PRESETS.map((preset) => {
            const isLoading = seedingPresetId === preset.id;
            return (
              <article
                key={preset.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                      {preset.name}
                    </h3>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {preset.city} · {preset.members.length} members
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {preset.testFocus}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Budget ≤ €{preset.strictestBudgetEur} · Dist ≤ {preset.strictestDistanceKm.toFixed(1)} km
                  </span>
                  <button
                    type="button"
                    disabled={seedingPresetId !== null}
                    onClick={() => void handleLoadSyntheticGroup(preset)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <span>{isLoading ? 'Loading group…' : 'Load test group'}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3-Step How It Works Overview */}
      <section aria-labelledby="how-it-works-heading" className="pt-2 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2
            id="how-it-works-heading"
            className="text-xl font-semibold text-slate-900 dark:text-slate-50"
          >
            How it works
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Transparent rule-based pipeline · No black-box ranking
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="space-y-2">
            <p className="font-mono text-xs font-medium text-teal-700 dark:text-teal-400">
              01. Form a group
            </p>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Collect honest tastes
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Each friend rates restaurants, cafés, nightclubs, bars, and pubs from 1 to 5,
              and sets their maximum budget (€), walking/travel radius (km), and available hours.
            </p>
          </article>

          <article className="space-y-2">
            <p className="font-mono text-xs font-medium text-teal-700 dark:text-teal-400">
              02. Choose a venue source
            </p>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Offline demo, OSM, or Google Maps
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Inspect venues on an interactive map using synthetic demo data, free live OpenStreetMap
              data via Overpass, or your live GPS location via Google Places API (New).
            </p>
          </article>

          <article className="space-y-2">
            <p className="font-mono text-xs font-medium text-teal-700 dark:text-teal-400">
              03. Evaluate fairness trade-offs
            </p>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Compare three algorithms
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Tune the fairness parameter α between average satisfaction and least-misery protection,
              inspect Top-K mean, minimum, and disparity, and export ranked results to CSV.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
