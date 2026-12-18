import {
  AdvancedMarker,
  InfoWindow,
  Map,
  Pin,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Complaint,
  ComplaintCategory,
  ComplaintStatus,
  PublicIssuePoint,
} from '../types/civix';

const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 };
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const HAS_MAPS_KEY = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim());

const STATUS_PIN_COLORS: Record<
  ComplaintStatus,
  { bg: string; glyph: string; border: string }
> = {
  Registered: { bg: '#64748b', glyph: '#ffffff', border: '#475569' },
  'Under Review': { bg: '#7c3aed', glyph: '#ffffff', border: '#5b21b6' },
  'In Progress': { bg: '#2563eb', glyph: '#ffffff', border: '#1d4ed8' },
  'Evidence Uploaded': { bg: '#0891b2', glyph: '#ffffff', border: '#0e7490' },
  Escalated: { bg: '#dc2626', glyph: '#ffffff', border: '#991b1b' },
  'Info Requested': { bg: '#d97706', glyph: '#ffffff', border: '#b45309' },
  Resolved: { bg: '#059669', glyph: '#ffffff', border: '#047857' },
  Rejected: { bg: '#6b7280', glyph: '#ffffff', border: '#4b5563' },
};

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('Quota')
  );
}

export interface PickedLocation {
  latitude: number | null;
  longitude: number | null;
  placeId?: string;
  address?: string;
}

interface ComplaintLocationPickerProps {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
}

interface PlaceLike {
  id?: string;
  formattedAddress?: string;
  location?: { lat: () => number; lng: () => number };
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface PlacePredictionLike {
  placeId?: string;
  mainText?: { text?: string };
  secondaryText?: { text?: string };
  text?: { text?: string };
  toPlace: () => PlaceLike;
}

interface AutocompleteSuggestionLike {
  placePrediction?: PlacePredictionLike;
}

interface SuggestionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  raw: AutocompleteSuggestionLike;
}

function LocationPickerInner({ value, onChange }: ComplaintLocationPickerProps) {
  const placesLib = useMapsLibrary('places');
  const [queryText, setQueryText] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(
    value.latitude !== null && value.longitude !== null
      ? { lat: value.latitude, lng: value.longitude }
      : DEFAULT_CENTER
  );

  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const debounceTimerRef = useRef<number | null>(null);

  const hasPin =
    typeof value.latitude === 'number' &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (!placesLib || trimmed.length < 3) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    if (trimmed === lastFetchedKeyRef.current) return;

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(async () => {
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
      setSearching(true);
      setGeoMessage(null);
      lastFetchedKeyRef.current = trimmed;
      try {
        const res = (await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current as never,
        })) as { suggestions?: AutocompleteSuggestionLike[] };
        const items: SuggestionItem[] = (res.suggestions || [])
          .filter((s: AutocompleteSuggestionLike) => Boolean(s.placePrediction))
          .slice(0, 5)
          .map((s: AutocompleteSuggestionLike, idx: number) => ({
            id: s.placePrediction?.placeId || `sug-${idx}`,
            mainText: s.placePrediction?.mainText?.text || s.placePrediction?.text?.text || '',
            secondaryText: s.placePrediction?.secondaryText?.text || '',
            raw: s,
          }));
        setSuggestions(items);
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
        setGeoMessage('Place search is temporarily unavailable. You can click directly on the map.');
      } finally {
        setSearching(false);
      }
    }, 380);

    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [queryText, placesLib]);

  const handleSelectSuggestion = useCallback(
    async (item: SuggestionItem) => {
      const prediction = item.raw.placePrediction;
      if (!prediction) return;
      setSuggestions([]);
      setQueryText(item.mainText);
      lastFetchedKeyRef.current = item.mainText;
      setGeoMessage(null);
      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['location', 'formattedAddress', 'id'],
        });
        sessionTokenRef.current = null;
        if (place.location) {
          const lat = place.location.lat();
          const lng = place.location.lng();
          setMapCenter({ lat, lng });
          onChange({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lng.toFixed(6)),
            placeId: place.id || undefined,
            address: place.formattedAddress || `${item.mainText}${item.secondaryText ? `, ${item.secondaryText}` : ''}`,
          });
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setGeoMessage('Could not load details for that place. Click the map to drop a pin.');
      }
    },
    [onChange]
  );

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGeoMessage('GPS is not supported by this browser.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setMapCenter({ lat, lng });
        onChange({ latitude: lat, longitude: lng });
        setLocating(false);
      },
      () => {
        setGeoMessage('Location permission denied. You can click the map to pin the issue.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search
            className="w-3.5 h-3.5 text-[#736c8c] dark:text-[#a8a0c2] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search street, landmark, or area..."
            className="w-full h-[36px] pl-8 pr-3 rounded-lg bg-[#f9f7fc] dark:bg-[#231f3b] border border-[#ddd6ee] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#7a7394] dark:placeholder:text-[#9890b3] focus:outline-none focus:border-[#5b32b8]"
          />
          {suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-[40px] z-40 rounded-lg bg-white dark:bg-[#1e1a33] border border-[#ddd6ee] dark:border-[#39335c] shadow-lg overflow-hidden">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handleSelectSuggestion(s)}
                  className="w-full text-left px-3 py-2 hover:bg-[#f4f1fa] dark:hover:bg-[#2b2548] border-b last:border-b-0 border-[#efebf7] dark:border-[#2f294d] cursor-pointer"
                >
                  <p className="text-[12.5px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                    {s.mainText}
                  </p>
                  {s.secondaryText && (
                    <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2] truncate">
                      {s.secondaryText}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
          {searching && (
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10.5px] text-[#736c8c] dark:text-[#a8a0c2]">
              ...
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="h-[36px] px-3 rounded-lg bg-[#f2eefb] dark:bg-[#2c254d] hover:bg-[#e8e1f8] dark:hover:bg-[#382f60] border border-[#dcd4f0] dark:border-[#41386e] text-[12px] font-medium text-[#4a269c] dark:text-[#d8caff] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5" strokeWidth={1.75} />
          {locating ? 'Locating...' : 'Use My GPS'}
        </button>

        {hasPin && (
          <button
            type="button"
            onClick={() => onChange({ latitude: null, longitude: null })}
            title="Clear map pin"
            className="h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#231f3b] border border-[#ddd6ee] dark:border-[#39335c] text-[#6d6687] dark:text-[#a8a0c2] hover:text-rose-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {geoMessage && (
        <p className="text-[11.5px] text-amber-800 dark:text-amber-300">{geoMessage}</p>
      )}

      <div className="h-[220px] w-full rounded-lg overflow-hidden border border-[#ddd6ee] dark:border-[#39335c]">
        <Map
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          defaultCenter={mapCenter}
          defaultZoom={hasPin ? 15 : 12}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          onClick={(ev) => {
            const ll = ev.detail.latLng;
            if (!ll) return;
            onChange({
              latitude: Number(ll.lat.toFixed(6)),
              longitude: Number(ll.lng.toFixed(6)),
            });
          }}
        >
          {hasPin && (
            <AdvancedMarker position={{ lat: value.latitude!, lng: value.longitude! }}>
              <Pin background="#5b32b8" glyphColor="#ffffff" borderColor="#3b1d85" />
            </AdvancedMarker>
          )}
        </Map>
      </div>

      <div className="flex items-center justify-between text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2]">
        <span className="inline-flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
          {hasPin
            ? `Pinned: ${value.latitude!.toFixed(5)}, ${value.longitude!.toFixed(5)}`
            : 'Click the map, search a place, or use GPS to pin exact location (optional).'}
        </span>
      </div>
    </div>
  );
}

export function ComplaintLocationPicker(props: ComplaintLocationPickerProps) {
  if (!HAS_MAPS_KEY) {
    return (
      <div className="rounded-lg border border-dashed border-[#d8d0ec] dark:border-[#39335c] bg-[#f8f5fc] dark:bg-[#211d36] p-3 text-[12px] text-[#645d7d] dark:text-[#a8a0c2]">
        Interactive map is unavailable because the Google Maps key is not configured.
      </div>
    );
  }
  return <LocationPickerInner {...props} />;
}

export function ComplaintsOverviewMap({
  complaints,
  onOpenComplaint,
  title = 'Complaints Map Overview',
  embedded = false,
}: {
  complaints: Complaint[];
  onOpenComplaint: (id: string) => void;
  title?: string;
  embedded?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const pinned = useMemo(
    () =>
      complaints.filter(
        (c) =>
          typeof c.latitude === 'number' &&
          Number.isFinite(c.latitude) &&
          typeof c.longitude === 'number' &&
          Number.isFinite(c.longitude)
      ),
    [complaints]
  );

  const center = useMemo(() => {
    if (pinned.length === 0) return DEFAULT_CENTER;
    const avgLat = pinned.reduce((sum, c) => sum + (c.latitude || 0), 0) / pinned.length;
    const avgLng = pinned.reduce((sum, c) => sum + (c.longitude || 0), 0) / pinned.length;
    return { lat: avgLat, lng: avgLng };
  }, [pinned]);

  const selected = useMemo(
    () => pinned.find((c) => c.id === selectedId) || null,
    [pinned, selectedId]
  );

  const Wrapper = embedded ? 'div' : 'section';
  return (
    <Wrapper className={embedded ? '' : 'civix-card rounded-xl p-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-[17px] h-[17px] text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
          <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            {title}
          </h2>
        </div>
        <span className="text-[11.5px] font-medium text-[#645d7d] dark:text-[#a8a0c2] tabular-nums">
          {pinned.length} geotagged {pinned.length === 1 ? 'complaint' : 'complaints'}
        </span>
      </div>

      {!HAS_MAPS_KEY ? (
        <div className="h-[220px] rounded-lg border border-dashed border-[#d8d0ec] dark:border-[#39335c] bg-[#f8f5fc] dark:bg-[#211d36] flex items-center justify-center text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] px-4 text-center">
          Google Maps key is not configured for this environment.
        </div>
      ) : pinned.length === 0 ? (
        <div className="h-[220px] rounded-lg border border-dashed border-[#d8d0ec] dark:border-[#39335c] bg-[#f8f5fc] dark:bg-[#211d36] flex flex-col items-center justify-center text-center px-4">
          <MapPin className="w-6 h-6 text-[#9e94bd] dark:text-[#7c73a0] mb-1.5" strokeWidth={1.75} />
          <p className="text-[13px] font-medium text-[#2d2549] dark:text-[#dcd6ef]">
            No geotagged complaints yet.
          </p>
          <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2] mt-0.5 max-w-sm">
            Pin a location when submitting a complaint to visualize civic issues across the map.
          </p>
        </div>
      ) : (
        <div className="h-[280px] w-full rounded-lg overflow-hidden border border-[#e5dff2] dark:border-[#342f54]">
          <Map
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            defaultCenter={center}
            defaultZoom={pinned.length === 1 ? 14 : 12}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
          >
            {pinned.map((c) => {
              const colors = STATUS_PIN_COLORS[c.status] || STATUS_PIN_COLORS.Registered;
              return (
                <AdvancedMarker
                  key={c.id}
                  position={{ lat: c.latitude!, lng: c.longitude! }}
                  title={`${c.referenceCode} — ${c.title}`}
                  onClick={() => setSelectedId(c.id)}
                >
                  <Pin
                    background={colors.bg}
                    glyphColor={colors.glyph}
                    borderColor={colors.border}
                  />
                </AdvancedMarker>
              );
            })}
            {selected && (
              <InfoWindow
                position={{ lat: selected.latitude!, lng: selected.longitude! }}
                onCloseClick={() => setSelectedId(null)}
              >
                <div className="max-w-[220px] p-0.5 text-[#1b1734]">
                  <p className="text-[11px] font-semibold text-[#5b32b8]">
                    {selected.referenceCode}
                  </p>
                  <p className="text-[12.5px] font-semibold leading-snug mt-0.5">
                    {selected.title}
                  </p>
                  <p className="text-[11px] text-[#5e5878] mt-1">
                    {selected.status} · {selected.priority}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenComplaint(selected.id)}
                    className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#5b32b8] hover:underline cursor-pointer"
                  >
                    Open Dossier
                  </button>
                </div>
              </InfoWindow>
            )}
          </Map>
        </div>
      )}
    </Wrapper>
  );
}

export function ComplaintMiniMap({ complaint }: { complaint: Complaint }) {
  const hasCoords =
    typeof complaint.latitude === 'number' &&
    Number.isFinite(complaint.latitude) &&
    typeof complaint.longitude === 'number' &&
    Number.isFinite(complaint.longitude);

  if (!hasCoords) return null;

  const lat = complaint.latitude!;
  const lng = complaint.longitude!;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lat},${lng}`
  )}`;
  const colors = STATUS_PIN_COLORS[complaint.status] || STATUS_PIN_COLORS.Registered;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[#645d7d] dark:text-[#a8a0c2] inline-flex items-center gap-1 tabular-nums">
          <MapPin className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
          {lat.toFixed(5)}, {lng.toFixed(5)}
        </span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11.5px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] hover:underline inline-flex items-center gap-1"
        >
          Open in Google Maps
          <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
        </a>
      </div>
      {HAS_MAPS_KEY && (
        <div className="h-[170px] w-full rounded-lg overflow-hidden border border-[#e5dff2] dark:border-[#342f54]">
          <Map
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            defaultCenter={{ lat, lng }}
            defaultZoom={15}
            gestureHandling="cooperative"
            disableDefaultUI
          >
            <AdvancedMarker position={{ lat, lng }} title={complaint.referenceCode}>
              <Pin
                background={colors.bg}
                glyphColor={colors.glyph}
                borderColor={colors.border}
              />
            </AdvancedMarker>
          </Map>
        </div>
      )}
    </div>
  );
}

const HEATMAP_CATEGORY_META: Record<
  ComplaintCategory,
  { label: string; color: string; rgb: string }
> = {
  'Roads & Infrastructure': { label: 'Road Maintenance', color: '#5b32b8', rgb: '91,50,184' },
  'Sanitation & Waste': { label: 'Garbage Collection', color: '#059669', rgb: '5,150,105' },
  'Water & Drainage': { label: 'Drainage & Water', color: '#0284c7', rgb: '2,132,199' },
  'Street Lighting': { label: 'Streetlights', color: '#d97706', rgb: '217,119,6' },
  'Public Safety': { label: 'Public Safety', color: '#dc2626', rgb: '220,38,38' },
  'Parks & Trees': { label: 'Parks & Trees', color: '#16a34a', rgb: '22,163,74' },
  'Revenue & Land': { label: 'Revenue & Land', color: '#6366f1', rgb: '99,102,241' },
  Other: { label: 'Other Issues', color: '#64748b', rgb: '100,116,139' },
};

const PRIMARY_HEATMAP_CATEGORIES: ComplaintCategory[] = [
  'Roads & Infrastructure',
  'Sanitation & Waste',
  'Water & Drainage',
  'Street Lighting',
  'Public Safety',
];

function statusToPublicBucket(status: ComplaintStatus): 'active' | 'escalated' | 'resolved' {
  if (status === 'Resolved') return 'resolved';
  if (status === 'Escalated') return 'escalated';
  return 'active';
}

interface HeatCluster {
  key: string;
  lat: number;
  lng: number;
  count: number;
  active: number;
  escalated: number;
  resolved: number;
  dominantCategory: ComplaintCategory;
  categories: { category: ComplaintCategory; count: number }[];
}

export function CivicIssueHeatmap({
  publicPoints,
  complaints,
  title = 'Civic Issue Heatmap',
}: {
  publicPoints: PublicIssuePoint[];
  complaints: Complaint[];
  title?: string;
}) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ComplaintCategory>('All');
  const [selectedClusterKey, setSelectedClusterKey] = useState<string | null>(null);

  // Merge privacy-safe public points with anonymized rounded coordinates from authorized complaints
  const anonymizedPoints = useMemo<PublicIssuePoint[]>(() => {
    const byId = new globalThis.Map<string, PublicIssuePoint>();

    for (const pt of publicPoints) {
      if (
        typeof pt.latRounded === 'number' &&
        Number.isFinite(pt.latRounded) &&
        typeof pt.lngRounded === 'number' &&
        Number.isFinite(pt.lngRounded)
      ) {
        byId.set(pt.id, pt);
      }
    }

    for (const c of complaints) {
      if (byId.has(c.id)) continue;
      if (
        typeof c.latitude === 'number' &&
        Number.isFinite(c.latitude) &&
        typeof c.longitude === 'number' &&
        Number.isFinite(c.longitude)
      ) {
        byId.set(c.id, {
          id: c.id,
          category: c.category,
          statusBucket: statusToPublicBucket(c.status),
          priority: c.priority,
          latRounded: Number(c.latitude.toFixed(3)),
          lngRounded: Number(c.longitude.toFixed(3)),
          updatedAtMs: c.updatedAtMs,
        });
      }
    }

    return Array.from(byId.values());
  }, [publicPoints, complaints]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<ComplaintCategory, number>> = {};
    for (const pt of anonymizedPoints) {
      counts[pt.category] = (counts[pt.category] ?? 0) + 1;
    }
    return counts;
  }, [anonymizedPoints]);

  const visibleCategories = useMemo<ComplaintCategory[]>(() => {
    const set = new Set<ComplaintCategory>(PRIMARY_HEATMAP_CATEGORIES);
    for (const pt of anonymizedPoints) {
      set.add(pt.category);
    }
    return Array.from(set);
  }, [anonymizedPoints]);

  const filteredPoints = useMemo(
    () =>
      selectedCategory === 'All'
        ? anonymizedPoints
        : anonymizedPoints.filter((p) => p.category === selectedCategory),
    [anonymizedPoints, selectedCategory]
  );

  const clusters = useMemo<HeatCluster[]>(() => {
    const grouped = new globalThis.Map<string, PublicIssuePoint[]>();
    for (const pt of filteredPoints) {
      const latR = Number(pt.latRounded.toFixed(3));
      const lngR = Number(pt.lngRounded.toFixed(3));
      const key = `${latR.toFixed(3)},${lngR.toFixed(3)}`;
      const list = grouped.get(key) || [];
      list.push({ ...pt, latRounded: latR, lngRounded: lngR });
      grouped.set(key, list);
    }

    const result: HeatCluster[] = [];
    for (const [key, list] of grouped.entries()) {
      const catCounts = new globalThis.Map<ComplaintCategory, number>();
      let active = 0;
      let escalated = 0;
      let resolved = 0;

      for (const item of list) {
        catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
        if (item.statusBucket === 'resolved') resolved += 1;
        else if (item.statusBucket === 'escalated') escalated += 1;
        else active += 1;
      }

      const categories = Array.from(catCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count);

      result.push({
        key,
        lat: list[0].latRounded,
        lng: list[0].lngRounded,
        count: list.length,
        active,
        escalated,
        resolved,
        dominantCategory: categories[0]?.category || 'Other',
        categories,
      });
    }

    return result.sort((a, b) => b.count - a.count);
  }, [filteredPoints]);

  const center = useMemo(() => {
    if (clusters.length === 0) return DEFAULT_CENTER;
    const avgLat = clusters.reduce((sum, cl) => sum + cl.lat, 0) / clusters.length;
    const avgLng = clusters.reduce((sum, cl) => sum + cl.lng, 0) / clusters.length;
    return { lat: avgLat, lng: avgLng };
  }, [clusters]);

  const selectedCluster = useMemo(
    () => clusters.find((cl) => cl.key === selectedClusterKey) || null,
    [clusters, selectedClusterKey]
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers
            className="w-[17px] h-[17px] text-[#5b32b8] dark:text-[#c4b5fd]"
            strokeWidth={1.75}
          />
          <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            {title}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#166534] dark:text-emerald-300 bg-[#eef8f1] dark:bg-emerald-950/50 border border-[#ccebd6] dark:border-emerald-800/60 px-2 py-0.5 rounded-md">
            <ShieldCheck className="w-3 h-3" strokeWidth={2} />
            Privacy protected (~110m zones, no PII)
          </span>
          <span className="text-[11.5px] font-medium text-[#645d7d] dark:text-[#a8a0c2] tabular-nums">
            {filteredPoints.length} {filteredPoints.length === 1 ? 'issue' : 'issues'} · {clusters.length}{' '}
            {clusters.length === 1 ? 'zone' : 'zones'}
          </span>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('All');
            setSelectedClusterKey(null);
          }}
          className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium border transition-colors cursor-pointer tabular-nums ${
            selectedCategory === 'All'
              ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
              : 'bg-[#f8f6fc] dark:bg-[#231f3b] text-[#463e63] dark:text-[#cfc8e6] border-[#e4dcef] dark:border-[#39335c] hover:bg-[#efeaf7] dark:hover:bg-[#2d264d]'
          }`}
        >
          All ({anonymizedPoints.length})
        </button>

        {visibleCategories.map((cat) => {
          const meta = HEATMAP_CATEGORY_META[cat];
          const count = categoryCounts[cat] ?? 0;
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setSelectedClusterKey(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium border transition-colors cursor-pointer tabular-nums ${
                active
                  ? 'bg-[#1b1734] dark:bg-[#f2effa] text-white dark:text-[#1b1734] border-transparent'
                  : 'bg-[#f8f6fc] dark:bg-[#231f3b] text-[#463e63] dark:text-[#cfc8e6] border-[#e4dcef] dark:border-[#39335c] hover:bg-[#efeaf7] dark:hover:bg-[#2d264d]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: meta.color }}
                aria-hidden="true"
              />
              <span>{meta.label}</span>
              <span className="opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Heatmap Canvas */}
      {!HAS_MAPS_KEY ? (
        <div className="h-[260px] rounded-lg border border-dashed border-[#d8d0ec] dark:border-[#39335c] bg-[#f8f5fc] dark:bg-[#211d36] flex items-center justify-center text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] px-4 text-center">
          Google Maps key is not configured for this environment.
        </div>
      ) : clusters.length === 0 ? (
        <div className="h-[260px] rounded-lg border border-dashed border-[#d8d0ec] dark:border-[#39335c] bg-[#f8f5fc] dark:bg-[#211d36] flex flex-col items-center justify-center text-center px-4">
          <Layers className="w-6 h-6 text-[#9e94bd] dark:text-[#7c73a0] mb-1.5" strokeWidth={1.75} />
          <p className="text-[13px] font-medium text-[#2d2549] dark:text-[#dcd6ef]">
            {selectedCategory === 'All'
              ? 'No geotagged civic issues to map yet.'
              : `No ${HEATMAP_CATEGORY_META[selectedCategory].label.toLowerCase()} reports in this heatmap yet.`}
          </p>
          <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2] mt-0.5 max-w-sm">
            Anonymized neighborhood density zones appear automatically once citizens pin locations on complaints.
          </p>
        </div>
      ) : (
        <div className="h-[300px] w-full rounded-lg overflow-hidden border border-[#e5dff2] dark:border-[#342f54]">
          <Map
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            defaultCenter={center}
            defaultZoom={clusters.length === 1 ? 14 : 12}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
          >
            {clusters.map((cl) => {
              const meta = HEATMAP_CATEGORY_META[cl.dominantCategory];
              const isHigh = cl.count >= 4;
              const isMod = cl.count >= 2 && cl.count <= 3;
              const outerSize = isHigh ? 78 : isMod ? 58 : 40;
              const coreSize = isHigh ? 30 : isMod ? 24 : 18;
              const alpha = isHigh ? 0.42 : isMod ? 0.30 : 0.22;

              return (
                <AdvancedMarker
                  key={cl.key}
                  position={{ lat: cl.lat, lng: cl.lng }}
                  title={`${cl.count} ${cl.count === 1 ? 'report' : 'reports'} in anonymized zone`}
                  onClick={() => setSelectedClusterKey(cl.key)}
                >
                  <button
                    type="button"
                    aria-label={`View anonymized zone with ${cl.count} civic reports`}
                    className="relative flex items-center justify-center rounded-full cursor-pointer transition-transform hover:scale-105 focus:outline-none"
                    style={{
                      width: `${outerSize}px`,
                      height: `${outerSize}px`,
                      background: `radial-gradient(circle, rgba(${meta.rgb},${alpha}) 0%, rgba(${meta.rgb},${(alpha * 0.45).toFixed(2)}) 52%, rgba(${meta.rgb},0) 75%)`,
                    }}
                  >
                    <span
                      className="rounded-full flex items-center justify-center text-white font-semibold tabular-nums shadow-sm border-2 border-white/90"
                      style={{
                        width: `${coreSize}px`,
                        height: `${coreSize}px`,
                        backgroundColor: meta.color,
                        fontSize: isHigh ? '11.5px' : '10px',
                      }}
                    >
                      {cl.count}
                    </span>
                  </button>
                </AdvancedMarker>
              );
            })}

            {selectedCluster && (
              <InfoWindow
                position={{ lat: selectedCluster.lat, lng: selectedCluster.lng }}
                onCloseClick={() => setSelectedClusterKey(null)}
              >
                <div className="min-w-[200px] max-w-[240px] p-0.5 text-[#1b1734] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#5b32b8] tabular-nums">
                      Zone ~{selectedCluster.lat.toFixed(3)}, {selectedCluster.lng.toFixed(3)}
                    </span>
                    <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-[#f3effc] text-[#4c289f] tabular-nums">
                      {selectedCluster.count} {selectedCluster.count === 1 ? 'report' : 'reports'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[10.5px] font-medium pt-0.5 border-t border-[#efebf7]">
                    <span className="text-[#2563eb] tabular-nums">
                      {selectedCluster.active} Active
                    </span>
                    <span className="text-[#dc2626] tabular-nums">
                      {selectedCluster.escalated} Escalated
                    </span>
                    <span className="text-[#059669] tabular-nums">
                      {selectedCluster.resolved} Resolved
                    </span>
                  </div>

                  <div className="space-y-1 pt-0.5">
                    {selectedCluster.categories.map((entry) => {
                      const catMeta = HEATMAP_CATEGORY_META[entry.category];
                      return (
                        <div
                          key={entry.category}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[#3c3657]">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: catMeta.color }}
                            />
                            {catMeta.label}
                          </span>
                          <span className="font-semibold text-[#1b1734] tabular-nums">
                            {entry.count}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[9.5px] text-[#756e8f] pt-1 border-t border-[#efebf7]">
                    Anonymized cluster. Citizen identities and exact addresses are hidden.
                  </p>
                </div>
              </InfoWindow>
            )}
          </Map>
        </div>
      )}

      {/* Density Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#645d7d] dark:text-[#a8a0c2]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-[#3c3657] dark:text-[#dcd6ef]">Density:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5b32b8]/35 border border-[#5b32b8]" />
            Low (1)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-full bg-[#5b32b8]/55 border border-[#5b32b8]" />
            Moderate (2–3)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-full bg-[#5b32b8]/80 border border-[#5b32b8]" />
            High (4+)
          </span>
        </div>
        <span>Coordinates rounded to 3 decimal places (~110m radius).</span>
      </div>
    </div>
  );
}

