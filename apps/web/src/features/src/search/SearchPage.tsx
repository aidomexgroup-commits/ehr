import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import {
  formatPrice,
  formatPricePerPeriod,
  classNames,
  truncate,
  highlightTerm,
  priceColor,
} from '@/lib/format';
import { UGANDA_TOP_TOWNS, KAMPALA_NEIGHBOURHOODS } from '@/lib/locations';
import { getPublishedListings, getCategories, getLocations } from '@/lib/api';
import { Listing, SearchParams, SearchResult, SearchSort, PriceRangeOption, BedroomOption, Category } from '@/lib/types';

// Curated sample listings used until the backend is live.
const CURATED_LISTINGS: Listing[] = [
  {
    id: 'cur-1',
    slug: 'self-contained-room-near-town',
    title: 'Self-contained room near town',
    description: 'A well-located self-contained room with running water and electricity. Close to town centre and public transport. Clean compound with security.',
    image: 'Golden-Hour Row Houses.png',
    rentAmount: 450000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'self-contained',
    rating: 4.5,
    createdAt: '2024-08-12',
  },
  {
    id: 'cur-2',
    slug: 'single-room-in-kireka',
    title: 'Single room in Kireka',
    description: 'A single room in a quiet area near schools and a market. Good for a student or first jobholder.',
    image: 'Golden-Hour Hillside Settlement.png',
    rentAmount: 350000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'single-room',
    rating: 4.2,
    createdAt: '2024-08-10',
  },
  {
    id: 'cur-3',
    slug: 'two-bedroom-bwaise',
    title: 'Two-bedroom house near Bwaise',
    description: 'A two-bedroom house with a sitting room, store and compound. Close to a road with easy access.',
    image: 'Colorful Self-Contained Urban Home-2.png',
    rentAmount: 1200000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'two-bedroom',
    rating: 4.7,
    createdAt: '2024-08-05',
  },
  {
    id: 'cur-4',
    slug: 'studio-mpererwe',
    title: 'Studio in Mpererwe',
    description: 'A modern studio with kitchenette and sitting area. Short walk to the main road.',
    image: 'Golden-Hour Row Houses.png',
    rentAmount: 700000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'studio',
    rating: 4.3,
    createdAt: '2024-08-01',
  },
  {
    id: 'cur-5',
    slug: 'single-room-nansana',
    title: 'Single room in Nansana',
    description: 'A clean single room in a safe compound. Good for a young professional. Shared kitchen and bathrooms on site.',
    image: 'Vibrant Urban Market Shops.png',
    rentAmount: 280000,
    rentPeriod: 'month',
    town: 'Nansana',
    categoryId: 'single-room',
    rating: 4.0,
    createdAt: '2024-07-28',
  },
  {
    id: 'cur-6',
    slug: 'one-bedroom-nakawa',
    title: 'One-bedroom in Nakawa',
    description: 'A furnished one-bedroom with a sitting area, store and compound. Quiet street near a bus stage.',
    image: '3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png',
    rentAmount: 650000,
    rentPeriod: 'month',
    town: 'Nakawa',
    categoryId: 'one-bedroom',
    rating: 4.4,
    createdAt: '2024-07-22',
  },
];

const BEDROOM_OPTIONS: BedroomOption[] = [
  { label: 'Any bedrooms', value: null },
  { label: 'Studio / bedsitter', value: 0 },
  { label: '1 bedroom', value: 1 },
  { label: '2 bedrooms', value: 2 },
  { label: '3 bedrooms', value: 3 },
  { label: '4+ bedrooms', value: 4 },
];

const PRICE_RANGES: PriceRangeOption[] = [
  { label: 'Under UGX 50,000', min: 0, max: 49999 },
  { label: 'UGX 50,000 – 99,999', min: 50000, max: 99999 },
  { label: 'UGX 100,000 – 199,999', min: 100000, max: 199999 },
  { label: 'UGX 200,000 – 499,999', min: 200000, max: 499999 },
  { label: 'UGX 500,000 – 999,999', min: 500000, max: 999999 },
  { label: 'UGX 1,000,000+', min: 1000000, max: null },
];

const CATEGORY_OPTIONS: Category[] = [
  { id: 'self-contained', name: 'Self-contained', slug: 'self-contained' },
  { id: 'single-room', name: 'Single room', slug: 'single-room' },
  { id: 'double-room', name: 'Double room', slug: 'double-room' },
  { id: 'shared-accommodation', name: 'Shared accommodation', slug: 'shared-accommodation' },
  { id: 'bedsitter', name: 'Bedsitter', slug: 'bedsitter' },
  { id: 'studio', name: 'Studio', slug: 'studio' },
  { id: 'one-bedroom', name: 'One-bedroom', slug: 'one-bedroom' },
  { id: 'two-bedroom', name: 'Two-bedroom', slug: 'two-bedroom' },
  { id: 'three-bedroom', name: 'Three-bedroom', slug: 'three-bedroom' },
];

const TOWN_OPTIONS = [
  { slug: '', name: 'Any town' },
  { slug: 'kampala', name: 'Kampala' },
  { slug: 'nansana', name: 'Nansana' },
  { slug: 'kira', name: 'Kira' },
  { slug: 'nakawa', name: 'Nakawa' },
  { slug: 'wakiso', name: 'Wakiso town' },
  { slug: 'mbarara', name: 'Mbarara' },
  { slug: 'gulu', name: 'Gulu' },
  { slug: 'jinja', name: 'Jinja town' },
  { slug: 'mbale', name: 'Mbale' },
  { slug: 'masaka', name: 'Masaka' },
  { slug: 'soroti', name: 'Soroti' },
  { slug: 'arua', name: 'Arua' },
  { slug: 'lira', name: 'Lira' },
  { slug: 'fort-portal', name: 'Fort Portal' },
  { slug: 'kabale', name: 'Kabale' },
  { slug: 'kasese', name: 'Kasese' },
  { slug: 'tororo', name: 'Tororo' },
  { slug: 'iganga', name: 'Iganga' },
  { slug: 'mukono', name: 'Mukono town' },
  { slug: 'entebbe', name: 'Entebbe' },
];

const SORT_OPTIONS: { value: SearchSort; label: string }[] = [
  { value: 'relevance', label: 'Best match' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest first' },
  { value: 'rating', label: 'Highest rated' },
];

export function SearchPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [town, setTown] = useState(searchParams.get('town') ?? '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? '');
  const [bedrooms, setBedrooms] = useState(searchParams.get('bedrooms') ?? '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') ?? '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') ?? '');
  const [furnished, setFurnished] = useState(searchParams.get('furnished') === 'true');
  const [selfContained, setSelfContained] = useState(searchParams.get('selfContained') === 'true');
  const [shortStay, setShortStay] = useState(searchParams.get('shortStay') === 'true');
  const [sort, setSort] = useState<SearchSort>((searchParams.get('sort') as SearchSort) ?? 'relevance');
  const [viewMode, setViewMode] = useState(false);
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>(CATEGORY_OPTIONS);
  const [locations, setLocations] = useState<{ slug: string; name: string; type: 'town' | 'neighbourhood' }[]>([]);
  const [results, setResults] = useState<Listing[]>(CURATED_LISTINGS);
  const [total, setTotal] = useState(CURATED_LISTINGS.length);
  const [appliedFilters, setAppliedFilters] = useState<SearchParams>({});

  useEffect(() => {
    const params: SearchParams = {
      q: q || undefined,
      town: town || undefined,
      categoryId: categoryId || undefined,
      bedrooms: bedrooms ? Number(bedrooms) : undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      furnished: furnished || undefined,
      selfContained: selfContained || undefined,
      shortStay: shortStay || undefined,
      sort,
      page,
    };
    setAppliedFilters(params);
    setLoading(true);
    setError(null);
    setSearchParams(
      new URLSearchParams({
        q: q || '',
        town: town || '',
        categoryId: categoryId || '',
        bedrooms: bedrooms || '',
        minPrice: minPrice || '',
        maxPrice: maxPrice || '',
        furnished: furnished ? 'true' : '',
        selfContained: selfContained ? 'true' : '',
        shortStay: shortStay ? 'true' : '',
        sort,
        page: String(page),
      }),
      { replace: true },
    );
    // In production this would call getPublishedListings(params).
    // For now we filter the curated sample listings so the search UI is
    // real while the backend is being built.
    setTimeout(() => {
      let filtered = CURATED_LISTINGS;
      if (q) {
        const query = q.toLowerCase();
        filtered = filtered.filter((listing) =>
          listing.title.toLowerCase().includes(query) ||
          listing.description.toLowerCase().includes(query) ||
          listing.town.toLowerCase().includes(query),
        );
      }
      if (town) {
        filtered = filtered.filter((listing) => listing.town.toLowerCase() === town.toLowerCase());
      }
      if (categoryId) {
        filtered = filtered.filter((listing) => listing.categoryId === categoryId);
      }
      if (bedrooms) {
        const b = Number(bedrooms);
        filtered = filtered.filter((listing) => {
          if (listing.categoryId === 'studio' || listing.categoryId === 'bedsitter') return b === 0 || b === 1;
          return b === 1;
        });
      }
      if (minPrice) {
        filtered = filtered.filter((listing) => listing.rentAmount >= Number(minPrice));
      }
      if (maxPrice) {
        filtered = filtered.filter((listing) => listing.rentAmount <= Number(maxPrice));
      }
      if (furnished) {
        filtered = filtered.filter((listing) => listing.categoryId === 'furnished' || listing.title.toLowerCase().includes('furnished'));
      }
      if (selfContained) {
        filtered = filtered.filter((listing) => listing.categoryId === 'self-contained' || listing.title.toLowerCase().includes('self-contained'));
      }
      if (shortStay) {
        filtered = filtered.filter((listing) => listing.rentPeriod === 'night');
      }
      switch (sort) {
        case 'price_asc': filtered.sort((a, b) => a.rentAmount - b.rentAmount); break;
        case 'price_desc': filtered.sort((a, b) => b.rentAmount - a.rentAmount); break;
        case 'newest': filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()); break;
        case 'rating': filtered.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)); break;
        default: break;
      }
      setResults(filtered);
      setTotal(filtered.length);
      setLoading(false);
    }, 250);
  }, [q, town, categoryId, bedrooms, minPrice, maxPrice, furnished, selfContained, shortStay, sort, page]);

  const querystring = buildQueryString({
    q,
    town,
    categoryId,
    bedrooms,
    minPrice,
    maxPrice,
    furnished,
    selfContained,
    shortStay,
    sort,
    page,
  });

  const hasActiveFilters = !!(q || town || categoryId || bedrooms || minPrice || maxPrice || furnished || selfContained || shortStay);

  return (
    <>
      <NavBar />
      <div className="search-page container">
        <header className="search-header">
          <div className="breadcrumb">
            <Link to={ROUTES.EXPLORE}>Explore</Link>
            <span aria-hidden="true">›</span>
            <span data-what="current">Search</span>
          </div>
          <h1 className="page-title">Search rentals</h1>
          <p className="page-sub">Search rooms, houses and apartments across Uganda. All prices are shown in UGX with the rent period clearly stated.</p>
        </header>

        <div className="search-layout" data-what="layout">
          {/* Filter sidebar */}
          <aside className="filter-sidebar" data-what="sidebar">
            <div className="filter-header" data-what="header">
              <h2 className="filter-title">Filters</h2>
              {hasActiveFilters && (
                <button type="button" className="filter-clear" onClick={() => { setQ(''); setTown(''); setCategoryId(''); setBedrooms(''); setMinPrice(''); setMaxPrice(''); setFurnished(false); setSelfContained(false); setShortStay(false); setPage(1); }}>Clear all</button>
              )}
            </div>

            <div className="filter-groups" data-what="groups">
              <div className="filter-group" data-what="group">
                <h3 className="group-title">Search</h3>
                <div className="field" data-what="field">
                  <label className="field-label" htmlFor="filterQuery">Keywords</label>
                  <input
                    id="filterQuery"
                    className="input"
                    type="text"
                    placeholder="e.g. self-contained in Kireka"
                    value={q}
                    onChange={(e) => { setQ(e.target.value); setPage(1); }}
                  />
                </div>
                <div className="field" data-what="field">
                  <label className="field-label" htmlFor="filterTown">Town</label>
                  <select
                    id="filterTown"
                    className="input select"
                    value={town}
                    onChange={(e) => { setTown(e.target.value); setPage(1); }}
                  >
                    {TOWN_OPTIONS.map((t) => (
                      <option key={t.slug} value={t.slug}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field" data-what="field">
                  <label className="field-label" htmlFor="filterCategory">Property type</label>
                  <select
                    id="filterCategory"
                    className="input select"
                    value={categoryId}
                    onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
                  >
                    <option value="">Any property type</option>
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field" data-what="field">
                  <label className="field-label" htmlFor="filterBedrooms">Bedrooms</label>
                  <select
                    id="filterBedrooms"
                    className="input select"
                    value={bedrooms}
                    onChange={(e) => { setBedrooms(e.target.value); setPage(1); }}
                  >
                    {BEDROOM_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.value ?? ''}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="filter-group" data-what="group">
                <h3 className="group-title">Rent range (UGX)</h3>
                <div className="price-ranges" data-what="ranges">
                  {PRICE_RANGES.map((range) => (
                    <button
                      key={range.label}
                      type="button"
                      className={classNames('price-range-chip', minPrice && maxPrice && range.min !== null && Number(minPrice) >= (range.min ?? 0) && (range.max == null || Number(minPrice) <= range.max) && 'active', (!minPrice || !maxPrice) && !range.min && !range.max && 'quasi')}
                      onClick={() => {
                        if (range.label === 'Under UGX 50,000') {
                          setMinPrice('0');
                          setMaxPrice('49999');
                        } else if (range.label === 'UGX 500,000 – 999,999') {
                          setMinPrice('500000');
                          setMaxPrice('999999');
                        } else if (range.label === 'UGX 1,000,000+') {
                          setMinPrice('1000000');
                          setMaxPrice('');
                        } else if (range.label === 'UGX 100,000 – 199,999') {
                          setMinPrice('100000');
                          setMaxPrice('199999');
                        } else if (range.label === 'UGX 200,000 – 499,999') {
                          setMinPrice('200000');
                          setMaxPrice('499999');
                        }
                      }}
                    >
                      {range.label}
                    </button>
                  ))}
                </div>
                <div className="field-row" data-what="field-row">
                  <div className="field" data-what="field">
                    <label className="field-label" htmlFor="filterMinPrice">Min rent</label>
                    <input
                      id="filterMinPrice"
                      className="input"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={minPrice}
                      onChange={(e) => { setMinPrice(e.target.value); setPage(1); }}
                    />
                  </div>
                  <div className="field" data-what="field">
                    <label className="field-label" htmlFor="filterMaxPrice">Max rent</label>
                    <input
                      id="filterMaxPrice"
                      className="input"
                      type="number"
                      min={0}
                      placeholder="No max"
                      value={maxPrice}
                      onChange={(e) => { setMaxPrice(e.target.value); setPage(1); }}
                    />
                  </div>
                </div>
              </div>

              <div className="filter-group" data-what="group">
                <h3 className="group-title">Features</h3>
                <label className="chip-toggle">
                  <input type="checkbox" checked={furnished} onChange={(e) => { setFurnished(e.target.checked); setPage(1); }} />
                  <span className="chip-toggle-label">Furnished</span>
                </label>
                <label className="chip-toggle">
                  <input type="checkbox" checked={selfContained} onChange={(e) => { setSelfContained(e.target.checked); setPage(1); }} />
                  <span className="chip-toggle-label">Self-contained</span>
                </label>
                <label className="chip-toggle">
                  <input type="checkbox" checked={shortStay} onChange={(e) => { setShortStay(e.target.checked); setPage(1); }} />
                  <span className="chip-toggle-label">Short-stay available</span>
                </label>
              </div>
            </div>

            <div className="filter-footer" data-what="footer">
              <button type="button" className="filter-apply btn btn-primary" onClick={() => setPage(1)}>
                <Icon name="funnel" size={14} aria-hidden="true" /> Apply filters
              </button>
              <button type="button" className="filter-reset btn btn-ghost" onClick={() => { setQ(''); setTown(''); setCategoryId(''); setBedrooms(''); setMinPrice(''); setMaxPrice(''); setFurnished(false); setSelfContained(false); setShortStay(false); setPage(1); }}>
                <Icon name="arrowDown" size={14} aria-hidden="true" /> Reset
              </button>
            </div>
          </aside>

          {/* Results area */}
          <main className="search-results" data-what="results">
            <div className="results-toolbar" data-what="toolbar">
              <div className="results-count" data-what="count">
                {loading ? <span className="count-skeleton">—</span> : <span><strong data-what="num">{total}</strong> {total === 1 ? 'listing' : 'listings'} found</span>}
              </div>
              <div className="results-controls" data-what="controls">
                <label className="sort-select">
                  <span className="sort-label">Sort: <span data-what="sortLabel">{SORT_OPTIONS.find((o) => o.value === sort)?.label ?? 'Best match'}</span></span>
                  <select
                    className="input select"
                    value={sort}
                    onChange={(e) => { setSort(e.target.value as SearchSort); setPage(1); }}
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <div className="view-toggle" data-what="toggle">
                  <button
                    type="button"
                    className={classNames('toggle-btn', !viewMode && 'active')}
                    onClick={() => setViewMode(false)}
                    aria-label="List view"
                    aria-pressed={!viewMode}
                  >
                    <Icon name="list" size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={classNames('toggle-btn', viewMode && 'active')}
                    onClick={() => setViewMode(true)}
                    aria-label="Grid view"
                    aria-pressed={viewMode}
                  >
                    <Icon name="grid" size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active filters summary */}
            {hasActiveFilters && (
              <div className="active-filters" data-what="active">
                {q && <span className="active-filter"><Icon name="search" size={12} aria-hidden="true" /> {q}</span>}
                {town && <span className="active-filter"><Icon name="location" size={12} aria-hidden="true" /> {UGANDA_TOP_TOWNS.find((t) => t.slug === town)?.name ?? town}</span>}
                {categoryId && <span className="active-filter"><Icon name="tag" size={12} aria-hidden="true" /> {CATEGORY_OPTIONS.find((c) => c.id === categoryId)?.name ?? categoryId}</span>}
                {bedrooms && <span className="active-filter"><Icon name="rooms" size={12} aria-hidden="true" /> {BEDROOM_OPTIONS.find((b) => String(b.value) === bedrooms)?.label ?? `${bedrooms} bedrooms`}</span>}
                {(minPrice || maxPrice) && <span className="active-filter"><Icon name="money" size={12} aria-hidden="true" /> UGX {minPrice || '0'} – {maxPrice || '∞'}</span>}
                {furnished && <span className="active-filter">Furnished</span>}
                {selfContained && <span className="active-filter">Self-contained</span>}
                {shortStay && <span className="active-filter">Short-stay available</span>}
                <button type="button" className="active-filter-clear" onClick={() => { setQ(''); setTown(''); setCategoryId(''); setBedrooms(''); setMinPrice(''); setMaxPrice(''); setFurnished(false); setSelfContained(false); setShortStay(false); setPage(1); }}>
                  <Icon name="x" size={12} aria-hidden="true" /> Clear
                </button>
              </div>
            )}

            {error && (
              <div className="search-error" data-what="error">
                <Icon name="warning" size={18} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="results-grid loading" data-what="grid">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="result-card skeleton card" data-what={`skeleton-${i}`}>
                    <div className="skeleton-media" style={{ height: 150 }}></div>
                    <div className="skeleton-body" style={{ padding: '12px 14px' }}>
                      <div className="skeleton-line" style={{ width: '40%', height: 10, marginBottom: 6 }}></div>
                      <div className="skeleton-line" style={{ width: '70%', height: 14, marginBottom: 6 }}></div>
                      <div className="skeleton-line" style={{ width: '90%', height: 10 }}></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : results.length === 0 ? (
              <div className="empty-state" data-what="empty">
                <Icon name="search" size={36} aria-hidden="true" />
                <h2 className="empty-title">No listings found</h2>
                <p className="empty-desc">Try relaxing the filters or search a different town.</p>
                <button type="button" className="btn btn-primary" onClick={() => { setQ(''); setTown(''); setCategoryId(''); setBedrooms(''); setMinPrice(''); setMaxPrice(''); setFurnished(false); setSelfContained(false); setShortStay(false); setPage(1); }}>
                  <Icon name="arrowDown" size={14} aria-hidden="true" /> Reset filters
                </button>
              </div>
            ) : (
              <div className={classNames('results-grid', viewMode ? 'grid' : 'list')} data-what="gridList">
                {results.map((listing) => (
                  <Link
                    key={listing.id}
                    to={`/listing/${listing.slug}`}
                    className={classNames('result-card card', viewMode ? 'grid-card' : 'list-card')}
                    data-what={`listing-${listing.id}`}
                  >
                    <div className="result-media">
                      <img src={`assets/${listing.image}`} alt={listing.title} loading="lazy" width={240} height={150} className="result-media-img" />
                      <div className="result-price" data-what="price" style={{ color: priceColor(listing.rentAmount) }}>
                        {formatPrice(listing.rentAmount)}/{listing.rentPeriod}
                      </div>
                      {listing.rating != null && (
                        <div className="result-rating" data-what="rating" style={{ color: 'var(--color-warning)' }}>
                          <Icon name="star" size={11} aria-hidden="true" /> {listing.rating}
                        </div>
                      )}
                    </div>
                    <div className="result-body">
                      <div className="result-meta" data-what="meta">
                        <span className="result-town" data-what="town">{listing.town}</span>
                        <span className="result-type" data-what="type">{CATEGORY_OPTIONS.find((c) => c.id === listing.categoryId)?.name ?? listing.categoryId}</span>
                      </div>
                      <h3 className="result-title" data-what="title">{highlightTerm(listing.title, q)}</h3>
                      <p className="result-desc" data-what="desc">{highlightTerm(truncate(listing.description, 90), q)}</p>
                      {viewMode && (
                        <div className="result-tags" data-what="tags">
                          <span className="badge badge-sm badge-neutral">{CATEGORY_OPTIONS.find((c) => c.id === listing.categoryId)?.name ?? listing.categoryId}</span>
                          <span className="badge badge-sm badge-neutral"><Icon name="location" size={11} aria-hidden="true" /> {listing.town}</span>
                        </div>
                      )}
                    </div>
                    {!viewMode && (
                      <div className="result-footer" data-what="footer">
                        <div className="result-footer-meta">
                          <span className="result-date" data-what="date"><Icon name="calendar" size={11} aria-hidden="true" /> {listing.createdAt}</span>
                        </div>
                        <span className="result-link" data-what="link">View details <Icon name="arrowRight" size={12} aria-hidden="true" /></span>
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            )}

            {!loading && results.length > 0 && (
              <div className="pagination" data-what="pagination">
                <span className="pagination-info" data-what="info">Page {page} · Showing {results.length} of {total}</span>
                <div className="pagination-controls" data-what="controls">
                  <button
                    type="button"
                    className="pagination-btn"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <Icon name="chevronLeft" size={14} aria-hidden="true" /> Previous
                  </button>
                  <span className="pagination-page" data-what="page">Page {page}</span>
                  <button
                    type="button"
                    className="pagination-btn"
                    disabled={results.length < total}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next <Icon name="chevronRight" size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
      <style>{`
        .search-page { padding-top: var(--space-6); padding-bottom: var(--space-16); max-width: 1100px; }
        .search-header { margin-bottom: var(--space-5); }
        .breadcrumb { display: flex; align-items: center; gap: var(--space-2); font-size: 0.85rem; color: var(--color-muted); margin-bottom: var(--space-3); }
        .breadcrumb a { color: var(--color-primary-dark); text-decoration: none; }
        .breadcrumb a:hover { text-decoration: underline; }
        .page-title { font-size: 1.6rem; margin-bottom: var(--space-2); }
        .page-sub { color: var(--color-muted); }
        .search-layout { display: grid; grid-template-columns: 1fr; gap: var(--space-5); }
        @media (min-width: 820px) { .search-layout { grid-template-columns: 260px 1fr; } }
        .filter-sidebar { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4); box-shadow: var(--shadow-sm); height: fit-content; }
        .filter-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); }
        .filter-title { font-size: 1rem; margin: 0; }
        .filter-clear { background: transparent; border: none; color: var(--color-danger); font-size: 0.78rem; cursor: pointer; font-family: inherit; padding: 0; }
        .filter-clear:hover { text-decoration: underline; }
        .filter-groups { display: flex; flex-direction: column; gap: var(--space-5); }
        .filter-group { border-top: 1px solid var(--color-border); padding-top: var(--space-4); }
        .filter-group:first-child { border-top: none; padding-top: 0; }
        .group-title { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-muted); font-weight: 700; margin: 0 0 var(--space-3); }
        .field { margin-bottom: var(--space-3); display: flex; flex-direction: column; gap: var(--space-1); }
        .field-row { display: grid; grid-template-columns: 1fr; gap: var(--space-2); margin-bottom: var(--space-3); }
        .field-label { font-size: 0.78rem; font-weight: 600; margin: 0; }
        .input, .select { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: var(--space-2) var(--space-3); font-size: 0.85rem; font-family: inherit; color: var(--color-ink); outline: none; }
        .input:focus, .select:focus { border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(11,110,79,0.10); }
        .select { appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235c6b65' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 8px center; padding-right: 24px; cursor: pointer; }
        .price-ranges { display: flex; flex-direction: column; gap: var(--space-2); }
        .price-range-chip { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: var(--space-2) var(--space-3); font-size: 0.78rem; text-align: left; cursor: pointer; transition: background 150ms ease, border-color 150ms ease, color 150ms ease; color: var(--color-ink); }
        .price-range-chip:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }
        .price-range-chip.active { background: rgba(11,110,79,0.10); border-color: var(--color-primary); color: var(--color-primary-dark); font-weight: 600; }
        .price-range-chip.quasi { color: var(--color-primary-dark); font-weight: 600; }
        .chip-toggle { display: inline-flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: var(--color-card); cursor: pointer; font-size: 0.8rem; font-weight: 500; color: var(--color-ink); transition: background 150ms ease, border-color 150ms ease; font-family: inherit; }
        .chip-toggle:hover { border-color: var(--color-primary); }
        .chip-toggle input { accent-color: var(--color-primary); }
        .chip-toggle input:checked + .chip-toggle-label { color: var(--color-primary-dark); }
        .filter-footer { margin-top: var(--space-5); padding-top: var(--space-4); border-top: 1px solid var(--color-border); display: flex; gap: var(--space-2); }
        .filter-apply { flex: 1; }
        .filter-reset { flex-shrink: 0; }
        .btn { display: inline-flex; align-items: center; gap: 6px; padding: var(--space-2) var(--space-4); border-radius: var(--radius-sm); font-size: 0.8rem; font-weight: 600; border: 1px solid transparent; cursor: pointer; font-family: inherit; transition: background 150ms ease, color 150ms ease, border-color 150ms ease; }
        .btn-primary { background: var(--color-primary); color: white; border-color: var(--color-primary); }
        .btn-primary:hover { background: var(--color-primary-dark); border-color: var(--color-primary-dark); }
        .btn-ghost { background: transparent; color: var(--color-ink); border-color: var(--color-border); }
        .btn-ghost:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }
        .search-results { min-width: 0; display: flex; flex-direction: column; gap: var(--space-4); }
        .results-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
        .results-count { font-size: 0.85rem; color: var(--color-muted); }
        .results-count strong { color: var(--color-ink); }
        .count-skeleton { color: var(--color-border); }
        .results-controls { display: flex; align-items: center; gap: var(--space-3); }
        .sort-select { display: flex; align-items: center; gap: var(--space-2); }
        .sort-label { font-size: 0.8rem; color: var(--color-muted); }
        .view-toggle { display: flex; gap: 4px; background: var(--color-bg); padding: 4px; border-radius: var(--radius-sm); }
        .toggle-btn { background: transparent; border: none; padding: 6px; color: var(--color-muted); cursor: pointer; border-radius: var(--radius-sm); transition: background 150ms ease, color 150ms ease; }
        .toggle-btn:hover { color: var(--color-ink); }
        .toggle-btn.active { background: var(--color-card); color: var(--color-primary-dark); box-shadow: var(--shadow-sm); }
        .active-filters { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; padding: var(--space-3); background: var(--color-bg); border-radius: var(--radius); border: 1px solid var(--color-border); }
        .active-filter { display: inline-flex; align-items: center; gap: 4px; font-size: 0.72rem; padding: 3px 8px; background: rgba(11,110,79,0.08); color: var(--color-primary-dark); border-radius: var(--radius-pill); }
        .active-filter-clear { background: transparent; border: 1px solid var(--color-border); border-radius: var(--radius-pill); padding: 3px 8px; font-size: 0.65rem; color: var(--color-muted); cursor: pointer; margin-left: auto; font-family: inherit; transition: background 150ms ease, color 150ms ease; }
        .active-filter-clear:hover { background: var(--color-card); color: var(--color-danger); border-color: var(--color-danger); }
        .search-error { display: flex; align-items: center; gap: var(--space-2); font-size: 0.85rem; color: var(--color-danger); padding: var(--space-3); background: rgba(196,69,45,0.08); border-radius: var(--radius); }
        .results-grid { display: grid; grid-template-columns: 1fr; gap: var(--space-3); }
        .results-grid.grid { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
        .results-grid.list { grid-template-columns: 1fr; }
        .result-card { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); overflow: hidden; text-decoration: none; color: inherit; display: flex; flex-direction: column; transition: border-color 150ms ease, box-shadow 150ms ease; box-shadow: var(--shadow-sm); }
        .result-card:hover { border-color: var(--color-primary); box-shadow: 0 6px 16px rgba(11,110,79,0.10); }
        .result-media { position: relative; aspect-ratio: 8/5; background: var(--color-bg); }
        .result-media-img { width: 100%; height: 100%; object-fit: cover; }
        .result-price { position: absolute; left: var(--space-3); bottom: var(--space-3); font-size: 0.8rem; font-weight: 700; background: rgba(0,0,0,0.55); color: white; padding: 3px 8px; border-radius: var(--radius-pill); backdrop-filter: blur(2px); }
        .result-rating { position: absolute; right: var(--space-3); top: var(--space-3); background: rgba(0,0,0,0.55); color: white; padding: 2px 8px; border-radius: var(--radius-pill); font-size: 0.7rem; display: flex; align-items: center; gap: 3px; backdrop-filter: blur(2px); }
        .result-body { padding: var(--space-3) var(--space-4); display: flex; flex-direction: column; gap: var(--space-1); }
        .result-meta { display: flex; justify-content: space-between; align-items: center; font-size: 0.72rem; }
        .result-town { color: var(--color-muted); }
        .result-type { color: var(--color-primary-dark); font-weight: 600; }
        .result-title { font-size: 0.85rem; margin: 0; line-height: 1.3; }
        .result-desc { font-size: 0.75rem; color: var(--color-muted); margin: 0; }
        .result-tags { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-1); }
        .result-footer { padding: var(--space-2) var(--space-4); display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--color-border); margin-top: auto; font-size: 0.75rem; }
        .result-footer-meta { font-size: 0.72rem; color: var(--color-muted); }
        .result-date { display: flex; align-items: center; gap: 3px; }
        .result-link { color: var(--color-primary-dark); font-weight: 600; }
        .badge { display: inline-flex; align-items: center; gap: 3px; padding: 2px 6px; border-radius: var(--radius-pill); font-size: 0.6rem; font-weight: 600; }
        .badge-sm { font-size: 0.55rem; padding: 1px 5px; }
        .badge-neutral { background: var(--color-bg); color: var(--color-muted); }
        .empty-state { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-12) var(--space-6); text-align: center; display: flex; flex-direction: column; align-items: center; gap: var(--space-3); color: var(--color-muted); }
        .empty-title { font-size: 1.1rem; color: var(--color-ink); margin: 0; }
        .empty-desc { max-width: 320px; margin: 0; }
        .pagination { display: flex; justify-content: space-between; align-items: center; padding: var(--space-4) 0; border-top: 1px solid var(--color-border); margin-top: var(--space-4); }
        .pagination-info { font-size: 0.8rem; color: var(--color-muted); }
        .pagination-controls { display: flex; align-items: center; gap: var(--space-2); }
        .pagination-btn { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: var(--space-2) var(--space-3); font-size: 0.8rem; font-weight: 500; color: var(--color-ink); cursor: pointer; font-family: inherit; display: inline-flex; align-items: center; gap: 4px; transition: background 150ms ease, border-color 150ms ease, color 150ms ease; }
        .pagination-btn:hover:not(:disabled) { border-color: var(--color-primary); color: var(--color-primary-dark); }
        .pagination-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .pagination-page { font-size: 0.8rem; color: var(--color-muted); }
        .results-grid.loading { }
        .skeleton-media { background: var(--color-border); border-radius: var(--radius-sm); }
        .skeleton-body { }
        .skeleton-line { background: var(--color-border); border-radius: 4px; }
        @media (max-width: 820px) { .filter-sidebar { position: relative; }
        .search-layout { }
        }
      `}</style>
    </>
  );
}

function buildQueryString(params: SearchParams): string {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.town) qs.set('town', params.town);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  if (params.bedrooms) qs.set('bedrooms', String(params.bedrooms));
  if (params.minPrice) qs.set('minPrice', String(params.minPrice));
  if (params.maxPrice) qs.set('maxPrice', String(params.maxPrice));
  if (params.furnished) qs.set('furnished', 'true');
  if (params.selfContained) qs.set('selfContained', 'true');
  if (params.shortStay) qs.set('shortStay', 'true');
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  return qs.toString();
}
