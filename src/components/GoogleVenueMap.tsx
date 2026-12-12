import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { useEffect } from 'react';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type CandidateVenue,
  type LatLng,
} from '../types/plansync';

interface GoogleVenueMapProps {
  origin: LatLng;
  venues: CandidateVenue[];
  selectedVenueId: string | null;
  onSelectVenue: (venue: CandidateVenue) => void;
}

function MapCameraSync({
  originLat,
  originLng,
  selectedLat,
  selectedLng,
}: {
  originLat: number;
  originLng: number;
  selectedLat: number | null;
  selectedLng: number | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (selectedLat !== null && selectedLng !== null) {
      map.panTo({ lat: selectedLat, lng: selectedLng });
    } else {
      map.panTo({ lat: originLat, lng: originLng });
    }
  }, [map, originLat, originLng, selectedLat, selectedLng]);

  return null;
}

function VenueMarker({
  venue,
  isSelected,
  onSelect,
}: {
  venue: CandidateVenue;
  isSelected: boolean;
  onSelect: (venue: CandidateVenue) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const color = CATEGORY_COLORS[venue.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: venue.lat, lng: venue.lng }}
        title={venue.name}
        zIndex={isSelected ? 100 : 10}
        onClick={() => onSelect(venue)}
      >
        <Pin
          background={color}
          borderColor={isSelected ? '#0f172a' : '#ffffff'}
          glyphColor="#ffffff"
          scale={isSelected ? 1.25 : 1.0}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => {
            // Keep venue selected in inspector while closing map info bubble if desired
          }}
        >
          <div className="p-1 text-slate-900 space-y-1">
            <p className="text-xs font-semibold leading-snug">{venue.name}</p>
            <p className="text-[11px] text-slate-600">
              {CATEGORY_LABELS[venue.category]} · {venue.distanceKm.toFixed(2)} km
              {venue.rating !== null ? ` · ★ ${venue.rating.toFixed(1)}` : ''}
            </p>
            {venue.reviewsUri && (
              <a
                href={venue.reviewsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-[11px] font-medium text-teal-700 underline"
              >
                Read reviews on Google Maps
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function GoogleVenueMap({
  origin,
  venues,
  selectedVenueId,
  onSelectVenue,
}: GoogleVenueMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="w-full h-[440px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Google Maps API key unavailable
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
          Switch to Offline Demo or OpenStreetMap above to inspect venues on the interactive map without a Google Maps key.
        </p>
      </div>
    );
  }

  const selectedVenue = venues.find((v) => v.id === selectedVenueId) || null;

  return (
    <div className="w-full h-[440px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
      <APIProvider apiKey={apiKey} language="en" libraries={['marker']}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={origin}
          defaultZoom={14}
          gestureHandling="cooperative"
          mapTypeControl={false}
          streetViewControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          <MapCameraSync
            originLat={origin.lat}
            originLng={origin.lng}
            selectedLat={selectedVenue ? selectedVenue.lat : null}
            selectedLng={selectedVenue ? selectedVenue.lng : null}
          />

          {/* Search Origin Marker */}
          <AdvancedMarker position={origin} title="Active search origin" zIndex={5}>
            <div className="w-4 h-4 rounded-full bg-teal-600 border-2 border-white shadow-md" />
          </AdvancedMarker>

          {/* Venue Markers */}
          {venues.map((venue) => (
            <VenueMarker
              key={venue.id}
              venue={venue}
              isSelected={venue.id === selectedVenueId}
              onSelect={onSelectVenue}
            />
          ))}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
