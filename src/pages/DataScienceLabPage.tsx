import { Download, SlidersHorizontal, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataSourceToggle } from '../components/DataSourceToggle';
import { DEMO_MEMBER_PROFILES } from '../data/demoData';
import { runPythonAnalysis } from '../lib/api';
import {
  computeAlgorithmComparison,
  computeCategoryStats,
  downloadCsv,
  filterCandidates,
  rankByAllMethods,
} from '../lib/ranking';
import {
  CATEGORY_LABELS,
  VENUE_CATEGORIES,
  type DataSource,
  type Group,
  type LatLng,
  type NavPage,
  type PythonAnalysisResponse,
  type RankingMethod,
  type SupportedCity,
  type Venue,
} from '../types/plansync';

interface DataScienceLabPageProps {
  activeGroup: Group | null;
  source: DataSource;
  onSourceChange: (source: DataSource) => void;
  city: SupportedCity;
  onCityChange: (city: SupportedCity) => void;
  origin: LatLng;
  googleOrigin: LatLng | null;
  googleRadiusMeters: number;
  onGoogleRadiusChange: (radius: number) => void;
  onRequestGoogleLocation: () => void;
  onRefreshCurrentSource: () => void;
  venues: Venue[];
  loading: boolean;
  fetchedAt: string | null;
  error: string | null;
  geoStatusMessage: string | null;
  activeCsvFileName: string | null;
  onImportCsvFile: (file: File) => void;
  onLoadSyntheticCsv: () => void;
  onDownloadCsvTemplate: () => void;
  onClearCsv: () => void;
  darkMode: boolean;
  onNavigate: (page: NavPage) => void;
}

const METHOD_TABS: { id: RankingMethod; label: string }[] = [
  { id: 'popularity', label: 'Popularity-Based' },
  { id: 'average', label: 'Average-Preference' },
  { id: 'fairness', label: 'Fairness-Aware' },
];

export function DataScienceLabPage({
  activeGroup,
  source,
  onSourceChange,
  city,
  onCityChange,
  origin,
  googleOrigin,
  googleRadiusMeters,
  onGoogleRadiusChange,
  onRequestGoogleLocation,
  onRefreshCurrentSource,
  venues,
  loading,
  fetchedAt,
  error,
  geoStatusMessage,
  activeCsvFileName,
  onImportCsvFile,
  onLoadSyntheticCsv,
  onDownloadCsvTemplate,
  onClearCsv,
  darkMode,
  onNavigate,
}: DataScienceLabPageProps) {
  const [alpha, setAlpha] = useState(0.5);
  const [reviewWeight, setReviewWeight] = useState(0);
  const [topK, setTopK] = useState(5);
  const [enforceBudgetCap, setEnforceBudgetCap] = useState(false);
  const [selectedMethod, setSelectedMethod] =
    useState<RankingMethod>('fairness');
  const [forceDemoProfiles, setForceDemoProfiles] = useState(false);
  const [pythonReport, setPythonReport] =
    useState<PythonAnalysisResponse | null>(null);
  const [pythonLoading, setPythonLoading] = useState(false);

  const hasRealMembers = Boolean(activeGroup && activeGroup.members.length > 0);
  const usingDemoProfiles = !hasRealMembers || forceDemoProfiles;

  const activeMembers = useMemo(() => {
    if (usingDemoProfiles) return DEMO_MEMBER_PROFILES;
    return activeGroup!.members;
  }, [usingDemoProfiles, activeGroup]);

  useEffect(() => {
    let cancelled = false;
    if (venues.length === 0 || activeMembers.length === 0) {
      setPythonReport(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setPythonLoading(true);
      void runPythonAnalysis({
        venues,
        origin,
        members: activeMembers,
        alpha,
        reviewWeight,
        topK,
        enforceBudgetCap,
      })
        .then((res) => {
          if (!cancelled) setPythonReport(res);
        })
        .catch(() => {
          if (!cancelled) setPythonReport(null);
        })
        .finally(() => {
          if (!cancelled) setPythonLoading(false);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [venues, origin, activeMembers, alpha, reviewWeight, topK, enforceBudgetCap]);

  const filtered = useMemo(
    () => filterCandidates(venues, origin, activeMembers, enforceBudgetCap),
    [venues, origin, activeMembers, enforceBudgetCap]
  );

  const rankedByMethod = useMemo(
    () =>
      rankByAllMethods(filtered.candidates, activeMembers, alpha, reviewWeight),
    [filtered.candidates, activeMembers, alpha, reviewWeight]
  );

  const comparisonMetrics = useMemo(
    () => computeAlgorithmComparison(rankedByMethod, topK, alpha, reviewWeight),
    [rankedByMethod, topK, alpha, reviewWeight]
  );

  const categoryDistributionData = useMemo(() => {
    return VENUE_CATEGORIES.map((cat) => ({
      category: CATEGORY_LABELS[cat],
      total: filtered.allWithDistance.filter((v) => v.category === cat).length,
      eligible: filtered.candidates.filter((v) => v.category === cat).length,
    }));
  }, [filtered]);

  const comparisonChartData = useMemo(() => {
    return comparisonMetrics.map((m) => ({
      name:
        m.method === 'popularity'
          ? 'Popularity'
          : m.method === 'average'
          ? 'Average-Pref'
          : `Fairness (α=${alpha.toFixed(2)})`,
      'Top-K Mean': m.topKMean,
      'Top-K Minimum': m.topKMinimum,
      'Top-K Disparity': m.topKDisparity,
    }));
  }, [comparisonMetrics, alpha]);

  const top10Venues = useMemo(
    () => rankedByMethod[selectedMethod].slice(0, 10),
    [rankedByMethod, selectedMethod]
  );

  // Best-in-column indicators for non-color-only comparison clarity
  const bestMean = Math.max(...comparisonMetrics.map((m) => m.topKMean));
  const bestMin = Math.max(...comparisonMetrics.map((m) => m.topKMinimum));
  const lowestDisparity = Math.min(
    ...comparisonMetrics.map((m) => m.topKDisparity)
  );

  const chartAxisStroke = darkMode ? '#94a3b8' : '#64748b';
  const chartGridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    color: darkMode ? '#f1f5f9' : '#0f172a',
    borderRadius: '8px',
    fontSize: '12px',
  };

  const handleExportTop10Csv = () => {
    const headers = [
      'Rank',
      'Method',
      'Alpha',
      'Review Weight (Beta)',
      'Venue Name',
      'Category',
      'Data Source',
      'Star Rating',
      'Review Count',
      'Distance (km)',
      'Est. Budget (EUR)',
      'Popularity (0-100)',
      'Group Mean',
      'Group Minimum',
      'Group Disparity',
      'Final Score',
      'Member Ratings',
    ];
    const rows = top10Venues.map((v) => [
      v.rank,
      selectedMethod,
      selectedMethod === 'fairness' ? alpha.toFixed(2) : '',
      selectedMethod === 'fairness' ? reviewWeight.toFixed(2) : '',
      v.name,
      CATEGORY_LABELS[v.category],
      v.source === 'demo'
        ? 'Offline Demo (Synthetic)'
        : v.source === 'osm'
        ? 'OpenStreetMap (Live)'
        : v.source === 'openreviews'
        ? v.openReviews?.originLabel || 'Open Reviews (Free)'
        : 'Google Maps (Live)',
      v.rating !== null ? v.rating.toFixed(1) : '',
      v.reviewCount !== null ? v.reviewCount : '',
      v.distanceKm.toFixed(2),
      v.estimatedBudgetEur,
      v.popularityScore,
      v.mean.toFixed(2),
      v.minimum.toFixed(2),
      v.disparity.toFixed(2),
      v.score.toFixed(2),
      v.memberRatings.map((mr) => `${mr.nickname}: ${mr.rating}`).join(' | '),
    ]);
    downloadCsv(
      `plansync-lab-${selectedMethod}-top10-${source}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Data Science Lab
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Compare Popularity-Based, Average-Preference, and Fairness-Aware group ranking on the exact same candidate venues.
          </p>
        </div>

        {/* Profile Source Indicator & Switch */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-slate-600 dark:text-slate-400">
            Profiles:{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {usingDemoProfiles
                ? '3 Illustrative Demo Profiles'
                : `${activeGroup!.name} (${activeGroup!.members.length} members)`}
            </strong>
          </span>

          {hasRealMembers ? (
            <button
              type="button"
              onClick={() => setForceDemoProfiles((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {forceDemoProfiles ? 'Use my real group' : 'Compare with demo profiles'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create real group</span>
            </button>
          )}
        </div>
      </div>

      {/* 3-Way Data Source Toggle */}
      <DataSourceToggle
        source={source}
        onSourceChange={onSourceChange}
        city={city}
        onCityChange={onCityChange}
        googleRadiusMeters={googleRadiusMeters}
        onGoogleRadiusChange={onGoogleRadiusChange}
        googleOrigin={googleOrigin}
        onRequestGoogleLocation={onRequestGoogleLocation}
        onRefreshCurrentSource={onRefreshCurrentSource}
        loading={loading}
        venueCount={venues.length}
        fetchedAt={fetchedAt}
        error={error}
        geoStatusMessage={geoStatusMessage}
        activeCsvFileName={activeCsvFileName}
        onImportCsvFile={onImportCsvFile}
        onLoadSyntheticCsv={onLoadSyntheticCsv}
        onDownloadCsvTemplate={onDownloadCsvTemplate}
        onClearCsv={onClearCsv}
      />

      {/* Group Preference Matrix & Category Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Preference Matrix */}
        <section
          aria-labelledby="pref-matrix-heading"
          className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2
                id="pref-matrix-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                Group preference matrix
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {usingDemoProfiles
                  ? 'Synthetic demo profiles illustrating conflicting tastes (e.g., nightclub lovers vs. café seekers).'
                  : `Submitted ratings from ${activeGroup!.name} (${activeGroup!.inviteCode}).`}
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Strictest distance ≤ {filtered.constraints.strictestDistanceKm.toFixed(1)} km · Budget ≤ €
              {filtered.constraints.strictestBudgetEur}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Member</th>
                  {VENUE_CATEGORIES.map((cat) => (
                    <th key={cat} className="py-2 px-2 font-medium text-right">
                      {CATEGORY_LABELS[cat]}
                    </th>
                  ))}
                  <th className="py-2 px-2 font-medium text-right">Budget</th>
                  <th className="py-2 pl-2 font-medium text-right">Dist.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {activeMembers.map((member) => (
                  <tr key={member.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {member.nickname}
                    </td>
                    {VENUE_CATEGORIES.map((cat) => {
                      const val = member.ratings[cat];
                      return (
                        <td
                          key={cat}
                          className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                            val <= 1
                              ? 'text-red-700 dark:text-red-400 font-semibold'
                              : val >= 5
                              ? 'text-teal-700 dark:text-teal-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      €{member.maxBudgetEur}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {member.maxDistanceKm.toFixed(1)} km
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                <tr>
                  <td className="py-2 pr-3 font-semibold text-slate-700 dark:text-slate-200">
                    Mean
                  </td>
                  {VENUE_CATEGORIES.map((cat) => (
                    <td
                      key={cat}
                      className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {computeCategoryStats(activeMembers, cat).mean.toFixed(2)}
                    </td>
                  ))}
                  <td colSpan={2} className="py-2 px-2 text-right text-[11px] text-slate-500">
                    Average taste
                  </td>
                </tr>
                <tr className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 pr-3 font-semibold text-slate-700 dark:text-slate-200">
                    Min / Disp.
                  </td>
                  {VENUE_CATEGORIES.map((cat) => {
                    const st = computeCategoryStats(activeMembers, cat);
                    return (
                      <td
                        key={cat}
                        className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300"
                      >
                        {st.min} / {st.disparity}
                      </td>
                    );
                  })}
                  <td colSpan={2} className="py-2 px-2 text-right text-[11px] text-slate-500">
                    Min / Max−Min
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Category Distribution Bar Chart */}
        <section
          aria-labelledby="cat-dist-heading"
          className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between"
        >
          <div className="space-y-1">
            <h2
              id="cat-dist-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Candidate category distribution
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {filtered.candidates.length} of {filtered.allWithDistance.length} venues eligible after group constraints
              {filtered.excludedByDistance > 0
                ? ` (${filtered.excludedByDistance} outside ${filtered.constraints.strictestDistanceKm.toFixed(1)} km)`
                : ''}
              {filtered.excludedByBudget > 0
                ? ` (${filtered.excludedByBudget} over €${filtered.constraints.strictestBudgetEur})`
                : ''}
            </p>
          </div>

          <div className="h-56 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryDistributionData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartGridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: chartAxisStroke }}
                  axisLine={{ stroke: chartGridStroke }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartAxisStroke }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="total"
                  name="Total fetched"
                  fill={darkMode ? '#475569' : '#cbd5e1'}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="eligible"
                  name="Eligible candidates"
                  fill={darkMode ? '#14b8a6' : '#0f766e'}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Interactive Parameters & Constraint Controls */}
      <section
        aria-label="Algorithm parameters"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
      >
        <div className="flex items-center gap-2 mb-4">
          <SlidersHorizontal
            className="w-4 h-4 text-teal-700 dark:text-teal-400"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Ranking &amp; evaluation controls
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-start">
          {/* Alpha Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="alpha-slider"
                className="font-medium text-slate-800 dark:text-slate-200"
              >
                Fairness trade-off (α)
              </label>
              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                α = {alpha.toFixed(2)}
              </span>
            </div>
            <input
              id="alpha-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={alpha}
              onChange={(e) => setAlpha(Number(e.target.value))}
              className="w-full h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>0.0 (Least-misery)</span>
              <span>0.5</span>
              <span>1.0 (Mean)</span>
            </div>
            <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
              fair = {alpha.toFixed(2)}·mean + {(1 - alpha).toFixed(2)}·min
            </p>
          </div>

          {/* Review Rating Weight (Beta) Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="beta-slider"
                className="font-medium text-slate-800 dark:text-slate-200"
              >
                Review rating weight (β)
              </label>
              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                β = {reviewWeight.toFixed(2)}
              </span>
            </div>
            <input
              id="beta-slider"
              type="range"
              min={0}
              max={0.5}
              step={0.05}
              value={reviewWeight}
              onChange={(e) => setReviewWeight(Number(e.target.value))}
              className="w-full h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>0.00 (Group only)</span>
              <span>0.25</span>
              <span>0.50 (50% Reviews)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Blends Open Reviews / CSV / Google / Demo star ratings into Fairness-Aware score.
            </p>
          </div>

          {/* Top-K Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="topk-slider"
                className="font-medium text-slate-800 dark:text-slate-200"
              >
                Evaluation cutoff (Top-K)
              </label>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                K = {topK}
              </span>
            </div>
            <input
              id="topk-slider"
              type="range"
              min={1}
              max={10}
              step={1}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Top-1</span>
              <span>Top-5</span>
              <span>Top-10</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Metrics average across the top {Math.min(topK, filtered.candidates.length)} ranked candidates.
            </p>
          </div>

          {/* Strict Budget Filter Toggle */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Candidate filters
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Distance filtered to strictest Haversine radius (
              <span className="font-mono tabular-nums">
                ≤ {filtered.constraints.strictestDistanceKm.toFixed(1)} km
              </span>
              ).
            </p>
            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-800 dark:text-slate-200 pt-1">
              <input
                type="checkbox"
                checked={enforceBudgetCap}
                onChange={(e) => setEnforceBudgetCap(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-600"
              />
              <span>
                Strict budget cap (≤ €{filtered.constraints.strictestBudgetEur})
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* Side-by-Side Algorithm Comparison Table & Grouped Bar Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Comparison Table */}
        <section
          aria-labelledby="algo-compare-heading"
          className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-1">
            <h2
              id="algo-compare-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Algorithm comparison (Top-{topK})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Higher Mean and Minimum indicate better satisfaction; lower Disparity indicates more equitable consensus.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Approach</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">
                    Top-K Mean ↑
                  </th>
                  <th className="py-2.5 px-2.5 font-medium text-right">
                    Top-K Min ↑
                  </th>
                  <th className="py-2.5 pl-2.5 font-medium text-right">
                    Top-K Disparity ↓
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {comparisonMetrics.map((m) => (
                  <tr
                    key={m.method}
                    className={
                      selectedMethod === m.method
                        ? 'bg-teal-50/60 dark:bg-teal-950/35'
                        : ''
                    }
                  >
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={() => setSelectedMethod(m.method)}
                        className="text-left group"
                      >
                        <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-400">
                          {m.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {m.description}
                        </p>
                      </button>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums align-top">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {m.topKMean.toFixed(2)}
                      </span>
                      {m.topKCount > 0 && m.topKMean === bestMean && (
                        <span className="block text-[10px] font-sans font-medium text-teal-700 dark:text-teal-400">
                          Best
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums align-top">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {m.topKMinimum.toFixed(2)}
                      </span>
                      {m.topKCount > 0 && m.topKMinimum === bestMin && (
                        <span className="block text-[10px] font-sans font-medium text-teal-700 dark:text-teal-400">
                          Fairer
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-2.5 text-right font-mono tabular-nums align-top">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {m.topKDisparity.toFixed(2)}
                      </span>
                      {m.topKCount > 0 &&
                        m.topKDisparity === lowestDisparity && (
                          <span className="block text-[10px] font-sans font-medium text-teal-700 dark:text-teal-400">
                            Lowest gap
                          </span>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Grouped Bar Chart */}
        <section
          aria-labelledby="compare-chart-heading"
          className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between"
        >
          <div className="space-y-1">
            <h2
              id="compare-chart-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Top-{topK} metric trade-off visualization
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grouped comparison of Mean, Minimum (least-satisfied member), and Disparity (Max − Min) on a 0–5 rating scale.
            </p>
          </div>

          <div className="h-64 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonChartData}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartGridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: chartAxisStroke }}
                  axisLine={{ stroke: chartGridStroke }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 5]}
                  ticks={[0, 1, 2, 3, 4, 5]}
                  tick={{ fontSize: 11, fill: chartAxisStroke }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="Top-K Mean"
                  fill={darkMode ? '#14b8a6' : '#0f766e'}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="Top-K Minimum"
                  fill={darkMode ? '#38bdf8' : '#0369a1'}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="Top-K Disparity"
                  fill={darkMode ? '#f59e0b' : '#d97706'}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Python Data Science Engine: Alpha-Sensitivity Pareto Curve & Statistical Fairness */}
      {pythonReport && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* Alpha-Sensitivity Pareto Frontier */}
          <section
            aria-labelledby="pareto-curve-heading"
            className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="pareto-curve-heading"
                  className="text-base font-semibold text-slate-900 dark:text-slate-50"
                >
                  α-Sensitivity Pareto frontier (Top-{topK})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live sweep from α = 0.0 (least-misery) to α = 1.0 (average-preference) computed by{' '}
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {pythonReport.engine}
                  </span>
                  {pythonLoading ? ' · updating…' : ''}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  downloadCsv(
                    `plansync-python-alpha-sweep-${source}.csv`,
                    [
                      'alpha',
                      'top_k_mean',
                      'top_k_min',
                      'top_k_disparity',
                      'jains_fairness',
                      'gini_inequality',
                    ],
                    pythonReport.alphaSensitivity.map((pt) => [
                      pt.alpha.toFixed(1),
                      pt.topKMean.toFixed(2),
                      pt.topKMinimum.toFixed(2),
                      pt.topKDisparity.toFixed(2),
                      pt.jainsFairness.toFixed(3),
                      pt.giniInequality.toFixed(3),
                    ])
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export α-Sweep CSV</span>
              </button>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={pythonReport.alphaSensitivity}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chartGridStroke}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="alpha"
                    tickFormatter={(v: number) => v.toFixed(1)}
                    tick={{ fontSize: 11, fill: chartAxisStroke }}
                    axisLine={{ stroke: chartGridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 5]}
                    ticks={[0, 1, 2, 3, 4, 5]}
                    tick={{ fontSize: 11, fill: chartAxisStroke }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="topKMean"
                    name="Top-K Mean"
                    stroke={darkMode ? '#14b8a6' : '#0f766e'}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="topKMinimum"
                    name="Top-K Minimum"
                    stroke={darkMode ? '#38bdf8' : '#0369a1'}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="topKDisparity"
                    name="Top-K Disparity"
                    stroke={darkMode ? '#f59e0b' : '#d97706'}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Statistical Fairness Indices & Rank Correlation Matrix */}
          <section
            aria-labelledby="python-stats-heading"
            className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-1">
              <h2
                id="python-stats-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                Statistical fairness &amp; rank correlations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Computed server-side by <span className="font-mono">python/ranking_engine.py</span>: Jain&apos;s Fairness Index (closer to 1.0 = fairer), Gini inequality (closer to 0.0 = equal), and pairwise rank correlations.
              </p>
            </div>

            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2 font-medium">Method</th>
                      <th className="py-2 px-2 font-medium text-right">
                        Jain&apos;s Index ↑
                      </th>
                      <th className="py-2 pl-2 font-medium text-right">
                        Gini ↓
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {pythonReport.comparison.map((row) => (
                      <tr key={row.method}>
                        <td className="py-2 pr-2 font-medium text-slate-800 dark:text-slate-200">
                          {row.label}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400 font-semibold">
                          {row.jainsFairness.toFixed(3)}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.giniInequality.toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2 font-medium">Ranking Pair</th>
                      <th className="py-2 px-2 font-medium text-right">
                        Spearman ρ
                      </th>
                      <th className="py-2 pl-2 font-medium text-right">
                        Kendall τ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {pythonReport.correlations.map((c) => (
                      <tr key={c.pair}>
                        <td className="py-2 pr-2 text-slate-700 dark:text-slate-300">
                          {c.pair}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {c.spearmanRho !== null ? c.spearmanRho.toFixed(3) : '—'}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {c.kendallTau !== null ? c.kendallTau.toFixed(3) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Top-10 Ranked Venues Inspector */}
      <section
        aria-labelledby="top10-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2
              id="top10-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Top-10 ranked venues
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch algorithms to inspect how individual venue positions shift under fairness constraints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Inspect ranking method"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90"
            >
              {METHOD_TABS.map((tab) => {
                const active = selectedMethod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedMethod(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleExportTop10Csv}
              disabled={top10Venues.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Top-10 CSV</span>
            </button>
          </div>
        </div>

        {top10Venues.length === 0 ? (
          <div className="py-10 text-center space-y-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No eligible candidate venues under current filters
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {source === 'google' && venues.length === 0
                ? 'Click "Use My Location" in the Google Maps bar above to fetch live candidates.'
                : 'Relax the strict budget cap or increase member max distance limits to evaluate more venues.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Rank</th>
                  <th className="py-2.5 px-3 font-medium">Venue</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">Dist.</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">Budget</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">Pop.</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">Mean</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">Min</th>
                  <th className="py-2.5 px-2.5 font-medium text-right">Disp.</th>
                  <th className="py-2.5 pl-3 font-medium text-right">
                    Method Score
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {top10Venues.map((v) => {
                  const inTopK = v.rank <= topK;
                  return (
                    <tr
                      key={v.id}
                      className={
                        inTopK
                          ? 'bg-slate-50/60 dark:bg-slate-800/30'
                          : 'opacity-75'
                      }
                    >
                      <td className="py-3 pr-3 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        #{v.rank}
                        {inTopK && (
                          <span className="ml-1.5 font-sans text-[10px] font-medium text-teal-700 dark:text-teal-400">
                            Top-{topK}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {v.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {v.memberRatings
                            .map((mr) => `${mr.nickname.replace(' (Demo)', '')}: ${mr.rating}`)
                            .join(' · ')}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {CATEGORY_LABELS[v.category]}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {v.distanceKm.toFixed(2)} km
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        €{v.estimatedBudgetEur}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {v.popularityScore}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {v.mean.toFixed(2)}
                      </td>
                      <td
                        className={`py-3 px-2.5 text-right font-mono tabular-nums font-medium ${
                          v.minimum <= 1
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {v.minimum.toFixed(2)}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {v.disparity.toFixed(2)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                        {selectedMethod === 'popularity'
                          ? `${v.score.toFixed(0)}/100`
                          : v.score.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Methodology & Research Transparency Footer Note */}
      <section className="border-t border-slate-200 dark:border-slate-800 pt-5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="max-w-3xl">
          <strong className="font-semibold text-slate-700 dark:text-slate-300">
            Methodology &amp; transparency:
          </strong>{' '}
          PlanSync is a rule-based university research prototype powered by a live Python 3.11 analytical engine (python/ranking_engine.py) with standalone CLI (python/run_experiment.py) and Streamlit (python/streamlit_app.py) apps. Offline Demo uses 7 synthetic venues and 3 illustrative profiles by default; OpenStreetMap fetches live Overpass POIs with a 0–100 metadata richness proxy; Google Maps uses browser geolocation and Places API (New); Open Reviews uses the free Mangrove Open Reviews dataset (CC BY 4.0, no key required) plus client-side CSV upload for Kaggle or TripAdvisor exports.
        </p>
        <p className="shrink-0 font-medium text-slate-600 dark:text-slate-300">
          Data Science with Python · WS 2026/27 — Pratham, Ishan, Jharna
        </p>
      </section>
    </div>
  );
}
