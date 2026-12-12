import { Menu } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { CITY_CENTERS, getDemoVenuesForCity } from './data/demoData';
import {
  fetchGoogleNearbyVenues,
  fetchOpenReviewVenues,
  fetchOsmVenues,
  getGroup,
} from './lib/api';
import {
  buildSyntheticReviewsCsv,
  downloadTripAdvisorCsvTemplate,
  getSyntheticCsvFileName,
  parseVenuesCsv,
} from './lib/csvImport';
import { DataScienceLabPage } from './pages/DataScienceLabPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { HomePage } from './pages/HomePage';
import { MyGroupPage } from './pages/MyGroupPage';
import type {
  DataSource,
  Group,
  LatLng,
  NavPage,
  SupportedCity,
  Venue,
} from './types/plansync';

const STORAGE_GROUP_KEY = 'plansync_active_invite_code';
const STORAGE_THEME_KEY = 'plansync_theme';

const PAGE_TITLES: Record<NavPage, string> = {
  home: 'Home',
  group: 'My Group',
  discover: 'Discover',
  lab: 'Data Science Lab',
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Light / Dark Mode state synced with <html class="dark">
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  // Google Maps Demo Key Quota Banner State (persists across child unmounts)
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Active Group State
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [selectedCity, setSelectedCity] = useState<SupportedCity>('Magdeburg');

  // Hydrate previously joined group on initial load
  useEffect(() => {
    try {
      const savedCode = localStorage.getItem(STORAGE_GROUP_KEY);
      if (!savedCode) return;
      void getGroup(savedCode)
        .then((group) => {
          setActiveGroup(group);
          setSelectedCity(group.city);
        })
        .catch(() => {
          localStorage.removeItem(STORAGE_GROUP_KEY);
        });
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleGroupActivated = useCallback((group: Group) => {
    setActiveGroup(group);
    setSelectedCity(group.city);
    try {
      localStorage.setItem(STORAGE_GROUP_KEY, group.inviteCode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleLeaveGroup = useCallback(() => {
    setActiveGroup(null);
    try {
      localStorage.removeItem(STORAGE_GROUP_KEY);
    } catch {
      // Ignore storage errors
    }
    setActivePage('home');
  }, []);

  // Shared Multi-Source State (Synchronized between Discover & Data Science Lab)
  const [dataSource, setDataSource] = useState<DataSource>('demo');
  const [osmVenuesByCity, setOsmVenuesByCity] = useState<
    Partial<Record<SupportedCity, { venues: Venue[]; fetchedAt: string }>>
  >({});
  const [openReviewsByCity, setOpenReviewsByCity] = useState<
    Partial<Record<SupportedCity, { venues: Venue[]; fetchedAt: string }>>
  >({});
  const [uploadedCsv, setUploadedCsv] = useState<{
    fileName: string;
    venues: Venue[];
    fetchedAt: string;
    isSynthetic?: boolean;
  } | null>(null);
  const [googleVenues, setGoogleVenues] = useState<Venue[]>([]);
  const [googleFetchedAt, setGoogleFetchedAt] = useState<string | null>(null);
  const [googleOrigin, setGoogleOrigin] = useState<LatLng | null>(null);
  const [googleRadiusMeters, setGoogleRadiusMeters] = useState<number>(2000);
  const [geoStatusMessage, setGeoStatusMessage] = useState<string | null>(null);

  const [loadingSource, setLoadingSource] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  // Latch refs to prevent duplicate or automatic retry loops
  const lastGoogleKeyRef = useRef<string | null>(null);

  const loadOsmForCity = useCallback(async (city: SupportedCity) => {
    setLoadingSource(true);
    setSourceError(null);
    try {
      const res = await fetchOsmVenues(city);
      setOsmVenuesByCity((prev) => ({
        ...prev,
        [city]: { venues: res.venues, fetchedAt: res.fetchedAt },
      }));
    } catch (err) {
      setSourceError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch OpenStreetMap venues.'
      );
    } finally {
      setLoadingSource(false);
    }
  }, []);

  const loadOpenReviewsForCity = useCallback(async (city: SupportedCity) => {
    setLoadingSource(true);
    setSourceError(null);
    try {
      const res = await fetchOpenReviewVenues(city);
      setOpenReviewsByCity((prev) => ({
        ...prev,
        [city]: { venues: res.venues, fetchedAt: res.fetchedAt },
      }));
    } catch (err) {
      setSourceError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch Mangrove Open Reviews.'
      );
    } finally {
      setLoadingSource(false);
    }
  }, []);

  const handleImportCsvFile = useCallback(
    async (file: File) => {
      setSourceError(null);
      try {
        const text = await file.text();
        const { venues } = parseVenuesCsv(text, selectedCity, file.name);
        setUploadedCsv({
          fileName: file.name,
          venues,
          fetchedAt: new Date().toISOString(),
        });
        setDataSource('openreviews');
      } catch (err) {
        setSourceError(
          err instanceof Error
            ? err.message
            : 'Unable to parse the uploaded CSV file.'
        );
      }
    },
    [selectedCity]
  );

  const handleClearCsv = useCallback(() => {
    setUploadedCsv(null);
    setSourceError(null);
    if (!openReviewsByCity[selectedCity]) {
      void loadOpenReviewsForCity(selectedCity);
    }
  }, [openReviewsByCity, selectedCity, loadOpenReviewsForCity]);

  const handleLoadSyntheticCsvForCity = useCallback((city: SupportedCity) => {
    setSourceError(null);
    const fileName = getSyntheticCsvFileName(city);
    const csvText = buildSyntheticReviewsCsv(city);
    const { venues } = parseVenuesCsv(csvText, city, fileName);
    setUploadedCsv({
      fileName,
      venues,
      fetchedAt: new Date().toISOString(),
      isSynthetic: true,
    });
    setDataSource('openreviews');
  }, []);

  const handleLoadSyntheticCsv = useCallback(() => {
    handleLoadSyntheticCsvForCity(selectedCity);
  }, [handleLoadSyntheticCsvForCity, selectedCity]);

  const handleDownloadCsvTemplate = useCallback(() => {
    downloadTripAdvisorCsvTemplate(selectedCity);
  }, [selectedCity]);

  const loadGoogleNearby = useCallback(
    async (coords: LatLng, radiusMeters: number, force = false) => {
      const key = `${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}:${radiusMeters}`;
      if (!force && lastGoogleKeyRef.current === key) {
        return;
      }
      lastGoogleKeyRef.current = key;
      setLoadingSource(true);
      setSourceError(null);
      try {
        const res = await fetchGoogleNearbyVenues(
          coords.lat,
          coords.lng,
          radiusMeters
        );
        setGoogleVenues(res.venues);
        setGoogleFetchedAt(res.fetchedAt);
        setGoogleOrigin(res.origin);
      } catch (err) {
        setSourceError(
          err instanceof Error
            ? err.message
            : 'Unable to load nearby venues from Google Places API.'
        );
      } finally {
        setLoadingSource(false);
      }
    },
    []
  );

  const requestGoogleLocationAndSearch = useCallback(
    (radiusOverride?: number) => {
      const radiusToUse = radiusOverride ?? googleRadiusMeters;
      setSourceError(null);

      if (!navigator.geolocation) {
        const fallback = CITY_CENTERS[selectedCity];
        setGeoStatusMessage(
          `Browser geolocation is unavailable. Searching around ${selectedCity} center instead.`
        );
        setGoogleOrigin(fallback);
        void loadGoogleNearby(fallback, radiusToUse, true);
        return;
      }

      setGeoStatusMessage('Requesting your current location from the browser…');
      setLoadingSource(true);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setGeoStatusMessage(
            `Centered on your live browser coordinates (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}).`
          );
          setGoogleOrigin(coords);
          void loadGoogleNearby(coords, radiusToUse, true);
        },
        () => {
          const fallback = CITY_CENTERS[selectedCity];
          setGeoStatusMessage(
            `Location permission was declined or unavailable. Using ${selectedCity} city center (${fallback.lat.toFixed(4)}, ${fallback.lng.toFixed(4)}) as fallback.`
          );
          setGoogleOrigin(fallback);
          void loadGoogleNearby(fallback, radiusToUse, true);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    },
    [googleRadiusMeters, selectedCity, loadGoogleNearby]
  );

  const handleSourceChange = useCallback(
    (next: DataSource) => {
      setDataSource(next);
      setSourceError(null);
      if (next === 'osm' && !osmVenuesByCity[selectedCity]) {
        void loadOsmForCity(selectedCity);
      }
      if (
        next === 'openreviews' &&
        !uploadedCsv &&
        !openReviewsByCity[selectedCity]
      ) {
        void loadOpenReviewsForCity(selectedCity);
      }
      if (next === 'google' && googleVenues.length === 0) {
        requestGoogleLocationAndSearch();
      }
    },
    [
      osmVenuesByCity,
      openReviewsByCity,
      uploadedCsv,
      selectedCity,
      loadOsmForCity,
      loadOpenReviewsForCity,
      googleVenues.length,
      requestGoogleLocationAndSearch,
    ]
  );

  const handleCityChange = useCallback(
    (nextCity: SupportedCity) => {
      setSelectedCity(nextCity);
      setSourceError(null);
      if (dataSource === 'osm' && !osmVenuesByCity[nextCity]) {
        void loadOsmForCity(nextCity);
      }
      if (dataSource === 'openreviews') {
        if (uploadedCsv?.isSynthetic) {
          handleLoadSyntheticCsvForCity(nextCity);
        } else if (!uploadedCsv && !openReviewsByCity[nextCity]) {
          void loadOpenReviewsForCity(nextCity);
        }
      }
    },
    [
      dataSource,
      osmVenuesByCity,
      openReviewsByCity,
      uploadedCsv,
      loadOsmForCity,
      loadOpenReviewsForCity,
      handleLoadSyntheticCsvForCity,
    ]
  );

  const handleGoogleRadiusChange = useCallback(
    (nextRadius: number) => {
      setGoogleRadiusMeters(nextRadius);
      if (dataSource === 'google') {
        const targetOrigin = googleOrigin ?? CITY_CENTERS[selectedCity];
        void loadGoogleNearby(targetOrigin, nextRadius, true);
      }
    },
    [dataSource, googleOrigin, selectedCity, loadGoogleNearby]
  );

  const handleRefreshCurrentSource = useCallback(() => {
    if (dataSource === 'osm') {
      void loadOsmForCity(selectedCity);
    } else if (dataSource === 'openreviews') {
      setUploadedCsv(null);
      void loadOpenReviewsForCity(selectedCity);
    } else if (dataSource === 'google') {
      const targetOrigin = googleOrigin ?? CITY_CENTERS[selectedCity];
      void loadGoogleNearby(targetOrigin, googleRadiusMeters, true);
    }
  }, [
    dataSource,
    selectedCity,
    googleOrigin,
    googleRadiusMeters,
    loadOsmForCity,
    loadOpenReviewsForCity,
    loadGoogleNearby,
  ]);

  // Active venues & origin based on selected data source
  const activeVenues: Venue[] = useMemo(() => {
    if (dataSource === 'demo') return getDemoVenuesForCity(selectedCity);
    if (dataSource === 'osm') return osmVenuesByCity[selectedCity]?.venues ?? [];
    if (dataSource === 'openreviews') {
      if (uploadedCsv) return uploadedCsv.venues;
      return openReviewsByCity[selectedCity]?.venues ?? [];
    }
    return googleVenues;
  }, [
    dataSource,
    selectedCity,
    osmVenuesByCity,
    openReviewsByCity,
    uploadedCsv,
    googleVenues,
  ]);

  const activeOrigin: LatLng = useMemo(() => {
    if (dataSource === 'google' && googleOrigin) return googleOrigin;
    return CITY_CENTERS[selectedCity];
  }, [dataSource, googleOrigin, selectedCity]);

  const activeFetchedAt: string | null = useMemo(() => {
    if (dataSource === 'osm') {
      return osmVenuesByCity[selectedCity]?.fetchedAt ?? null;
    }
    if (dataSource === 'openreviews') {
      if (uploadedCsv) return uploadedCsv.fetchedAt;
      return openReviewsByCity[selectedCity]?.fetchedAt ?? null;
    }
    if (dataSource === 'google') return googleFetchedAt;
    return null;
  }, [
    dataSource,
    osmVenuesByCity,
    openReviewsByCity,
    uploadedCsv,
    selectedCity,
    googleFetchedAt,
  ]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Skip to main content link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-700 focus:text-white focus:text-sm"
      >
        Skip to main content
      </a>

      {/* Required Non-Intrusive Google Maps Quota Banner (Case A Demo Key) */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Sidebar Navigation */}
        <Sidebar
          activePage={activePage}
          onNavigate={setActivePage}
          activeGroup={activeGroup}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Compact Top Header Bar */}
          <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>

              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-2 text-xs sm:text-sm truncate"
              >
                <span className="font-semibold text-slate-900 dark:text-slate-100 lg:hidden">
                  PlanSync
                </span>
                <span
                  className="text-slate-300 dark:text-slate-600 lg:hidden"
                  aria-hidden="true"
                >
                  /
                </span>
                <span className="text-slate-500 dark:text-slate-400 hidden lg:inline">
                  PlanSync
                </span>
                <span
                  className="text-slate-300 dark:text-slate-600 hidden lg:inline"
                  aria-hidden="true"
                >
                  /
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {PAGE_TITLES[activePage]}
                </span>
              </nav>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {activePage !== 'lab' ? (
                <button
                  type="button"
                  onClick={() => setActivePage('lab')}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Open Lab
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActivePage('discover')}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  View Map
                </button>
              )}
            </div>
          </header>

          {/* Active Page View */}
          <main
            id="main-content"
            className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
          >
            {activePage === 'home' && (
              <HomePage
                activeGroup={activeGroup}
                onGroupActivated={handleGroupActivated}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'group' && (
              <MyGroupPage
                activeGroup={activeGroup}
                onGroupUpdated={handleGroupActivated}
                onLeaveGroup={handleLeaveGroup}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'discover' && (
              <DiscoverPage
                source={dataSource}
                onSourceChange={handleSourceChange}
                city={selectedCity}
                onCityChange={handleCityChange}
                origin={activeOrigin}
                googleOrigin={googleOrigin}
                googleRadiusMeters={googleRadiusMeters}
                onGoogleRadiusChange={handleGoogleRadiusChange}
                onRequestGoogleLocation={() => requestGoogleLocationAndSearch()}
                onRefreshCurrentSource={handleRefreshCurrentSource}
                venues={activeVenues}
                loading={loadingSource}
                fetchedAt={activeFetchedAt}
                error={sourceError}
                geoStatusMessage={geoStatusMessage}
                activeCsvFileName={uploadedCsv?.fileName ?? null}
                onImportCsvFile={(file) => void handleImportCsvFile(file)}
                onLoadSyntheticCsv={handleLoadSyntheticCsv}
                onDownloadCsvTemplate={handleDownloadCsvTemplate}
                onClearCsv={handleClearCsv}
              />
            )}

            {activePage === 'lab' && (
              <DataScienceLabPage
                activeGroup={activeGroup}
                source={dataSource}
                onSourceChange={handleSourceChange}
                city={selectedCity}
                onCityChange={handleCityChange}
                origin={activeOrigin}
                googleOrigin={googleOrigin}
                googleRadiusMeters={googleRadiusMeters}
                onGoogleRadiusChange={handleGoogleRadiusChange}
                onRequestGoogleLocation={() => requestGoogleLocationAndSearch()}
                onRefreshCurrentSource={handleRefreshCurrentSource}
                venues={activeVenues}
                loading={loadingSource}
                fetchedAt={activeFetchedAt}
                error={sourceError}
                geoStatusMessage={geoStatusMessage}
                activeCsvFileName={uploadedCsv?.fileName ?? null}
                onImportCsvFile={(file) => void handleImportCsvFile(file)}
                onLoadSyntheticCsv={handleLoadSyntheticCsv}
                onDownloadCsvTemplate={handleDownloadCsvTemplate}
                onClearCsv={handleClearCsv}
                darkMode={darkMode}
                onNavigate={setActivePage}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
