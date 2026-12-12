import {
  Download,
  ExternalLink,
  Flag,
  MapPin,
  Search,
  Star,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataSourceToggle } from '../components/DataSourceToggle';
import { GoogleVenueMap } from '../components/GoogleVenueMap';
import { LeafletVenueMap } from '../components/LeafletVenueMap';
import { downloadCsv, haversineKm } from '../lib/ranking';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  VENUE_CATEGORIES,
  type CandidateVenue,
  type DataSource,
  type LatLng,
  type SupportedCity,
  type Venue,
  type VenueCategory,
} from '../types/plansync';

interface DiscoverPageProps {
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
}

type SortKey = 'popularity' | 'name' | 'distance' | 'rating' | 'budget';

export function DiscoverPage({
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
}: DiscoverPageProps) {
  const [categoryFilter, setCategoryFilter] = useState<VenueCategory | 'all'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('popularity');
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(null);

  const venuesWithDistance: CandidateVenue[] = useMemo(() => {
    return venues.map((v) => ({
      ...v,
      distanceKm: Number(
        haversineKm(origin, { lat: v.lat, lng: v.lng }).toFixed(2)
      ),
    }));
  }, [venues, origin]);

  const filteredVenues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = venuesWithDistance.filter((v) => {
      if (categoryFilter !== 'all' && v.category !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !v.name.toLowerCase().includes(q) &&
        !v.address.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'distance':
          return a.distanceKm - b.distanceKm;
        case 'budget':
          return a.estimatedBudgetEur - b.estimatedBudgetEur;
        case 'rating':
          return (b.rating ?? -1) - (a.rating ?? -1);
        case 'popularity':
        default:
          return b.popularityScore - a.popularityScore;
      }
    });

    return list;
  }, [venuesWithDistance, categoryFilter, searchQuery, sortBy]);

  const selectedVenue = useMemo(() => {
    if (selectedVenueId) {
      const found = filteredVenues.find((v) => v.id === selectedVenueId);
      if (found) return found;
    }
    return filteredVenues[0] ?? null;
  }, [filteredVenues, selectedVenueId]);

  const handleExportCsv = () => {
    const headers = [
      'Name',
      'Category',
      'Data Source',
      'Address',
      'Distance (km)',
      'Est. Budget (EUR)',
      'Star Rating',
      'Review Count',
      'Popularity (0-100)',
      'Review Summary',
      'External Link',
    ];
    const rows = filteredVenues.map((v) => [
      v.name,
      CATEGORY_LABELS[v.category],
      v.source === 'demo'
        ? 'Offline Demo (Synthetic)'
        : v.source === 'osm'
        ? 'OpenStreetMap (Live)'
        : v.source === 'openreviews'
        ? v.openReviews?.originLabel || 'Open Reviews (Free)'
        : 'Google Maps (Live)',
      v.address,
      v.distanceKm.toFixed(2),
      v.estimatedBudgetEur,
      v.rating !== null ? v.rating.toFixed(1) : '',
      v.reviewCount !== null ? v.reviewCount : '',
      v.popularityScore,
      v.reviewSummary,
      v.openReviews?.webUrl || v.reviewsUri || v.googleMapsUri || '',
    ]);
    downloadCsv(`plansync-discover-${source}-${city.toLowerCase()}.csv`, headers, rows);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Discover venues
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explore candidate restaurants, cafés, nightclubs, bars, and pubs across Demo, OpenStreetMap, Google Maps, and free Open Reviews / CSV datasets.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredVenues.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export CSV ({filteredVenues.length})</span>
        </button>
      </div>

      {/* Data Source Toggle */}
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

      {/* Interactive Map + Venue Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 space-y-2.5">
          {source === 'google' ? (
            <GoogleVenueMap
              origin={origin}
              venues={filteredVenues}
              selectedVenueId={selectedVenue?.id ?? null}
              onSelectVenue={(v) => setSelectedVenueId(v.id)}
            />
          ) : (
            <LeafletVenueMap
              origin={origin}
              venues={filteredVenues}
              selectedVenueId={selectedVenue?.id ?? null}
              onSelectVenue={(v) => setSelectedVenueId(v.id)}
            />
          )}

          {/* Clean unboxed category legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 px-1">
            {VENUE_CATEGORIES.map((cat) => (
              <span key={cat} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                  aria-hidden="true"
                />
                <span>{CATEGORY_LABELS[cat]}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Venue Inspector Card */}
        <aside
          aria-label="Selected venue details"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between"
        >
          {selectedVenue ? (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-teal-700 dark:text-teal-400">
                    {CATEGORY_LABELS[selectedVenue.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedVenue.source === 'demo'
                      ? 'Synthetic Demo'
                      : selectedVenue.source === 'osm'
                      ? 'OpenStreetMap'
                      : selectedVenue.source === 'openreviews'
                      ? selectedVenue.openReviews?.originLabel || 'Open Reviews'
                      : 'Google Maps'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {selectedVenue.distanceKm.toFixed(2)} km away
                  </span>
                </div>

                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                  {selectedVenue.name}
                </h2>

                <p className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-1.5 pt-0.5">
                  <MapPin
                    className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{selectedVenue.address}</span>
                </p>
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedVenue.rating !== null ? 'Star rating' : 'OSM Richness'}
                  </p>
                  {selectedVenue.rating !== null ? (
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums inline-flex items-center gap-1">
                      <Star
                        className="w-3.5 h-3.5 fill-amber-400 text-amber-500"
                        aria-hidden="true"
                      />
                      <span>{selectedVenue.rating.toFixed(1)}</span>
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        ({selectedVenue.reviewCount?.toLocaleString() ?? 0})
                      </span>
                    </p>
                  ) : (
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {selectedVenue.popularityScore}/100
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Est. budget
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    €{selectedVenue.estimatedBudgetEur}
                    {selectedVenue.priceLevel
                      ? ` (${'€'.repeat(selectedVenue.priceLevel)})`
                      : ''}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Popularity
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {selectedVenue.popularityScore}/100
                  </p>
                </div>
              </div>

              {/* Review Summary Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Review summary
                  </h3>
                  {selectedVenue.googleReviewSummary?.disclosureText && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedVenue.googleReviewSummary.disclosureText}
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedVenue.googleReviewSummary?.text ??
                    selectedVenue.reviewSummary}
                </p>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {selectedVenue.popularityNote}
                </p>

                {selectedVenue.openingHours && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Hours: <span className="font-mono">{selectedVenue.openingHours}</span>
                  </p>
                )}

                {/* Community Open Reviews / Imported CSV Excerpts */}
                {selectedVenue.openReviews &&
                  selectedVenue.openReviews.reviews.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {selectedVenue.openReviews.originLabel}
                      </p>
                      <div className="space-y-2.5 max-h-44 overflow-y-auto pr-1">
                        {selectedVenue.openReviews.reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="pt-2 border-t border-slate-100 dark:border-slate-800/80 first:border-t-0 first:pt-0 space-y-1"
                          >
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {rev.title}
                              </span>
                              {rev.rating > 0 && (
                                <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0 tabular-nums">
                                  ★ {rev.rating.toFixed(1)}/5
                                </span>
                              )}
                            </div>
                            {rev.text && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                                {rev.text}
                              </p>
                            )}
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {[rev.author, rev.publishedDate]
                                  .filter(Boolean)
                                  .join(' · ') || 'Community reviewer'}
                              </span>
                              {rev.url && (
                                <a
                                  href={rev.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline text-teal-700 dark:text-teal-400"
                                >
                                  Source
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No venue selected
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Click any map pin or table row to inspect its rating, address, and review summary.
              </p>
            </div>
          )}

          {/* External Links & Required Platform Attributions */}
          {selectedVenue && (
            <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                {selectedVenue.source === 'openreviews' &&
                  selectedVenue.openReviews?.webUrl && (
                    <a
                      href={selectedVenue.openReviews.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 underline"
                    >
                      <span>
                        {selectedVenue.openReviews.webUrl.includes('mangrove.reviews')
                          ? 'View on Mangrove Reviews'
                          : 'View review source'}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}

                {selectedVenue.source === 'google' &&
                  (selectedVenue.googleReviewSummary?.reviewsUri ||
                    selectedVenue.reviewsUri) && (
                    <a
                      href={
                        selectedVenue.googleReviewSummary?.reviewsUri ||
                        selectedVenue.reviewsUri
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 underline"
                    >
                      <span>View Google Maps reviews</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}

                {selectedVenue.googleMapsUri &&
                  selectedVenue.googleMapsUri !== selectedVenue.reviewsUri && (
                    <a
                      href={selectedVenue.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 underline"
                    >
                      <span>Open in Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}

                {selectedVenue.website && (
                  <a
                    href={selectedVenue.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 underline"
                  >
                    <span>Website</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              {selectedVenue.googleReviewSummary?.flagContentUri && (
                <a
                  href={selectedVenue.googleReviewSummary.flagContentUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <Flag className="w-3 h-3" aria-hidden="true" />
                  <span>Report summary</span>
                </a>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Filterable & Searchable Venue Table */}
      <section
        aria-label="Candidate venues table"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Category Filter Buttons */}
          <div
            role="group"
            aria-label="Filter by category"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90"
          >
            <button
              type="button"
              aria-pressed={categoryFilter === 'all'}
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                categoryFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              All ({venuesWithDistance.length})
            </button>
            {VENUE_CATEGORIES.map((cat) => {
              const count = venuesWithDistance.filter(
                (v) => v.category === cat
              ).length;
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {CATEGORY_LABELS[cat]} ({count})
                </button>
              );
            })}
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search venues by name or address"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search venue name…"
                className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="discover-sort"
                className="text-xs text-slate-500 dark:text-slate-400"
              >
                Sort
              </label>
              <select
                id="discover-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="popularity">Popularity</option>
                <option value="distance">Nearest</option>
                <option value="rating">Star rating</option>
                <option value="budget">Lowest budget</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Venues Table */}
        {loading ? (
          <div className="space-y-2 py-4" aria-busy="true" aria-label="Loading venues">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-10 rounded-md bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : filteredVenues.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No venues match the current filters
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {source === 'google' && venues.length === 0
                ? 'Click "Use My Location" above to load live nearby venues from Google Maps.'
                : 'Clear your search query or switch category filter to see more venues.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Venue</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    Rating / Reviews
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    Distance
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    Est. Budget
                  </th>
                  <th className="py-2.5 pl-3 font-medium text-right">
                    Popularity
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredVenues.map((venue) => {
                  const isSelected = selectedVenue?.id === venue.id;
                  return (
                    <tr
                      key={venue.id}
                      onClick={() => setSelectedVenueId(venue.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedVenueId(venue.id);
                        }
                      }}
                      tabIndex={0}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50/70 dark:bg-teal-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {venue.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {venue.address}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {CATEGORY_LABELS[venue.category]}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {venue.rating !== null
                          ? `★ ${venue.rating.toFixed(1)} (${venue.reviewCount?.toLocaleString() ?? 0})`
                          : 'OSM (no stars)'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {venue.distanceKm.toFixed(2)} km
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        €{venue.estimatedBudgetEur}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {venue.popularityScore}/100
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
