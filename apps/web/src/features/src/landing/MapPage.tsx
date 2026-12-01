import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from './LayoutShell';
import { Icon } from '@/components/Icon';
import { PropertyMap, type MapPin } from '@/components/PropertyMap';
import { getMapListings, type Listing } from '@/lib/api';
import { CATEGORY_GROUPS, categoryLabel } from '@/lib/categories';
import { ROUTES } from '@/lib/config';
import { formatPricePerPeriod, truncate } from '@/lib/format';
import { locationLabel } from '@/lib/locations';
import { publicLocationFor, type BoundingBox } from '@/lib/geo';
import { MAP_CONFIGURATION_WARNINGS, TILE_PROVIDER, UGANDA_BOUNDS } from '@/lib/mapConfig';
import { searchLocations, type GeocodeResult } from '@/lib/geocode';
import './map-page.css';

const PRICE_RANGES = [
  { value: '', label: 'Any rent', min: null as number | null, max: null as number | null },
  { value: '0-29999', label: 'Below UGX 30,000', min: 0, max: 29999 },
  { value: '30000-49999', label: 'UGX 30,000 – 49,999', min: 30000, max: 49999 },
  { value: '50000-99999', label: 'UGX 50,000 – 99,999', min: 50000, max: 99999 },
  { value: '100000-199999', label: 'UGX 100,000 – 199,999', min: 100000, max: 199999 },
  { value: '200000-499999', label: 'UGX 200,000 – 499,999', min: 200000, max: 499999 },
  { value: '500000-', label: 'UGX 500,000 and above', min: 500000, max: null },
];

const INITIAL_BOX: BoundingBox = {
  south: UGANDA_BOUNDS.south,
  west: UGANDA_BOUNDS.west,
  north: UGANDA_BOUNDS.north,
  east: UGANDA_BOUNDS.east,
};

export function MapPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'map' | 'list'>('map');
  const [category, setCategory] = useState('');
  const [priceRange, setPriceRange] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [appliedBox, setAppliedBox] = useState<BoundingBox>(INITIAL_BOX);
  const pendingBox = useRef<BoundingBox>(INITIAL_BOX);
  const [areaChanged, setAreaChanged] = useState(false);
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const range = useMemo(
    () => PRICE_RANGES.find((item) => item.value === priceRange) ?? PRICE_RANGES[0],
    [priceRange],
  );

  const load = useCallback(
    async (box: BoundingBox) => {
      setLoading(true);
      setError(null);
      const params: Record<string, string | number | undefined> = {
        south: box.south,
        west: box.west,
        north: box.north,
        east: box.east,
        limit: 80,
        category: category || undefined,
        minRent: range.min ?? undefined,
        maxRent: range.max ?? undefined,
      };
      try {
        const result = await getMapListings(params);
        if (result.ok) {
          setListings(result.data.results);
          setTotal(result.data.total);
        } else {
          setError(result.error || 'Could not load map listings.');
        }
      } catch {
        setError('Could not load map listings right now.');
      } finally {
        setLoading(false);
      }
    },
    [category, range.min, range.max],
  );

  useEffect(() => {
    load(appliedBox);
  }, [load, appliedBox]);

  // Debounced location search through the configurable geocoding service.
  useEffect(() => {
    if (searchTerm.trim().length < 2) {
      setSuggestions([]);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const response = await searchLocations(searchTerm);
      if (cancelled) return;
      setSuggestions(response.results);
      setSearchError(response.error);
      setSearching(false);
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const pins: MapPin[] = useMemo(
    () =>
      listings
        .map((listing): MapPin | null => {
          const location = publicLocationFor(listing);
          if (!location.point) return null;
          return {
            id: listing.id,
            slug: listing.slug,
            title: listing.title,
            price: formatPricePerPeriod(listing.rentAmount, listing.rentPeriod),
            category: categoryLabel(listing.categoryId),
            location: location.label,
            image: listing.image?.startsWith('/') ? listing.image : `/assets/${listing.image}`,
            lat: location.point.lat,
            lng: location.point.lng,
            approximate: location.isApproximate,
          } satisfies MapPin;
        })
        .filter((pin): pin is MapPin => pin !== null),
    [listings],
  );

  const hiddenCount = listings.length - pins.length;

  function handleBoundsChange(box: BoundingBox) {
    pendingBox.current = box;
    const changed =
      Math.abs(box.north - appliedBox.north) > 0.0001 ||
      Math.abs(box.south - appliedBox.south) > 0.0001 ||
      Math.abs(box.east - appliedBox.east) > 0.0001 ||
      Math.abs(box.west - appliedBox.west) > 0.0001;
    setAreaChanged(changed);
  }

  function searchThisArea() {
    setAppliedBox(pendingBox.current);
    setAreaChanged(false);
  }

  function resetFilters() {
    setCategory('');
    setPriceRange('');
    setAppliedBox(INITIAL_BOX);
    setFocus(null);
    setSearchTerm('');
    setSuggestions([]);
  }

  return (
    <>
      <NavBar />
      <main className="map-page container">
        <header className="map-header">
          <div>
            <nav className="map-breadcrumb" aria-label="Breadcrumb">
              <Link to={ROUTES.HOME}>Home</Link>
              <span aria-hidden="true">›</span>
              <span>Map</span>
            </nav>
            <h1>Find rentals on the Uganda map</h1>
            <p>
              Explore property pins by area, filter by rent and category, and open a listing for full
              details. Exact addresses are only shown where the advertiser has allowed it.
            </p>
          </div>
          <div className="view-toggle" role="group" aria-label="Map or list view">
            <button
              type="button"
              className={view === 'map' ? 'active' : ''}
              onClick={() => setView('map')}
              aria-pressed={view === 'map'}
            >
              <Icon name="map" size={16} aria-hidden="true" /> Map
            </button>
            <button
              type="button"
              className={view === 'list' ? 'active' : ''}
              onClick={() => setView('list')}
              aria-pressed={view === 'list'}
            >
              <Icon name="list" size={16} aria-hidden="true" /> List
            </button>
          </div>
        </header>

        <section className="map-controls" aria-label="Map filters">
          <div className="map-search">
            <label className="field-label" htmlFor="mapLocationSearch">Search a district, town or neighbourhood</label>
            <div className="map-search-input">
              <Icon name="search" size={16} aria-hidden="true" />
              <input
                id="mapLocationSearch"
                className="input"
                type="text"
                placeholder="e.g. Kireka, Kampala, Mbarara"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                autoComplete="off"
              />
            </div>
            {searching && <p className="map-hint">Searching locations…</p>}
            {searchError && <p className="map-hint map-hint-error">{searchError}</p>}
            {suggestions.length > 0 && (
              <ul className="map-suggestions">
                {suggestions.map((suggestion) => (
                  <li key={`${suggestion.lat},${suggestion.lng}-${suggestion.label}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setFocus({ lat: suggestion.lat, lng: suggestion.lng, zoom: 13 });
                        setSearchTerm(suggestion.label.split(',')[0]);
                        setSuggestions([]);
                        setView('map');
                      }}
                    >
                      <Icon name="pin" size={14} aria-hidden="true" />
                      <span>{suggestion.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="map-filter">
            <label className="field-label" htmlFor="mapCategory">Category</label>
            <select
              id="mapCategory"
              className="input select"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {CATEGORY_GROUPS.map((group) => (
                <optgroup key={group.id} label={group.title}>
                  {group.categories.map((item) => (
                    <option key={item.slug} value={item.slug}>{item.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="map-filter">
            <label className="field-label" htmlFor="mapPrice">Rent range</label>
            <select
              id="mapPrice"
              className="input select"
              value={priceRange}
              onChange={(event) => setPriceRange(event.target.value)}
            >
              {PRICE_RANGES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </div>

          <div className="map-filter map-filter-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              <Icon name="refresh" size={14} aria-hidden="true" /> Reset
            </button>
          </div>
        </section>

        <p className="map-results-count" role="status">
          {loading ? 'Loading properties…' : `${total} ${total === 1 ? 'property' : 'properties'} in this area`}
          {!loading && hiddenCount > 0 && (
            <span className="map-hidden-note">
              {' '}· {hiddenCount} with hidden public location shown in the list only
            </span>
          )}
        </p>

        {error && (
          <div className="map-error" role="alert">
            <Icon name="alertTriangle" size={18} aria-hidden="true" />
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => load(appliedBox)}>
              Try again
            </button>
          </div>
        )}

        {view === 'map' ? (
          <div className="map-stage">
            <PropertyMap
              pins={pins}
              selectedId={selectedId}
              focus={focus}
              height="min(66vh, 560px)"
              onBoundsChange={handleBoundsChange}
              onPinSelect={(pin) => setSelectedId(pin.id)}
              className="map-stage-canvas"
            />
            {areaChanged && (
              <button type="button" className="map-search-area" onClick={searchThisArea}>
                <Icon name="refresh" size={15} aria-hidden="true" /> Search this area
              </button>
            )}
            {loading && <div className="map-loading-veil" aria-hidden="true" />}
          </div>
        ) : (
          <div className="map-list">
            {loading ? (
              <p className="map-hint">Loading properties…</p>
            ) : listings.length === 0 ? (
              <div className="map-empty">
                <Icon name="map" size={28} aria-hidden="true" />
                <p>No properties match these filters in this area.</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              listings.map((listing) => {
                const location = publicLocationFor(listing);
                return (
                  <article key={listing.id} className="map-list-card">
                    <img
                      src={listing.image?.startsWith('/') ? listing.image : `/assets/${listing.image}`}
                      alt={listing.title}
                      width={160}
                      height={110}
                      loading="lazy"
                    />
                    <div className="map-list-body">
                      <span className="map-list-category">{categoryLabel(listing.categoryId)}</span>
                      <h2>{truncate(listing.title, 70)}</h2>
                      <p className="map-list-location">
                        <Icon name="location" size={12} aria-hidden="true" />
                        {locationLabel(listing.town)} · {location.label}
                        {location.point == null && ' · location hidden'}
                        {location.isApproximate && location.point != null && ' · approximate'}
                      </p>
                      <p className="map-list-price">
                        {formatPricePerPeriod(listing.rentAmount, listing.rentPeriod)}
                      </p>
                      <Link to={`/listing/${encodeURIComponent(listing.slug)}`} className="btn btn-secondary btn-sm">
                        View property <Icon name="arrowRight" size={13} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        <p className="map-attribution-note">
          Map data © OpenStreetMap contributors via {TILE_PROVIDER.name}.{' '}
          {pins.some((pin) => pin.approximate) && 'Dashed pins show approximate neighbourhood locations. '}
          <Link to={ROUTES.SAFETY}>Read the housing seeker safety guidance</Link>.
        </p>
        {MAP_CONFIGURATION_WARNINGS.length > 0 && (
          <details className="map-config-note">
            <summary>Map configuration for this deployment</summary>
            <ul>
              {MAP_CONFIGURATION_WARNINGS.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </details>
        )}
      </main>
      <LayoutShell />
    </>
  );
}
