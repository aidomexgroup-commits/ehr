import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from './LayoutShell';
import { getFeaturedListings, type Listing } from '@/lib/api';
import { UGANDA_TOP_TOWNS, locationLabel } from '@/lib/locations';
import { formatPrice, classNames, truncate, priceColor } from '@/lib/format';
import { ROUTES } from '@/lib/config';
import { useNavigate } from 'react-router-dom';
import { CATEGORY_GROUPS } from '@/lib/categories';
import { COMPANY, CONTACT } from '@/lib/company';

// Curated sample data used until the Worker API is live. The approved logo and
// supplied property photos are the primary visual content for the homepage.
// Free stock photos (Unsplash and Pexels) downloaded to /assets/houses/.
const SAMPLE_GALLERY = [
  { src: '/assets/houses/hero-1.jpg', alt: 'House with warm lights at dusk' },
  { src: '/assets/houses/hero-2.jpg', alt: 'Detached house at sunset' },
  { src: '/assets/houses/hero-3.jpg', alt: 'Family house with a driveway' },
  { src: '/assets/houses/hero-4.jpg', alt: 'House on a quiet street' },
  { src: '/assets/houses/hero-5.jpg', alt: 'Modern home with a garden' },
  { src: '/assets/houses/hero-6.jpg', alt: 'Rental home near trees' },
];

const SAMPLE_SHOWCASE = [
  { src: '/assets/houses/showcase-1.jpg', alt: 'House exterior with a green lawn' },
  { src: '/assets/houses/showcase-2.jpg', alt: 'Family home with a garage' },
  { src: '/assets/houses/showcase-3.jpg', alt: 'Home with a large garden' },
];

const SAMPLE_FEATURED: Listing[] = [
  {
    id: 'sample-rental-golden-hour-row-houses',
    slug: 'self-contained-room-near-town',
    title: 'Self-contained room near town',
    description: 'A well-located self-contained room with running water and electricity. Close to town centre and public transport. Clean compound with security.',
    image: 'houses/featured-1.jpg',
    rentAmount: 450000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'self-contained',
    rating: 4.5,
    createdAt: '2024-08-12',
  },
  {
    id: 'sample-rental-golden-hour-hillside-settlement',
    slug: 'single-room-kireka',
    title: 'Single room in Kireka',
    description: 'A single room in a quiet area near schools and a market. Good for a student or first jobholder.',
    image: 'houses/featured-2.jpg',
    rentAmount: 350000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'single-room',
    rating: 4.2,
    createdAt: '2024-08-10',
  },
  {
    id: 'sample-rental-colorful-self-contained-urban-home-2',
    slug: 'two-bedroom-bwaise',
    title: 'Two-bedroom house near Bwaise',
    description: 'A two-bedroom house with a sitting room, store and compound. Close to a road with easy access.',
    image: 'houses/featured-3.jpg',
    rentAmount: 1200000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'two-bedroom',
    rating: 4.7,
    createdAt: '2024-08-05',
  },
  {
    id: 'sample-studio-mpererwe',
    slug: 'studio-mpererwe',
    title: 'Studio in Mpererwe',
    description: 'A modern studio with kitchenette and sitting area. Short walk to the main road.',
    image: 'houses/featured-4.jpg',
    rentAmount: 700000,
    rentPeriod: 'month',
    town: 'Kampala',
    categoryId: 'studio',
    rating: 4.3,
    createdAt: '2024-08-01',
  },
];

const PRICE_CHIPS = [
  { label: 'Under UGX 50,000', value: 'under-50k' },
  { label: 'UGX 50,000 – 99,999', value: '50k-99k' },
  { label: 'UGX 100,000 – 199,999', value: '100k-199k' },
  { label: 'UGX 200,000+', value: '200k+' },
];

export const SAMPLE_FEATURED_LISTINGS = SAMPLE_FEATURED;

export function HomePage() {
  const navigate = useNavigate();
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [featured, setFeatured] = useState<Listing[]>(SAMPLE_FEATURED);
  const [loading, setLoading] = useState(false);
  const [priceFilter, setPriceFilter] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getFeaturedListings()
      .then((listings) => {
        if (!cancelled) {
          const next = Array.isArray(listings) && listings.length > 0 ? listings : SAMPLE_FEATURED;
          setFeatured(next);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFeatured(SAMPLE_FEATURED);
          setLoading(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const gallery = loading ? [SAMPLE_GALLERY[0]] : SAMPLE_GALLERY;

  function handleQuickSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const keys = ['q', 'town', 'categoryId', 'bedrooms', 'minPrice', 'maxPrice'] as const;
    keys.forEach((key) => {
      const value = String(data.get(key) ?? '').trim();
      if (value) params.set(key, value);
    });
    navigate(`${ROUTES.EXPLORE}${params.size ? `?${params.toString()}` : ''}`);
  }

  return (
    <>
      <NavBar />
      <div className="home-page container">
        {/* Hero */}
        <section className="hero" data-what="hero">
          <div className="hero-media" data-what="media">
            {gallery.map((item, i) => (
              <div key={i} className={classNames('hero-frame', i === galleryIndex && 'active')} data-what={`frame-${i}`}>
                <img src={item.src} alt={item.alt} loading={i === galleryIndex ? 'eager' : 'lazy'} width={1200} height={700} className="hero-img" data-what="img" />
                <div className="hero-overlay" data-what="overlay"></div>
              </div>
            ))}
            <div className="hero-badge" data-what="badge">
              <Icon name="home" size={16} aria-hidden="true" />
              <span>Erikot Properties · a product of Aidomex Group Ltd</span>
            </div>
            <button className="hero-arrows hero-arrow-left" data-what="arrow" onClick={() => setGalleryIndex((prev) => (prev > 0 ? prev - 1 : SAMPLE_GALLERY.length - 1))} aria-label="Previous photo">
              <Icon name="chevronLeft" size={18} aria-hidden="true" />
            </button>
            <button className="hero-arrows hero-arrow-right" data-what="arrow" onClick={() => setGalleryIndex((prev) => (prev < SAMPLE_GALLERY.length - 1 ? prev + 1 : 0))} aria-label="Next photo">
              <Icon name="chevronRight" size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="hero-content" data-what="content">
            <h1 className="hero-title" data-what="title">Discover. Match. Rent. Buy. Manage.</h1>
            <p className="hero-sub" data-what="sub">One unified property platform: verified listings, smart matches for your requirements, secure payments and full management across Uganda.</p>
            <div className="hero-cta" data-what="cta">
              <Link to={ROUTES.MARKETPLACE} className="btn btn-primary btn-lg" data-what="explore">
                <Icon name="search" size={18} aria-hidden="true" /> Discover Properties
              </Link>
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-secondary btn-lg" data-what="post">
                <Icon name="plus" size={18} aria-hidden="true" /> Post a Property
              </Link>
            </div>
          </div>
        </section>

        {/* Image-led category grid */}
        <section className="home-categories" data-what="categories">
          <div className="home-categories-header">
            <div>
              <h2 className="section-title">Browse by category</h2>
              <p className="section-sub">Affordable rooms, homes, short stays and business premises.</p>
            </div>
            <Link to={ROUTES.CATEGORIES} className="btn btn-secondary btn-sm">
              All categories <Icon name="chevronRight" size={14} aria-hidden="true" />
            </Link>
          </div>
          {CATEGORY_GROUPS.map((group) => (
            <div key={group.id} className="home-category-group">
              <h3 className="home-category-group-title">{group.title}</h3>
              <div className="home-category-grid">
                {group.categories.slice(0, group.id === 'residential' ? 8 : 4).map((category) => (
                  <Link
                    key={category.slug}
                    to={`${ROUTES.EXPLORE}?categoryId=${encodeURIComponent(category.slug)}`}
                    className="home-category-card"
                  >
                    <img src={category.image} alt={category.imageAlt} loading="lazy" width={220} height={140} className="home-category-img" />
                    <span className="home-category-label">{category.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* Short introduction */}
        <section className="home-about" data-what="about">
          <div className="home-about-copy">
            <h2 className="section-title">A product of {COMPANY.name}</h2>
            <p>
              {COMPANY.product} makes rental housing easier to find across Uganda, with a focus on
              affordable rooms and homes. Browse clear prices, search by location and contact
              landlords and agents directly.
            </p>
            <div className="home-about-actions">
              <Link to={ROUTES.ABOUT} className="btn btn-secondary btn-sm">About ERIKOT PROPERTIES</Link>
              <a href={CONTACT.phoneTel} className="btn btn-ghost btn-sm">
                <Icon name="phone" size={14} aria-hidden="true" /> {CONTACT.phoneDisplay}
              </a>
            </div>
          </div>
          <img src="/assets/houses/about.jpg" alt="Family home with a large lawn" loading="lazy" width={420} height={260} className="home-about-img" />
        </section>

        {/* Trust strip */}
        <section className="trust-strip" data-what="trust">
          <div className="trust-item" data-what="item">
            <Icon name="ugx" size={22} aria-hidden="true" />
            <span className="trust-label">UGX pricing</span>
            <span className="trust-desc">All prices in Ugandan shillings</span>
          </div>
          <div className="trust-item" data-what="item">
            <Icon name="location" size={22} aria-hidden="true" />
            <span className="trust-label">Across Uganda</span>
            <span className="trust-desc">Kampala, Wakiso, Mukono and beyond</span>
          </div>
          <div className="trust-item" data-what="item">
            <Icon name="shield" size={22} aria-hidden="true" />
            <span className="trust-label">Moderated listings</span>
            <span className="trust-desc">Public listings are reviewed before they go live</span>
          </div>
          <div className="trust-item" data-what="item">
            <Icon name="message" size={22} aria-hidden="true" />
            <span className="trust-label">Phone & WhatsApp</span>
            <span className="trust-desc">Contact landlords without sharing your number</span>
          </div>
        </section>

        {/* Search panel */}
        <section className="search-panel" data-what="search">
          <h2 className="panel-title" data-what="title">Browse affordable rentals</h2>
          <p className="panel-sub" data-what="sub">Search by location, property type, rooms or rent range.</p>

          <form className="search-form card" onSubmit={handleQuickSearch}>
            <div className="search-field" data-what="field">
              <label className="field-label" htmlFor="searchQuery">What are you looking for?</label>
              <div className="search-input-row" data-what="input-row">
                <input id="searchQuery" name="q" className="input" type="text" placeholder="e.g. self-contained room in Kireka" data-what="input" />
                <button type="submit" className="btn btn-primary" data-what="submit"><Icon name="search" size={16} aria-hidden="true" /></button>
              </div>
            </div>
            <div className="search-field" data-what="field">
              <label className="field-label" htmlFor="searchLocation">Location</label>
              <select id="searchLocation" name="town" className="input select" defaultValue="" data-what="select">
                <option value="">All locations</option>
                {UGANDA_TOP_TOWNS.map((town) => (
                  <option key={town.slug} value={town.slug}>{town.name}</option>
                ))}
              </select>
            </div>
            <div className="search-field" data-what="field">
              <label className="field-label" htmlFor="searchCategory">Property type</label>
              <select id="searchCategory" name="categoryId" className="input select" defaultValue="" data-what="select">
                <option value="">All property types</option>
                <option value="self-contained">Self-contained</option>
                <option value="single-room">Single room</option>
                <option value="double-room">Double room</option>
                <option value="shared-accommodation">Shared accommodation</option>
                <option value="bedsitter">Bedsitter</option>
                <option value="studio">Studio</option>
                <option value="one-bedroom">One-bedroom</option>
                <option value="two-bedroom">Two-bedroom</option>
                <option value="three-bedroom">Three-bedroom</option>
              </select>
            </div>
            <div className="search-field" data-what="field">
              <label className="field-label" htmlFor="searchRooms">Rooms</label>
              <select id="searchRooms" name="bedrooms" className="input select" defaultValue="" data-what="select">
                <option value="">Any rooms</option>
                <option value="1">1 room</option>
                <option value="2">2 rooms</option>
                <option value="3">3 rooms</option>
                <option value="4">4+ rooms</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div className="search-field" data-what="field" style={{ flex: '1 1 220px' }}>
                <label className="field-label" htmlFor="searchMinPrice">Min rent (UGX)</label>
                <input id="searchMinPrice" name="minPrice" className="input" type="number" min={0} placeholder="0" data-what="input" />
              </div>
              <div className="search-field" data-what="field" style={{ flex: '1 1 220px' }}>
                <label className="field-label" htmlFor="searchMaxPrice">Max rent (UGX)</label>
                <input id="searchMaxPrice" name="maxPrice" className="input" type="number" min={0} placeholder="No max" data-what="input" />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} data-what="search-btn">
              <Icon name="search" size={18} aria-hidden="true" /> Search rentals
            </button>
          </form>

          <div className="price-chips" data-what="chips">
            <p className="price-chips-label" data-what="label">Quick rent ranges</p>
            <div className="price-chips-grid" data-what="grid">
              {PRICE_CHIPS.map((chip) => (
                <button key={chip.value} type="button" className={classNames('price-chip', priceFilter === chip.value && 'active')} onClick={() => { setPriceFilter(priceFilter === chip.value ? null : chip.value); }}>
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Featured listings */}
        <section className="featured-section" data-what="featured">
          <div className="featured-header" data-what="header">
            <div style={{ flex: '1' }}>
              <h2 className="section-title" data-what="title">Featured listings</h2>
              <p className="section-sub" data-what="sub">Well-located rentals in Kampala and beyond.</p>
            </div>
            <Link to={ROUTES.EXPLORE} className="featured-link btn btn-secondary btn-sm" data-what="link">
              See all <Icon name="chevronRight" size={14} aria-hidden="true" />
            </Link>
          </div>
          <p className="featured-aside" data-what="aside">Curated sample listings are shown while the marketplace backend is being built.</p>
          {loading ? (
            <div className="featured-grid loading" data-what="grid">
              {[1, 2, 3].map((i) => (
                <div key={i} className="featured-card skeleton card" data-what={`skeleton-${i}`}>
                  <div className="skeleton-media" style={{ height: 150 }}></div>
                  <div className="skeleton-body" style={{ padding: '16px 20px' }}>
                    <div className="skeleton-line" style={{ width: '60%', height: 12, marginBottom: 8 }}></div>
                    <div className="skeleton-line" style={{ width: '80%', height: 16, marginBottom: 8 }}></div>
                    <div className="skeleton-line" style={{ width: '90%', height: 12 }}></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="featured-grid" data-what="grid">
              {featured.slice(0, 3).map((listing) => (
                <Link key={listing.id} to={`/listing/${listing.slug}`} className="featured-card card" data-what={`listing-${listing.id}`}>
                  <div className="featured-media">
                    <img src={`/assets/${listing.image}`} alt={listing.title} loading="lazy" width={240} height={150} className="featured-media-img" />
                    <div className="featured-price" data-what="price" style={{ color: priceColor(listing.rentAmount) }}>
                      {formatPrice(listing.rentAmount)}/{listing.rentPeriod}
                    </div>
                  </div>
                  <div className="featured-body">
                    <div className="featured-meta" data-what="meta">
                      <span className="featured-town" data-what="town">{locationLabel(listing.town as string | undefined) ?? listing.town}</span>
                      <span className="featured-rating" data-what="rating" style={{ color: 'var(--color-warning)' }}>
                        <Icon name="star" size={11} aria-hidden="true" /> {listing.rating ?? 4.0}
                      </span>
                    </div>
                    <h3 className="featured-title" data-what="title">{listing.title}</h3>
                    <p className="featured-desc" data-what="desc">{truncate(listing.description, 90)}</p>
                    <div className="featured-tags" data-what="tags">
                      <span className="badge badge-sm badge-neutral">{listing.categoryId === 'single-room' ? 'Single room' : listing.categoryId === 'self-contained' ? 'Self-contained' : listing.categoryId === 'two-bedroom' ? 'Two-bedroom' : 'Rental'}</span>
                      <span className="badge badge-sm badge-neutral"><Icon name="location" size={11} aria-hidden="true" /> {listing.town}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Gallery / visual showcase */}
        <section className="gallery-section" data-what="gallery">
          <div className="gallery-header" data-what="header">
            <h2 className="section-title" data-what="title">Ugandan homes and spaces</h2>
            <p className="section-sub" data-what="sub">Illustrative photos of homes and spaces.</p>
          </div>
          <div className="gallery-grid card" style={{ background: 'var(--color-bg)', borderRadius: '14px', padding: 4 }}>
            {SAMPLE_SHOWCASE.map((item, i) => (
              <div key={i} className="gallery-item" data-what={`item-${i}`}>
                <img src={item.src} alt={item.alt} loading="lazy" width={400} height={260} className="gallery-img" />
                <div className="gallery-caption" data-what="caption">{item.alt}</div>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="how-section" data-what="how">
          <div className="how-header" data-what="header">
            <h2 className="section-title" data-what="title">How it works</h2>
            <p className="section-sub" data-what="sub">Simple steps to find, contact and rent a home.</p>
          </div>
          <div className="how-grid" data-what="grid">
            <div className="how-card card" data-what="card-1">
              <div className="how-number">1</div>
              <h3 className="how-title">Search or browse</h3>
              <p className="how-desc">Filter by town, property type, rooms or rent. We show results in UGX with the rent period shown clearly.</p>
              <Link to={ROUTES.SEARCH} className="how-link btn btn-secondary btn-sm" data-what="link">Search rentals <Icon name="chevronRight" size={12} aria-hidden="true" /></Link>
            </div>
            <div className="how-card card" data-what="card-2">
              <div className="how-number">2</div>
              <h3 className="how-title">View details & photos</h3>
              <p className="how-desc">Open a listing to see the full description, photos, facilities, location and contact options.</p>
              <Link to={ROUTES.LISTING.replace(':slug', 'self-contained-room-near-town')} className="how-link btn btn-secondary btn-sm" data-what="link">View a listing <Icon name="chevronRight" size={12} aria-hidden="true" /></Link>
            </div>
            <div className="how-card card" data-what="card-3">
              <div className="how-number">3</div>
              <h3 className="how-title">Contact the owner</h3>
              <p className="how-desc">Call, message on WhatsApp or email the landlord. You do not need to share your number to get started.</p>
              <Link to={ROUTES.EXPLORE} className="how-link btn btn-secondary btn-sm" data-what="link">Browse more <Icon name="chevronRight" size={12} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="home-cta" data-what="cta">
          <div className="cta-card">
            <div>
              <h2 className="cta-title">Ready to list a property?</h2>
              <p className="cta-desc">Post a rental, publish a housing request or share a housing-related update with landlords and renters across Uganda.</p>
            </div>
            <div className="cta-actions">
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary btn-lg"><Icon name="plus" size={20} aria-hidden="true" /> Post a property</Link>
              <Link to={ROUTES.POST_REQUEST} className="btn btn-secondary btn-lg"><Icon name="message" size={20} aria-hidden="true" /> Post a request</Link>
            </div>
          </div>
        </section>
      </div>
      <LayoutShell />
      <style>{`\
        .home-page { padding-top: var(--space-5); padding-bottom: var(--space-14); }\
        .hero { position: relative; margin-bottom: var(--space-10); }\
        .hero-media { position: relative; border-radius: 18px; overflow: hidden; aspect-ratio: 1200/700; background: var(--color-bg); width: 100%; min-height: 280px; }\
        .hero-frame { position: absolute; inset: 0; opacity: 0; transition: opacity 600ms ease; }\
        .hero-frame.active { opacity: 1; }\
        .hero-img { width: 100%; height: 100%; object-fit: cover; }\
        .hero-overlay { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10,10,10,0.25) 0%, rgba(10,10,10,0.55) 100%); }\
        .hero-badge { position: absolute; top: 18px; left: 18px; background: rgba(0,0,0,0.45); color: white; padding: 6px 12px; border-radius: 999px; display: inline-flex; align-items: center; gap: 6px; font-size: 0.75rem; backdrop-filter: blur(2px); }\
        .hero-arrows { position: absolute; top: 50%; transform: translateY(-50%); background: rgba(0,0,0,0.45); color: white; border: none; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; backdrop-filter: blur(2px); transition: background 150ms ease; }\
        .hero-arrows:hover { background: rgba(0,0,0,0.7); }\
        .hero-arrow-left { left: 14px; }\
        .hero-arrow-right { right: 14px; }\
        .hero-content { position: absolute; left: 0; right: 0; bottom: 0; padding: 32px 20px; background: linear-gradient(0deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.5) 100%); color: white; }\
        .hero-title { font-size: clamp(1.8rem, 4vw, 2.4rem); margin: 0 0 8px; line-height: 1.2; }\
        .hero-sub { font-size: 0.95rem; opacity: 0.92; margin: 0 0 16px; max-width: 38rem; }\
        .hero-cta { display: flex; flex-wrap: wrap; gap: 10px; }\
        .hero-browse { font-size: 0.78rem; opacity: 0.8; margin-top: 8px; }\
        .trust-strip { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; background: #fff; border: 1px solid var(--color-border); border-radius: 12px; padding: 14px 10px; box-shadow: var(--shadow-sm); margin-bottom: var(--space-10); }\
        .trust-item { display: flex; align-items: center; gap: 8px; flex: 1 1 200px; min-width: 160px; font-size: 0.78rem; color: var(--color-ink); }\
        .trust-item > span:first-child { color: var(--color-primary-dark); font-weight: 700; }\
        .trust-item > span:nth-child(2) { color: var(--color-muted); }\
        .search-panel { margin-bottom: var(--space-10); }\
        .panel-title { font-size: 1.4rem; margin: 0 0 6px; }\
        .panel-sub { color: var(--color-muted); margin: 0 0 12px; }\
        .search-form { background: #fff; border: 1px solid var(--color-border); border-radius: 12px; padding: 18px; box-shadow: var(--shadow-sm); margin-bottom: 12px; }\
        .search-field { margin-bottom: 12px; display: flex; flex-direction: column; gap: 6px; }\
        .search-field .field-label { font-size: 0.78rem; font-weight: 600; margin: 0; }\
        .search-input-row { display: flex; gap: 6px; }\
        .search-input-row .input { flex: 1; }\
        .search-input-row .btn { flex-shrink: 0; }\
        .search-field .select { cursor: pointer; }\
        .price-chips { }\
        .price-chips-label { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-muted); font-weight: 700; margin-bottom: 6px; }\
        .price-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }\
        .price-chip { background: #fff; border: 1px solid var(--color-border); border-radius: 999px; padding: 6px 12px; font-size: 0.75rem; font-weight: 500; color: var(--color-ink); cursor: pointer; transition: background 150ms ease, border-color 150ms ease, color 150ms ease; }\
        .price-chip:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }\
        .price-chip.active { background: var(--color-primary); color: white; border-color: var(--color-primary); }\
        .featured-section { margin-bottom: var(--space-10); }\
        .featured-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 6px; }\
        .section-title { font-size: 1.3rem; margin: 0; }\
        .section-sub { color: var(--color-muted); margin: 4px 0 0; font-size: 0.85rem; }\
        .home-categories { margin-bottom: var(--space-10); }
        .home-categories-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: var(--space-4); }
        .home-category-group { margin-bottom: var(--space-4); }
        .home-category-group-title { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.07em; color: var(--color-muted); margin-bottom: 8px; font-weight: 700; }
        .home-category-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
        @media (min-width: 640px) { .home-category-grid { grid-template-columns: repeat(4, 1fr); } }
        @media (min-width: 900px) { .home-category-grid { grid-template-columns: repeat(4, 1fr); } }
        .home-category-card { position: relative; border-radius: 12px; overflow: hidden; display: block; aspect-ratio: 16/10; background: var(--color-bg); border: 1px solid var(--color-border); }
        .home-category-img { width: 100%; height: 100%; object-fit: cover; transition: transform 250ms ease; }
        .home-category-card:hover .home-category-img { transform: scale(1.04); }
        .home-category-label { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 10px 8px; font-size: 0.78rem; font-weight: 700; color: #fff; background: linear-gradient(0deg, rgba(0,0,0,0.72), rgba(0,0,0,0)); }
        .home-about { display: grid; grid-template-columns: 1fr; gap: var(--space-4); align-items: center; background: #fff; border: 1px solid var(--color-border); border-radius: 14px; padding: var(--space-4); margin-bottom: var(--space-10); box-shadow: var(--shadow-sm); }
        @media (min-width: 720px) { .home-about { grid-template-columns: 1.3fr 1fr; padding: var(--space-5); } }
        .home-about-copy p { font-size: 0.88rem; color: var(--color-muted); line-height: 1.6; margin: 6px 0 12px; }
        .home-about-actions { display: flex; flex-wrap: wrap; gap: 8px; }
        .home-about-img { width: 100%; height: 100%; object-fit: cover; border-radius: 10px; aspect-ratio: 16/10; }
        .featured-aside { font-size: 0.75rem; color: var(--color-muted); margin: 0 0 12px; }\
        .featured-link { text-decoration: none; display: inline-flex; align-items: center; gap: 4px; }\
        .featured-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }\
        @media (min-width: 560px) { .featured-grid { grid-template-columns: repeat(2, 1fr); } }\
        @media (min-width: 760px) { .featured-grid { grid-template-columns: repeat(3, 1fr); } }\
        .featured-card { background: #fff; border: 1px solid var(--color-border); border-radius: 12px; overflow: hidden; text-decoration: none; color: inherit; display: flex; flex-direction: column; transition: border-color 150ms ease, box-shadow 150ms ease; box-shadow: var(--shadow-sm); }\
        .featured-card:hover { border-color: var(--color-primary); box-shadow: 0 6px 16px rgba(11,110,79,0.12); }\
        .featured-media { position: relative; aspect-ratio: 8/5; background: var(--color-bg); }\
        .featured-media-img { width: 100%; height: 100%; object-fit: cover; }\
        .featured-price { position: absolute; left: 10px; bottom: 10px; font-size: 0.8rem; font-weight: 700; background: rgba(0,0,0,0.55); color: white; padding: 3px 8px; border-radius: 999px; backdrop-filter: blur(2px); }\
        .featured-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 5px; }\
        .featured-meta { display: flex; justify-content: space-between; align-items: center; font-size: 0.72rem; }\
        .featured-town { color: var(--color-muted); }\
        .featured-rating { display: flex; align-items: center; gap: 3px; }\
        .featured-title { font-size: 0.9rem; margin: 0; line-height: 1.3; }\
        .featured-desc { font-size: 0.78rem; color: var(--color-muted); margin: 0; }\
        .featured-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }\
        .badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; font-size: 0.65rem; font-weight: 600; }\
        .badge-sm { font-size: 0.6rem; padding: 2px 6px; }\
        .badge-neutral { background: var(--color-bg); color: var(--color-muted); }\
        .badge-primary { background: rgba(11,110,79,0.10); color: var(--color-primary-dark); }\
        .badge-success { background: rgba(23,163,74,0.12); color: var(--color-success); }\
        .badge-warning { background: rgba(205,130,0,0.12); color: #8f6400; }\
        .badge-danger { background: rgba(196,69,45,0.12); color: var(--color-danger); }\
        .featured-grid.loading .featured-card { background: #fff; }\
        .skeleton-media { background: var(--color-border); border-radius: 8px; }\
        .skeleton-body { }\
        .skeleton-line { background: var(--color-border); border-radius: 4px; }\
        .gallery-section { margin-bottom: var(--space-10); }\
        .gallery-header { margin-bottom: 12px; }\
        .gallery-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }\
        @media (min-width: 640px) { .gallery-grid { grid-template-columns: repeat(3, 1fr); } }\
        .gallery-item { border-radius: 10px; overflow: hidden; background: var(--color-bg); }\
        .gallery-img { width: 100%; height: auto; object-fit: cover; }\
        .gallery-caption { padding: 8px 12px; font-size: 0.72rem; color: var(--color-muted); background: #fff; }\
        .how-section { margin-bottom: var(--space-10); }\
        .how-header { margin-bottom: 12px; }\
        .how-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }\
        @media (min-width: 560px) { .how-grid { grid-template-columns: repeat(3, 1fr); } }\
        .how-card { background: #fff; border: 1px solid var(--color-border); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 6px; box-shadow: var(--shadow-sm); }\
        .how-number { width: 32px; height: 32px; background: rgba(11,110,79,0.12); color: var(--color-primary-dark); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.95rem; }\
        .how-title { margin: 0; font-size: 0.95rem; }\
        .how-desc { font-size: 0.78rem; color: var(--color-muted); margin: 0; }\
        .how-link { align-self: flex-start; margin-top: 6px; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; }\
        .home-cta { margin-top: var(--space-6); }\
        .cta-card { background: #fff; border: 1px solid var(--color-border); border-radius: 14px; padding: 20px 22px; display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: center; box-shadow: var(--shadow-sm); }\
        .cta-title { font-size: 1.1rem; margin: 0 0 4px; }\
        .cta-desc { color: var(--color-muted); margin: 0; max-width: 40rem; }\
        .cta-actions { display: flex; gap: 10px; flex-wrap: wrap; }\
        .btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 999px; font-size: 0.85rem; font-weight: 600; text-decoration: none; border: 1px solid transparent; cursor: pointer; transition: background 150ms ease, color 150ms ease, border-color 150ms ease; font-family: inherit; }\
        .btn-primary { background: var(--color-primary); color: white; border-color: var(--color-primary); }\
        .btn-primary:hover { background: var(--color-primary-dark); border-color: var(--color-primary-dark); }\
        .btn-secondary { background: #fff; color: var(--color-ink); border-color: var(--color-border); }\
        .btn-secondary:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }\
        .btn-lg { padding: 12px 20px; font-size: 0.95rem; }\
        .btn-sm { padding: 7px 14px; font-size: 0.78rem; }\
        .btn-ghost { background: transparent; border: 1px solid var(--color-border); color: var(--color-ink); }\
        .btn-ghost:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }\
        .input, .select { background: #fff; border: 1px solid var(--color-border); border-radius: 9px; padding: 9px 12px; font-size: 0.85rem; font-family: inherit; color: var(--color-ink); outline: none; }\
        .input:focus, .select:focus { border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(11,110,79,0.10); }\
        .input::placeholder { color: var(--color-muted); }\
        .select { appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%235c6b65' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 10px center; padding-right: 28px; }\
        @media (max-width: 560px) { .hero-arrows { display: none; } }\
      `}</style>
    </>
  );
}
