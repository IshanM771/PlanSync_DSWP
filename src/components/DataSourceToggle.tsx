import {
  FileDown,
  FlaskConical,
  LocateFixed,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useRef } from 'react';
import type {
  DataSource,
  LatLng,
  SupportedCity,
} from '../types/plansync';

interface DataSourceToggleProps {
  source: DataSource;
  onSourceChange: (source: DataSource) => void;
  city: SupportedCity;
  onCityChange: (city: SupportedCity) => void;
  googleRadiusMeters: number;
  onGoogleRadiusChange: (radius: number) => void;
  googleOrigin: LatLng | null;
  onRequestGoogleLocation: () => void;
  onRefreshCurrentSource: () => void;
  loading: boolean;
  venueCount: number;
  fetchedAt: string | null;
  error: string | null;
  geoStatusMessage: string | null;
  activeCsvFileName: string | null;
  onImportCsvFile: (file: File) => void;
  onLoadSyntheticCsv: () => void;
  onDownloadCsvTemplate: () => void;
  onClearCsv: () => void;
}

const SOURCE_OPTIONS: {
  id: DataSource;
  label: string;
  sublabel: string;
}[] = [
  { id: 'demo', label: 'Offline Demo', sublabel: 'Synthetic' },
  { id: 'osm', label: 'OpenStreetMap', sublabel: 'Live · No Key' },
  { id: 'google', label: 'Google Maps', sublabel: 'Live Location' },
  { id: 'openreviews', label: 'Open Reviews', sublabel: 'Free · CSV' },
];

export function DataSourceToggle({
  source,
  onSourceChange,
  city,
  onCityChange,
  googleRadiusMeters,
  onGoogleRadiusChange,
  googleOrigin,
  onRequestGoogleLocation,
  onRefreshCurrentSource,
  loading,
  venueCount,
  fetchedAt,
  error,
  geoStatusMessage,
  activeCsvFileName,
  onImportCsvFile,
  onLoadSyntheticCsv,
  onDownloadCsvTemplate,
  onClearCsv,
}: DataSourceToggleProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <section
      aria-label="Venue data source controls"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Horizontal Data Source Toggle */}
        <div
          role="group"
          aria-label="Choose data source"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
        >
          {SOURCE_OPTIONS.map((opt) => {
            const active = source === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSourceChange(opt.id)}
                className={`px-3 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`text-[11px] font-normal ${
                    active
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {opt.sublabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Source-Specific Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {source !== 'google' ? (
            <div className="flex items-center gap-2">
              <label
                htmlFor="source-city-select"
                className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
              >
                City
              </label>
              <select
                id="source-city-select"
                value={city}
                onChange={(e) => onCityChange(e.target.value as SupportedCity)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Magdeburg">Magdeburg</option>
                <option value="Berlin">Berlin</option>
              </select>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="google-radius-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  Radius
                </label>
                <select
                  id="google-radius-select"
                  value={googleRadiusMeters}
                  onChange={(e) => onGoogleRadiusChange(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                >
                  <option value={800}>800 m</option>
                  <option value={1500}>1,500 m</option>
                  <option value={2500}>2,500 m</option>
                  <option value={4000}>4,000 m</option>
                  <option value={5000}>5,000 m</option>
                </select>
              </div>
              <button
                type="button"
                onClick={onRequestGoogleLocation}
                disabled={loading}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{loading ? 'Searching…' : 'Use My Location'}</span>
              </button>
            </>
          )}

          {source === 'osm' && (
            <button
              type="button"
              onClick={onRefreshCurrentSource}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{loading ? 'Fetching OSM…' : 'Reload Overpass'}</span>
            </button>
          )}

          {source === 'openreviews' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                aria-label="Import venue reviews CSV file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportCsvFile(file);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={onLoadSyntheticCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Load Test CSV (20)</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCsvTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Sample CSV</span>
              </button>
              {activeCsvFileName ? (
                <button
                  type="button"
                  onClick={onClearCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Use Live Mangrove</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRefreshCurrentSource}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{loading ? 'Fetching…' : 'Reload Mangrove'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Transparency Provenance Line (Unboxed clean metadata) */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {source === 'demo'
              ? 'Synthetic Demo Dataset'
              : source === 'osm'
              ? 'Live OpenStreetMap Data (Overpass API)'
              : source === 'openreviews'
              ? activeCsvFileName
                ? `Imported Reviews CSV (${activeCsvFileName})`
                : 'Live Mangrove Open Reviews (CC BY 4.0 · Free, No Key)'
              : 'Live Google Maps Data (Places API New)'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {source === 'demo'
              ? `7 curated synthetic venues in ${city} illustrating popularity vs. fairness trade-offs`
              : source === 'osm'
              ? `Real POIs in ${city} scored 0–100 by OSM metadata richness (no star ratings)`
              : source === 'openreviews'
              ? activeCsvFileName
                ? 'Free client-side dataset (TripAdvisor / Kaggle / custom CSV) ready for β review-weight comparison'
                : `Free open-license community ratings & opinions in ${city} — or import any TripAdvisor/Kaggle CSV`
              : googleOrigin
              ? `Live venues within ${googleRadiusMeters.toLocaleString()} m of ${googleOrigin.lat.toFixed(4)}, ${googleOrigin.lng.toFixed(4)}`
              : `Click "Use My Location" or search near ${city} center via Google Places API (New)`}
          </span>
        </div>

        <div className="flex items-center gap-2 tabular-nums text-slate-500 dark:text-slate-400">
          <span>{venueCount} venues loaded</span>
          {fetchedAt && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Updated {new Date(fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </>
          )}
        </div>
      </div>

      {geoStatusMessage && source === 'google' && (
        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
          {geoStatusMessage}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="text-xs text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          {(source === 'google' || source === 'openreviews') && (
            <button
              type="button"
              onClick={onRefreshCurrentSource}
              className="underline font-semibold whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}
    </section>
  );
}
