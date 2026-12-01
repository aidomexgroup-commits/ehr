import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { PropertyMap, type MapPin } from '@/components/PropertyMap';
import { validateLocationQuery, searchLocations, type GeocodeResult } from '@/lib/geocode';
import { formatCoordinates, isInsideUganda, type LocationVisibility } from '@/lib/geo';
import './location-picker.css';

export interface PickedLocation {
  lat: number;
  lng: number;
}

interface LocationPickerProps {
  value: PickedLocation | null;
  onChange: (value: PickedLocation | null) => void;
  visibility: LocationVisibility;
  onVisibilityChange: (visibility: LocationVisibility) => void;
  townLabel?: string;
}

const VISIBILITY_OPTIONS: { value: LocationVisibility; label: string; description: string }[] = [
  {
    value: 'exact',
    label: 'Exact location',
    description: 'The map pin shows the property at the coordinates you place. Use this only if you are authorised to publish the exact location.',
  },
  {
    value: 'approximate',
    label: 'Approximate neighbourhood',
    description: 'The public map shows a neighbourhood-level position. The exact pin stays private.',
  },
  {
    value: 'hidden',
    label: 'Hidden public location',
    description: 'No public pin. The property stays discoverable through ordinary search by town and neighbourhood.',
  },
];

export function LocationPicker({
  value,
  onChange,
  visibility,
  onVisibilityChange,
  townLabel,
}: LocationPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const searchTimer = useRef<number | null>(null);

  useEffect(() => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (query.trim().length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    const validation = validateLocationQuery(query);
    if (validation) {
      setError(validation);
      return;
    }
    setSearching(true);
    searchTimer.current = window.setTimeout(async () => {
      const response = await searchLocations(query);
      setResults(response.results);
      setError(response.error);
      setSearching(false);
    }, 500);
    return () => {
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    };
  }, [query]);

  function place(lat: number, lng: number) {
    if (!isInsideUganda({ lat, lng })) {
      setPlacementError('That point is outside Uganda. Place the pin on the property inside Uganda.');
      return;
    }
    setPlacementError(null);
    onChange({ lat, lng });
  }

  const pins: MapPin[] = value
    ? [
        {
          id: 'draft-pin',
          title: townLabel ? `Property in ${townLabel}` : 'Selected property location',
          lat: value.lat,
          lng: value.lng,
          approximate: visibility === 'approximate',
        },
      ]
    : [];

  return (
    <div className="location-picker">
      <div className="location-picker-search">
        <label className="field-label" htmlFor="pinSearch">Search for a district, town or neighbourhood</label>
        <div className="location-picker-input">
          <Icon name="search" size={16} aria-hidden="true" />
          <input
            id="pinSearch"
            className="input"
            type="text"
            placeholder="e.g. Nansana, Kireka, Mbarara"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
        </div>
        {searching && <p className="location-picker-hint">Searching…</p>}
        {error && <p className="location-picker-hint location-picker-error">{error}</p>}
        {results.length > 0 && (
          <ul className="location-picker-results">
            {results.map((result) => (
              <li key={`${result.lat},${result.lng}-${result.label}`}>
                <button
                  type="button"
                  onClick={() => {
                    setFocus({ lat: result.lat, lng: result.lng, zoom: 15 });
                    setResults([]);
                    setQuery(result.label.split(',')[0]);
                  }}
                >
                  <Icon name="pin" size={14} aria-hidden="true" />
                  <span>{result.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="location-picker-instruction">
        <Icon name="pin" size={14} aria-hidden="true" />
        Tap the map to place the pin, or tap again to move it. Then choose how much of the location is public.
      </p>

      <PropertyMap
        pins={pins}
        focus={focus}
        height={340}
        onMapClick={place}
        onPinSelect={() => undefined}
        ariaLabel="Choose the property location on the map"
      />

      <div className="location-picker-status">
        {value ? (
          <>
            <span className="location-picker-coords">
              <Icon name="check" size={14} aria-hidden="true" />
              Pin at {formatCoordinates(value)}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
              <Icon name="x" size={13} aria-hidden="true" /> Remove pin
            </button>
          </>
        ) : (
          <span className="location-picker-hint">
            No pin placed yet. The listing can still be published and found through search.
          </span>
        )}
      </div>

      {placementError && (
        <p className="location-picker-hint location-picker-error" role="alert">{placementError}</p>
      )}

      <fieldset className="visibility-fieldset">
        <legend className="field-label">Public location visibility</legend>
        {VISIBILITY_OPTIONS.map((option) => (
          <label key={option.value} className={`visibility-option ${visibility === option.value ? 'selected' : ''}`}>
            <input
              type="radio"
              name="locationVisibility"
              value={option.value}
              checked={visibility === option.value}
              onChange={() => onVisibilityChange(option.value)}
            />
            <span>
              <strong>{option.label}</strong>
              <span className="visibility-description">{option.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
