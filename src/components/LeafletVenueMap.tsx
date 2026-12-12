import L from 'leaflet';
import { useEffect, useRef } from 'react';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type CandidateVenue,
  type LatLng,
} from '../types/plansync';

interface LeafletVenueMapProps {
  origin: LatLng;
  venues: CandidateVenue[];
  selectedVenueId: string | null;
  onSelectVenue: (venue: CandidateVenue) => void;
  radiusKm?: number;
}

export function LeafletVenueMap({
  origin,
  venues,
  selectedVenueId,
  onSelectVenue,
  radiusKm,
}: LeafletVenueMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectVenue);
  onSelectRef.current = onSelectVenue;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapInstanceRef.current) return;

    const map = L.map(containerRef.current, {
      center: [origin.lat, origin.lng],
      zoom: 14,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Recenter when origin changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.setView([origin.lat, origin.lng], 14, { animate: true });
  }, [origin.lat, origin.lng]);

  // Render markers and radius circle
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    // Optional group distance circle
    if (radiusKm && radiusKm > 0) {
      L.circle([origin.lat, origin.lng], {
        radius: radiusKm * 1000,
        color: '#0f766e',
        weight: 1,
        dashArray: '4 4',
        fillColor: '#0f766e',
        fillOpacity: 0.04,
      }).addTo(layer);
    }

    // Origin indicator
    L.circleMarker([origin.lat, origin.lng], {
      radius: 6,
      color: '#ffffff',
      weight: 2,
      fillColor: '#0f766e',
      fillOpacity: 1,
    })
      .bindTooltip('Search origin', { direction: 'top' })
      .addTo(layer);

    // Venue markers
    for (const venue of venues) {
      const isSelected = venue.id === selectedVenueId;
      const color = CATEGORY_COLORS[venue.category];

      const marker = L.circleMarker([venue.lat, venue.lng], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? '#0f172a' : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `${venue.name} (${CATEGORY_LABELS[venue.category]})`,
        { direction: 'top', offset: [0, -6] }
      );

      marker.on('click', () => {
        onSelectRef.current(venue);
      });

      marker.addTo(layer);

      if (isSelected) {
        map.panTo([venue.lat, venue.lng], { animate: true });
      }
    }
  }, [venues, selectedVenueId, origin.lat, origin.lng, radiusKm]);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive venue map"
      className="w-full h-[440px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
    />
  );
}
