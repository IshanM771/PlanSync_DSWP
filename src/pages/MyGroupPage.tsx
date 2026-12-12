import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileDown,
  LogOut,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  downloadSyntheticGroupsCsv,
  exportGroupMembersCsv,
  parseGroupMembersCsv,
  seedSyntheticGroup,
  SYNTHETIC_GROUP_PRESETS,
  type SyntheticGroupPreset,
} from '../data/syntheticGroups';
import { removeMemberPreference, submitMemberPreference } from '../lib/api';
import { computeGroupConstraints } from '../lib/ranking';
import {
  CATEGORY_LABELS,
  VENUE_CATEGORIES,
  type Group,
  type MemberPreference,
  type NavPage,
  type VenueCategory,
} from '../types/plansync';

interface MyGroupPageProps {
  activeGroup: Group | null;
  onGroupUpdated: (group: Group) => void;
  onLeaveGroup: () => void;
  onNavigate: (page: NavPage) => void;
}

const RATING_TEXT: Record<number, string> = {
  1: 'Avoid',
  2: 'Low',
  3: 'Neutral',
  4: 'Like',
  5: 'Love',
};

const DEFAULT_RATINGS: Record<VenueCategory, number> = {
  restaurant: 4,
  cafe: 4,
  nightclub: 2,
  bar: 3,
  pub: 3,
};

export function MyGroupPage({
  activeGroup,
  onGroupUpdated,
  onLeaveGroup,
  onNavigate,
}: MyGroupPageProps) {
  const [nickname, setNickname] = useState('');
  const [ratings, setRatings] = useState<Record<VenueCategory, number>>({
    ...DEFAULT_RATINGS,
  });
  const [maxBudgetEur, setMaxBudgetEur] = useState(30);
  const [maxDistanceKm, setMaxDistanceKm] = useState(4.0);
  const [availableFrom, setAvailableFrom] = useState('18:00');
  const [availableTo, setAvailableTo] = useState('23:30');
  const [consentGiven, setConsentGiven] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);
  const [seedingPresetId, setSeedingPresetId] = useState<string | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLoadSyntheticPreset = async (preset: SyntheticGroupPreset) => {
    setFormError(null);
    setSeedingPresetId(preset.id);
    try {
      const group = await seedSyntheticGroup(preset);
      onGroupUpdated(group);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to load synthetic test group.'
      );
    } finally {
      setSeedingPresetId(null);
    }
  };

  const handleImportMembersCsv = async (file: File) => {
    if (!activeGroup) return;
    setFormError(null);
    setFormSuccess(null);
    setImportingCsv(true);
    try {
      const text = await file.text();
      const drafts = parseGroupMembersCsv(text);
      let updated = activeGroup;
      for (const draft of drafts) {
        updated = await submitMemberPreference(activeGroup.inviteCode, draft);
      }
      onGroupUpdated(updated);
      setFormSuccess(
        `Imported ${drafts.length} member profile${drafts.length === 1 ? '' : 's'} from ${file.name}.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to import members from CSV.'
      );
    } finally {
      setImportingCsv(false);
    }
  };

  const constraints = useMemo(
    () =>
      activeGroup ? computeGroupConstraints(activeGroup.members) : null,
    [activeGroup]
  );

  const handleCopyCode = () => {
    if (!activeGroup) return;
    void navigator.clipboard?.writeText(activeGroup.inviteCode).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  const handleEditMember = (member: MemberPreference) => {
    setNickname(member.nickname);
    setRatings({ ...member.ratings });
    setMaxBudgetEur(member.maxBudgetEur);
    setMaxDistanceKm(member.maxDistanceKm);
    setAvailableFrom(member.availableFrom);
    setAvailableTo(member.availableTo);
    setConsentGiven(member.consentGiven);
    setFormSuccess(null);
    setFormError(null);
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!activeGroup) return;
    try {
      const updated = await removeMemberPreference(
        activeGroup.inviteCode,
        memberId
      );
      onGroupUpdated(updated);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to remove member.'
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    setFormError(null);
    setFormSuccess(null);

    if (nickname.trim().length < 1) {
      setFormError('Please enter a nickname.');
      return;
    }
    if (!consentGiven) {
      setFormError(
        'Please confirm anonymous research data consent before submitting.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const updated = await submitMemberPreference(activeGroup.inviteCode, {
        nickname: nickname.trim(),
        ratings,
        maxBudgetEur,
        maxDistanceKm,
        availableFrom,
        availableTo,
        consentGiven,
      });
      onGroupUpdated(updated);
      setFormSuccess(`Preferences saved for ${nickname.trim()}.`);
      setNickname('');
      setRatings({ ...DEFAULT_RATINGS });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save preferences.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeGroup) {
    return (
      <div className="max-w-4xl mx-auto py-8 space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            No active group selected
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Create a new group on Home, join via an invite code, or load one of the synthetic test groups below to start testing right away.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              Go to Home to Create or Join
            </button>
            <button
              type="button"
              onClick={() => onNavigate('lab')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Try Lab with Demo Profiles
            </button>
          </div>
        </div>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Or load a synthetic test group
            </h2>
            <button
              type="button"
              onClick={downloadSyntheticGroupsCsv}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download all 18 test profiles (CSV)</span>
            </button>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SYNTHETIC_GROUP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={seedingPresetId !== null}
                onClick={() => void handleLoadSyntheticPreset(preset)}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 rounded-xl p-4 space-y-1.5 transition-colors disabled:opacity-50"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {preset.name}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                    {preset.city} · {preset.members.length}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {seedingPresetId === preset.id ? 'Creating group and loading members…' : preset.testFocus}
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Active Group Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Group · {activeGroup.city}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              {activeGroup.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Invite code
              </span>
              <code className="font-mono text-sm font-semibold tracking-widest text-teal-700 dark:text-teal-400">
                {activeGroup.inviteCode}
              </code>
              <button
                type="button"
                onClick={handleCopyCode}
                aria-label="Copy invite code"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onLeaveGroup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Switch group</span>
            </button>
          </div>
        </div>

        {/* Group Constraints Summary */}
        {activeGroup.members.length > 0 && constraints && (
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Strictest distance limit
              </p>
              <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {constraints.strictestDistanceKm.toFixed(1)} km
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Strictest budget cap
              </p>
              <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                €{constraints.strictestBudgetEur}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Overlapping availability
              </p>
              <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {constraints.overlapWindow ?? 'No common overlap'}
              </p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Preference Form */}
        <section
          aria-labelledby="pref-form-heading"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="pref-form-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Submit member preferences
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              1 = Avoid · 5 = Love
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="member-nickname"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nickname
              </label>
              <input
                id="member-nickname"
                type="text"
                required
                maxLength={40}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Alex"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* 5 Category Sliders */}
            <fieldset className="space-y-3.5">
              <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Venue category ratings (1–5)
              </legend>
              {VENUE_CATEGORIES.map((cat) => {
                const val = ratings[cat];
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor={`slider-${cat}`}
                        className="font-medium text-slate-800 dark:text-slate-200"
                      >
                        {CATEGORY_LABELS[cat]}
                      </label>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {val}/5 · {RATING_TEXT[val]}
                      </span>
                    </div>
                    <input
                      id={`slider-${cat}`}
                      type="range"
                      min={1}
                      max={5}
                      step={1}
                      value={val}
                      onChange={(e) =>
                        setRatings((prev) => ({
                          ...prev,
                          [cat]: Number(e.target.value),
                        }))
                      }
                      className="w-full h-2 rounded-lg cursor-pointer"
                    />
                  </div>
                );
              })}
            </fieldset>

            {/* Constraints: Budget & Distance */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="max-budget-slider"
                    className="font-medium text-slate-700 dark:text-slate-300"
                  >
                    Max budget
                  </label>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    €{maxBudgetEur}
                  </span>
                </div>
                <input
                  id="max-budget-slider"
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  value={maxBudgetEur}
                  onChange={(e) => setMaxBudgetEur(Number(e.target.value))}
                  className="w-full h-2 rounded-lg cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="max-distance-slider"
                    className="font-medium text-slate-700 dark:text-slate-300"
                  >
                    Max distance
                  </label>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {maxDistanceKm.toFixed(1)} km
                  </span>
                </div>
                <input
                  id="max-distance-slider"
                  type="range"
                  min={0.5}
                  max={15}
                  step={0.5}
                  value={maxDistanceKm}
                  onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                  className="w-full h-2 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            {/* Available Hours */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="avail-from"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Available from
                </label>
                <input
                  id="avail-from"
                  type="time"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="avail-to"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Available until
                </label>
                <input
                  id="avail-to"
                  type="time"
                  value={availableTo}
                  onChange={(e) => setAvailableTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Anonymous Data Consent Checkbox */}
            <div className="pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-600"
                />
                <span>
                  I consent to storing my nickname and anonymous preference ratings for group ranking evaluation in this university research prototype (no personal contact data collected).
                </span>
              </label>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {formError}
              </p>
            )}
            {formSuccess && (
              <p
                role="status"
                className="text-xs text-teal-700 dark:text-teal-400 font-medium"
              >
                {formSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Saving…' : 'Save preferences'}</span>
            </button>
          </form>
        </section>

        {/* Submitted Members List */}
        <section
          aria-labelledby="members-list-heading"
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="members-list-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                Group members ({activeGroup.members.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any member to load their values into the form, or bulk-import members from CSV.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={csvFileInputRef}
                type="file"
                accept=".csv,text/csv"
                aria-label="Import group members CSV"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleImportMembersCsv(file);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={importingCsv}
                onClick={() => csvFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{importingCsv ? 'Importing…' : 'Import CSV'}</span>
              </button>

              {activeGroup.members.length > 0 ? (
                <button
                  type="button"
                  onClick={() => exportGroupMembersCsv(activeGroup)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={downloadSyntheticGroupsCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sample CSV</span>
                </button>
              )}

              {activeGroup.members.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('lab')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-950 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open in Lab</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {activeGroup.members.length === 0 ? (
            <div className="py-10 text-center border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No preferences submitted yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Submit your own preferences on the left, or share invite code{' '}
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {activeGroup.inviteCode}
                </span>{' '}
                with friends so they can join.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Member</th>
                    {VENUE_CATEGORIES.map((cat) => (
                      <th
                        key={cat}
                        className="py-2.5 px-2 font-medium text-right"
                      >
                        {CATEGORY_LABELS[cat]}
                      </th>
                    ))}
                    <th className="py-2.5 px-2 font-medium text-right">
                      Budget
                    </th>
                    <th className="py-2.5 px-2 font-medium text-right">
                      Dist.
                    </th>
                    <th className="py-2.5 px-2 font-medium text-right">
                      Hours
                    </th>
                    <th className="py-2.5 pl-2 font-medium text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeGroup.members.map((member) => (
                    <tr
                      key={member.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEditMember(member)}
                          className="text-left hover:text-teal-700 dark:hover:text-teal-400 hover:underline"
                        >
                          {member.nickname}
                        </button>
                      </td>
                      {VENUE_CATEGORIES.map((cat) => (
                        <td
                          key={cat}
                          className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300"
                        >
                          {member.ratings[cat]}
                        </td>
                      ))}
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        €{member.maxBudgetEur}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {member.maxDistanceKm.toFixed(1)} km
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {member.availableFrom}–{member.availableTo}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.id)}
                          aria-label={`Remove ${member.nickname}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
