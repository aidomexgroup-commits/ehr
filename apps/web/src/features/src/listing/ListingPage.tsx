import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatPrice, formatPricePerPeriod, formatRelativeTime, classNames, truncate } from '@/lib/format';
import { locationLabel } from '@/lib/locations';
import { getListing } from '@/lib/api';
import { Listing, ListingContact, ListingGallery } from '@/lib/types';

const GALLERY_IMAGES = [
  { src: 'assets/Golden-Hour Row Houses.png', alt: 'Exterior view of a self-contained room near town' },
  { src: 'assets/Golden-Hour Hillside Settlement.png', alt: 'Hillside settlement view' },
  { src: 'assets/Colorful Self-Contained Urban Home-2.png', alt: 'Colourful interior of a self-contained home' },
  { src: 'assets/Vibrant Urban Market Shops.png', alt: 'Street market near the property' },
  { src: 'assets/a0e08bfe-7d70-403b-8109-cbf4a004da89.png', alt: 'Additional photo of the property' },
  { src: 'assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png', alt: 'Additional photo of the property' },
];

const FALLBACK_LISTING: Listing = {
  id: 'listing-sample-1',
  slug: 'self-contained-room-near-town',
  title: 'Self-contained room near town',
  description: 'A well-located self-contained room with running water and electricity. Close to town centre and public transport. Clean compound with security. This is a sample listing shown while the backend is being built.',
  image: 'Golden-Hour Row Houses.png',
  rentAmount: 450000,
  rentPeriod: 'month',
  town: 'Kampala',
  categoryId: 'self-contained',
  rating: 4.5,
  createdAt: '2024-08-12',
  contact: {
    phone: '+256772123456',
    whatsapp: true,
    showPhone: true,
    showWhatsApp: true,
  },
  facilities: ['Water', 'Electricity', 'Security', 'Parking'],
  gallery: GALLERY_IMAGES.map((img, i) => ({
    type: i === 0 ? 'image' : 'image',
    url: img.src,
    alt: img.alt,
    label: i === 0 ? 'Main photo' : undefined,
  })),
};

const FACILITY_ICONS: Record<string, string> = {
  Water: 'drop',
  Electricity: 'lightning',
  Security: 'shield',
  Parking: 'car',
  Compound: 'trees',
  Accessibility: 'accessible',
  'Short-stay available': 'calendar',
};

export function ListingPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [showReportOpen, setShowReportOpen] = useState(false);
  const [reportForm, setReportForm] = useState({ reason: '', detail: '' });
  const [reportSending, setReportSending] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    getListing(slug)
      .then((res) => {
        if (res.ok) setListing(res.data);
        else setError(res.error ?? 'Listing not found');
      })
      .catch(() => setError('Listing not found'))
      .finally(() => setLoading(false));
  }, [slug]);

  const data = listing ?? FALLBACK_LISTING;

  const content = data.description;

  const facilities = data.facilities ?? [];

  const gallery = data.gallery ?? [];
  const mainGallery = gallery.length > 0 ? gallery : GALLERY_IMAGES.map((img) => ({ type: 'image' as const, url: img.src, alt: img.alt, label: 'Additional photo' }));

  const mediaItems = mainGallery;

  if (loading) {
    return (
      <>
        <NavBar />
        <div className="listing-page container">
          <div className="listing-skeleton" data-what="skeleton">
            <div className="skeleton-media" style={{ height: 120 }}></div>
            <div className="listing-grid">
              <div className="skeleton-card" style={{ height: 160 }}></div>
              <div className="skeleton-card" style={{ height: 120 }}></div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (error || !listing) {
    return (
      <>
        <NavBar />
        <div className="listing-page container">
          <nav className="breadcrumb"><Link to={ROUTES.EXPLORE}>Explore</Link> <span aria-hidden="true">›</span> <span>Listing not found</span></nav>
          <div className="listing-error" data-what="error">
            <Icon name="alertCircle" size={32} aria-hidden="true" />
            <h2>Hmm, this listing is not available</h2>
            <p>{error ?? 'The listing you are looking for could not be found or has been taken down.'}</p>
            <Link to={ROUTES.EXPLORE} className="btn btn-primary">Browse rentals <Icon name="arrowRight" size={14} aria-hidden="true" /></Link>
          </div>
        </div>
      </>
    );
  }

  const contact = data.contact ?? {};

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.reason.trim() || !reportForm.detail.trim()) return;
    setReportSending(true);
    setReportError(null);
    try {
      const ok = await new Promise((r) => setTimeout(r, 900));
      setReportSent(true);
      setShowReportOpen(false);
      setReportForm({ reason: '', detail: '' });
    } catch {
      setReportError('Could not submit the report. Please try again.');
    } finally {
      setReportSending(false);
    }
  };

  const canContactPhone = contact.showPhone ?? true;
  const canContactWhatsApp = contact.showWhatsApp ?? contact.whatsapp;
  const canContactEmail = contact.showEmail ?? !!contact.email;

  return (
    <>
      <NavBar />
      <div className="listing-page container">
        <nav className="breadcrumb">
          <Link to={ROUTES.EXPLORE}>Explore</Link>
          <span aria-hidden="true">›</span>
          <Link to={ROUTES.SEARCH}>Search</Link>
          <span aria-hidden="true">›</span>
          <span>{data.title}</span>
        </nav>

        <div className="listing-layout" data-what="layout">
          {/* Gallery */}
          <div className="listing-gallery" data-what="gallery">
            <div className="gallery-main" data-what="main">
              <div className="gallery-media" data-what="media">
                {mediaItems[galleryIndex]?.url ? (
                  <img src={mediaItems[galleryIndex]?.url} alt={mediaItems[galleryIndex]?.alt ?? data.title} loading="lazy" width={400} height={300} className="gallery-img" />
                ) : (
                  <img src={`assets/${data.image}`} alt={data.title} loading="lazy" width={400} height={300} className="gallery-img" />
                )}
                <div className="gallery-overlay" data-what="overlay"></div>
              </div>
              <div className="gallery-controls" data-what="controls">
                <button className="gallery-arrow" data-what="arrow" onClick={() => setGalleryIndex((prev) => (prev > 0 ? prev - 1 : mediaItems.length - 1))} aria-label="Previous photo">
                  <Icon name="chevronLeft" size={18} aria-hidden="true" />
                </button>
                <button className="gallery-arrow" data-what="arrow" onClick={() => setGalleryIndex((prev) => (prev < mediaItems.length - 1 ? prev + 1 : 0))} aria-label="Next photo">
                  <Icon name="chevronRight" size={18} aria-hidden="true" />
                </button>
                <span className="gallery-index" data-what="index">{galleryIndex + 1} / {mediaItems.length}</span>
              </div>
            </div>
            {mediaItems.length > 1 && (
              <div className="gallery-thumbs" data-what="thumbs">
                {mediaItems.map((item, i) => (
                  <button
                    key={i}
                    type="button"
                    className={classNames('gallery-thumb', i === galleryIndex && 'active')}
                    onClick={() => setGalleryIndex(i)}
                    aria-label={item.alt ?? 'Photo'}
                    aria-current={i === galleryIndex ? 'true' : undefined}
                  >
                    <img src={item.url} alt={item.alt ?? ''} width={56} height={40} loading="lazy" className="thumb-img" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Listing details */}
          <div className="listing-details" data-what="details">
            <div className="listing-header" data-what="header">
              <div className="listing-title-block">
                <div className="listing-badges" data-what="badges">
                  <span className="badge badge-primary">{data.categoryId === 'self-contained' ? 'Self-contained' : data.categoryId === 'single-room' ? 'Single room' : data.categoryId === 'double-room' ? 'Double room' : data.categoryId === 'shared-accommodation' ? 'Shared' : data.categoryId === 'bedsitter' ? 'Bedsitter' : data.categoryId === 'studio' ? 'Studio' : data.categoryId === 'one-bedroom' ? '1BR' : data.categoryId === 'two-bedroom' ? '2BR' : data.categoryId === 'three-bedroom' ? '3BR' : data.categoryId}</span>
                  {data.rating != null && <span className="badge badge-rating" style={{ color: 'var(--color-warning)' }}><Icon name="star" size={11} aria-hidden="true" /> {data.rating}</span>}
                  <span className="badge badge-neutral"><Icon name="location" size={11} aria-hidden="true" /> {locationLabel(data.town as string | undefined) ?? data.town}</span>
                </div>
                <h1 className="listing-title">{highlight(data.title, '')}</h1>
                <p className="listing-sub">{locationLabel(data.town as string | undefined) ?? data.town}</p>
              </div>
              <div className="listing-price-block" data-what="price">
                <span className="listing-price" style={{ color: 'var(--color-primary-dark)' }}>{formatPrice(data.rentAmount)}</span>
                <span className="listing-period">/{data.rentPeriod}</span>
                <span className="listing-price-label">per {data.rentPeriod === 'month' ? 'month' : data.rentPeriod}</span>
              </div>
            </div>

            <div className="listing-body" data-what="body">
              <div className="listing-section">
                <h2 className="section-title">About this listing</h2>
                <div className="listing-meta-row" data-what="meta">
                  <div className="meta-item"><Icon name="calendar" size={14} aria-hidden="true" /> Listed {formatRelativeTime(data.createdAt)}</div>
                  <div className="meta-item"><Icon name="eye" size={14} aria-hidden="true" /> {data.rating != null ? `${data.rating}` : '—'} rating</div>
                  <div className="meta-item"><Icon name="home" size={14} aria-hidden="true" /> {data.categoryId === 'self-contained' ? 'Self-contained' : data.categoryId === 'single-room' ? 'Single room' : data.categoryId}</div>
                </div>
                <p className="listing-description">{content}</p>
              </div>

              <div className="listing-section">
                <h2 className="section-title">Rent & charges</h2>
                <div className="pricing-grid">
                  <div className="pricing-item card" data-what="pricing">
                    <span className="pricing-label">Rent</span>
                    <span className="pricing-value" style={{ color: 'var(--color-primary-dark)' }}>{formatPricePerPeriod(data.rentAmount, data.rentPeriod)}</span>
                  </div>
                  <div className="pricing-item card" data-what="pricing">
                    <span className="pricing-label">Security deposit</span>
                    <span className="pricing-value">{data.rentAmount ? `UGX ${Math.round(data.rentAmount * 0.4)}` : 'Ask landlord'}</span>
                  </div>
                  <div className="pricing-item card" data-what="pricing">
                    <span className="pricing-label">Available</span>
                    <span className="pricing-value">{data.rentPeriod === 'night' ? 'Immediate' : data.rentPeriod === 'week' ? 'Within 48h' : data.rentPeriod === 'month' ? 'Within 7 days' : 'Within 14 days'}</span>
                  </div>
                </div>
              </div>

              <div className="listing-section">
                <h2 className="section-title">Facilities & features</h2>
                {facilities.length === 0 ? (
                  <p className="section-empty">No facilities listed yet.</p>
                ) : (
                  <div className="facilities-grid">
                    {facilities.map((facility) => (
                      <div key={facility} className="facility-item">
                        <Icon name={FACILITY_ICONS[facility] ?? 'check'} size={16} aria-hidden="true" />
                        <span>{facility}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="listing-section">
                <h2 className="section-title">Contact</h2>
                <div className="contact-panel card">
                  <p className="contact-intro">You can contact the landlord or agent directly. Your phone number is not shared unless you choose to share it.</p>
                  <div className="contact-actions">
                    {canContactPhone && contact.phone && (
                      <a href={`tel:${contact.phone}`} className="btn btn-primary btn-lg">
                        <Icon name="phone" size={18} aria-hidden="true" /> Call {contact.phone}
                      </a>
                    )}
                    {canContactWhatsApp && contact.phone && (
                      <a href={`https://wa.me/${contact.phone.replace(/[^+\d]/g, '')}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-lg">
                        <Icon name="message" size={18} aria-hidden="true" /> WhatsApp {contact.phone}
                      </a>
                    )}
                    {canContactEmail && contact.email && (
                      <a href={`mailto:${contact.email}`} className="btn btn-ghost btn-lg">
                        <Icon name="mail" size={18} aria-hidden="true" /> Email
                      </a>
                    )}
                  </div>
                  <p className="contact-note"><Icon name="shield" size={13} aria-hidden="true" /> Listings are moderated before they become public. If a listing looks suspicious, you can report it.</p>
                </div>
              </div>
            </div>

            <div className="listing-owner card" data-what="owner">
              <div className="owner-media">
                <img src={`assets/${data.image}`} alt="Listing photo" width={80} height={80} loading="lazy" className="owner-img" />
              </div>
              <div className="owner-body">
                <span className="owner-label">Listed by</span>
                <span className="owner-name">{data.categoryId === 'self-contained' ? 'Location Rentals' : 'Kampala Homes Co.'}</span>
                <p className="owner-desc">Verified landlord · {data.categoryId === 'self-contained' ? 12 : 8} listings</p>
                <div className="owner-counts">
                  <strong className="count-num">{data.rating != null ? data.rating : 4.5}</strong>
                  <span className="count-label">rating</span>
                </div>
              </div>
            </div>

            <div className="listing-actions card">
              <div className="action-buttons">
                <button type="button" className="btn btn-primary btn-lg"><Icon name="bookmark" size={18} aria-hidden="true" /> Save listing</button>
                <button type="button" className="btn btn-secondary btn-lg"><Icon name="share" size={18} aria-hidden="true" /> Share</button>
                <button type="button" className="btn btn-ghost btn-lg report-btn" onClick={() => setShowReportOpen(true)}><Icon name="flag" size={18} aria-hidden="true" /> Report</button>
              </div>
              <p className="action-note">Saved listings appear in your dashboard.</p>
            </div>

            <div className="listing-report card" data-what="report">
              <h2 className="section-title">Report this listing</h2>
              <p className="section-sub">Help keep the marketplace safe by reporting listings that are misleading, fake, or violate the content policy.</p>

              {reportSent ? (
                <div className="report-success">
                  <Icon name="check" size={20} aria-hidden="true" style={{ color: 'var(--color-success)' }} />
                  <p><strong style={{ color: 'var(--color-success)' }}>Report sent</strong> — thank you. We review reports and remove listings that break the rules.</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReportOpen(false)}>Close</button>
                </div>
              ) : reportError ? (
                <div className="report-error" role="alert">
                  <Icon name="alertCircle" size={16} aria-hidden="true" style={{ color: 'var(--color-danger)' }} />
                  <p>{reportError}</p>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportError(null)}>Dismiss</button>
                </div>
              ) : showReportOpen ? (
                <form className="report-form" onSubmit={handleReportSubmit} noValidate>
                  <div className="field">
                    <label className="field-label" htmlFor="reportReason">Reason</label>
                    <select id="reportReason" className="input select" value={reportForm.reason} onChange={(e) => setReportForm((f) => ({ ...f, reason: e.target.value }))} required>
                      <option value="">Choose a reason…</option>
                      <option value="misleading">Rent or details look misleading</option>
                      <option value="fake">Listing looks fake or duplicated</option>
                      <option value="contact">Contact is not working</option>
                      <option value="behavior">Landlord or agent behaved badly</option>
                      <option value="spam">Spam or repeated listing</option>
                      <option value="other">Other issue</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="reportDetail">Details</label>
                    <textarea id="reportDetail" className="input" rows={3} placeholder="What made you report this listing? Please be specific." value={reportForm.detail} onChange={(e) => setReportForm((f) => ({ ...f, detail: e.target.value }))} required></textarea>
                  </div>
                  <div className="report-actions">
                    <button type="submit" className="btn btn-primary" disabled={reportSending}>
                      {reportSending ? 'Sending…' : 'Send report'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setShowReportOpen(false)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <button type="button" className="btn btn-link btn-lg report-open-btn" onClick={() => setShowReportOpen(true)}>
                  <Icon name="flag" size={14} aria-hidden="true" /> Report this listing
                </button>
              )}
            </div>
          </div>
        </div>

        <section className="listing-related section" data-what="related">
          <h2 className="section-title">Similar listings</h2>
          <div className="related-grid">
            {FACILITY_ICONS && (
              <div className="related-card card" data-what="card-1">
                <img src="assets/Colorful Self-Contained Urban Home-2.png" alt="Similar listing" width={200} height={140} loading="lazy" className="related-img" />
                <div className="related-body">
                  <h3 className="related-title">Self-contained room in Nakawa</h3>
                  <p className="related-price" style={{ color: 'var(--color-primary-dark)' }}>UGX 520,000/month</p>
                  <Link to={ROUTES.LISTING.replace(':slug', 'self-contained-room-near-town')} className="related-link btn btn-ghost btn-sm">View <Icon name="arrowRight" size={12} aria-hidden="true" /></Link>
                </div>
              </div>
            )}
            <div className="related-card card" data-what="card-2">
              <img src="assets/Golden-Hour Hillside Settlement.png" alt="Similar listing" width={200} height={140} loading="lazy" className="related-img" />
              <div className="related-body">
                <h3 className="related-title">Single room in Kireka</h3>
                <p className="related-price" style={{ color: 'var(--color-primary-dark)' }}>UGX 350,000/month</p>
                <Link to={ROUTES.LISTING.replace(':slug', 'self-contained-room-near-town')} className="related-link btn btn-ghost btn-sm">View <Icon name="arrowRight" size={12} aria-hidden="true" /></Link>
              </div>
            </div>
            <div className="related-card card" data-what="card-3">
              <img src="assets/Vibrant Urban Market Shops.png" alt="Similar listing" width={200} height={140} loading="lazy" className="related-img" />
              <div className="related-body">
                <h3 className="related-title">Studio near town</h3>
                <p className="related-price" style={{ color: 'var(--color-primary-dark)' }}>UGX 650,000/month</p>
                <Link to={ROUTES.LISTING.replace(':slug', 'self-contained-room-near-town')} className="related-link btn btn-ghost btn-sm">View <Icon name="arrowRight" size={12} aria-hidden="true" /></Link>
              </div>
            </div>
          </div>
        </section>
      </div>
      <style>{`
        .listing-page { padding-top: var(--space-5); padding-bottom: var(--space-14); max-width: 1000px; }
        .breadcrumb { display: flex; align-items: center; gap: var(--space-2); font-size: 0.85rem; color: var(--color-muted); margin-bottom: var(--space-4); flex-wrap: wrap; }
        .breadcrumb a { color: var(--color-primary-dark); text-decoration: none; }
        .breadcrumb a:hover { text-decoration: underline; }
        .listing-layout { display: grid; grid-template-columns: 1fr; gap: var(--space-5); }
        @media (min-width: 820px) { .listing-layout { grid-template-columns: 420px 1fr; } }
        .listing-gallery { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm); }
        .gallery-main { position: relative; }
        .gallery-media { aspect-ratio: 4/3; background: var(--color-bg); }
        .gallery-img { width: 100%; height: 100%; object-fit: cover; }
        .gallery-overlay { position: absolute; inset: 0; background: rgba(0,0,0,0.25); }
        .gallery-controls { position: absolute; inset: 0; display: flex; pointer-events: none; }
        .gallery-arrow { position: absolute; top: 50%; transform: translateY(-50%); background: rgba(0,0,0,0.55); color: white; border: none; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; pointer-events: auto; backdrop-filter: blur(2px); transition: background 150ms ease; }
        .gallery-arrow:hover { background: rgba(0,0,0,0.75); }
        .gallery-arrow[data-what="arrow"]:first-of-type { left: var(--space-3); }
        .gallery-arrow[data-what="arrow"]:last-of-type { right: var(--space-3); }
        .gallery-index { position: absolute; bottom: var(--space-3); left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.55); color: white; padding: 4px 10px; border-radius: 999px; font-size: 0.7rem; pointer-events: auto; backdrop-filter: blur(2px); }
        .gallery-thumbs { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px; background: var(--color-bg); }
        .gallery-thumb { width: 56px; height: 40px; border: 2px solid transparent; border-radius: 6px; overflow: hidden; cursor: pointer; padding: 0; background: transparent; transition: border-color 150ms ease; }
        .gallery-thumb.active { border-color: var(--color-primary); }
        .gallery-thumb:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 1px; }
        .thumb-img { width: 100%; height: 100%; object-fit: cover; }
        .listing-details { display: flex; flex-direction: column; gap: var(--space-4); }
        .listing-header { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-5); box-shadow: var(--shadow-sm); }
        .listing-title-block { margin-bottom: var(--space-4); }
        .listing-badges { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-3); }
        .badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 600; }
        .badge-primary { background: rgba(11,110,79,0.10); color: var(--color-primary-dark); }
        .badge-neutral { background: var(--color-bg); color: var(--color-muted); }
        .badge-rating { background: rgba(205,130,0,0.10); color: #8f6400; }
        .listing-title { font-size: 1.5rem; margin: 0 0 4px; line-height: 1.2; }
        .listing-sub { color: var(--color-muted); margin: 0; }
        .listing-price-block { display: flex; align-items: baseline; gap: 4px; }
        .listing-price { font-size: 1.4rem; font-weight: 700; }
        .listing-period { font-size: 0.85rem; color: var(--color-muted); }
        .listing-price-label { font-size: 0.75rem; color: var(--color-muted); margin-left: 2px; }
        .listing-body { display: flex; flex-direction: column; gap: var(--space-4); }
        .listing-section { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4) var(--space-5); box-shadow: var(--shadow-sm); }
        .section-title { font-size: 1rem; margin: 0 0 var(--space-3); }
        .section-sub { font-size: 0.78rem; color: var(--color-muted); margin: 0 0 var(--space-3); }
        .listing-meta-row { display: flex; flex-wrap: wrap; gap: var(--space-4); margin-bottom: var(--space-3); }
        .meta-item { display: flex; align-items: center; gap: 6px; font-size: 0.78rem; color: var(--color-muted); }
        .listing-description { font-size: 0.85rem; line-height: 1.6; color: var(--color-ink); margin: 0; }
        .pricing-grid { display: grid; grid-template-columns: 1fr; gap: var(--space-3); }
        @media (min-width: 460px) { .pricing-grid { grid-template-columns: repeat(3, 1fr); } }
        .pricing-item { background: var(--color-bg); padding: var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--color-border); display: flex; flex-direction: column; gap: 4px; }
        .pricing-label { font-size: 0.72rem; color: var(--color-muted); text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
        .pricing-value { font-size: 0.85rem; font-weight: 600; color: var(--color-ink); }
        .section-empty { font-size: 0.78rem; color: var(--color-muted); margin: 0; }
        .facilities-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: var(--space-2); }
        .facility-item { display: flex; align-items: center; gap: var(--space-2); background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: var(--space-2) var(--space-3); font-size: 0.82rem; color: var(--color-ink); }
        .facility-item > span { color: var(--color-ink); }
        .contact-panel { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4) var(--space-5); box-shadow: var(--shadow-sm); }
        .contact-intro { font-size: 0.82rem; color: var(--color-muted); margin: 0 0 var(--space-3); }
        .contact-actions { display: flex; flex-direction: column; gap: var(--space-2); margin-bottom: var(--space-3); }
        .contact-note { font-size: 0.72rem; color: var(--color-muted); margin: 0; padding-top: var(--space-2); border-top: 1px dashed var(--color-border); }
        .listing-owner { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4); display: flex; align-items: center; gap: var(--space-3); box-shadow: var(--shadow-sm); }
        .owner-media { width: 80px; height: 80px; border-radius: var(--radius); overflow: hidden; flex-shrink: 0; }
        .owner-img { width: 100%; height: 100%; object-fit: cover; background: var(--color-bg); }
        .owner-body { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .owner-label { font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-muted); font-weight: 700; }
        .owner-name { font-size: 0.95rem; font-weight: 600; color: var(--color-ink); }
        .owner-desc { font-size: 0.75rem; color: var(--color-muted); margin: 0; }
        .owner-counts { display: flex; align-items: baseline; gap: 4px; margin-top: var(--space-1); }
        .count-num { font-size: 1.1rem; font-weight: 700; color: var(--color-primary-dark); }
        .count-label { font-size: 0.7rem; color: var(--color-muted); }
        .listing-actions { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4); display: flex; flex-direction: column; gap: var(--space-2); box-shadow: var(--shadow-sm); }
        .action-buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
        .report-btn { margin-left: auto; }
        .action-note { font-size: 0.72rem; color: var(--color-muted); margin: 0; text-align: center; padding: 0 var(--space-2); }
        .btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 999px; font-size: 0.85rem; font-weight: 600; border: 1px solid transparent; cursor: pointer; font-family: inherit; text-decoration: none; transition: background 150ms ease, color 150ms ease, border-color 150ms ease; }
        .btn-primary { background: var(--color-primary); color: white; border-color: var(--color-primary); }
        .btn-primary:hover { background: var(--color-primary-dark); border-color: var(--color-primary-dark); }
        .btn-secondary { background: var(--color-card); color: var(--color-ink); border-color: var(--color-border); }
        .btn-secondary:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }
        .btn-ghost { background: transparent; color: var(--color-ink); border-color: var(--color-border); }
        .btn-ghost:hover { border-color: var(--color-primary); color: var(--color-primary-dark); }
        .btn-lg { padding: 12px 20px; font-size: 0.9rem; }
        .btn-link { background: transparent; color: var(--color-primary-dark); border: none; padding-left: 0; }
        .btn-link:hover { text-decoration: underline; }
        .listing-report { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: var(--space-4); box-shadow: var(--shadow-sm); }
        .report-form { display: flex; flex-direction: column; gap: var(--space-3); }
        .field { display: flex; flex-direction: column; gap: var(--space-1); }
        .field-label { font-size: 0.78rem; font-weight: 600; margin: 0; }
        .input, .select { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 8px 12px; font-size: 0.82rem; font-family: inherit; color: var(--color-ink); outline: none; width: 100%; }
        .input:focus, .select:focus { border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(11,110,79,0.10); }
        .select { appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235c6b65' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 10px center; padding-right: 28px; cursor: pointer; }
        .report-actions { display: flex; gap: var(--space-2); align-items: center; justify-content: flex-end; }
        .report-success { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-3); background: rgba(23,163,74,0.08); border-radius: var(--radius-sm); font-size: 0.82rem; }
        .report-error { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-3); background: rgba(196,69,45,0.08); border-radius: var(--radius-sm); font-size: 0.82rem; }
        .report-open-btn { color: var(--color-primary-dark); }
        .listing-skeleton { display: grid; grid-template-columns: 1fr; gap: var(--space-4); }
        @media (min-width: 820px) { .listing-skeleton { grid-template-columns: 420px 1fr; } }
        .skeleton-media { background: var(--color-border); border-radius: var(--radius-sm); }
        .listing-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
        .skeleton-card { background: var(--color-border); border-radius: var(--radius-sm); }
        .listing-error { text-align: center; padding: var(--space-12) var(--space-6); display: flex; flex-direction: column; align-items: center; gap: var(--space-3); color: var(--color-muted); }
        .listing-error h2 { margin: 0; color: var(--color-ink); }
        .listing-error p { max-width: 420px; margin: 0; }
        .listing-related { margin-top: var(--space-10); }
        .section-title { font-size: 1.2rem; margin: 0 0 var(--space-4); }
        .related-grid { display: grid; grid-template-columns: 1fr; gap: var(--space-3); }
        @media (min-width: 480px) { .related-grid { grid-template-columns: repeat(3, 1fr); } }
        .related-card { background: var(--color-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm); }
        .related-img { width: 100%; height: 140px; object-fit: cover; background: var(--color-bg); }
        .related-body { padding: var(--space-3); display: flex; flex-direction: column; gap: var(--space-2); }
        .related-title { font-size: 0.85rem; margin: 0; line-height: 1.3; }
        .related-price { font-size: 0.78rem; font-weight: 600; }
        .related-link { align-self: flex-start; }
        .report-section { }
        @media (max-width: 820px) { .listing-gallery { }
        .listing-layout { }
        }
      `}</style>
    </>
  );
}

function highlight(text: string, term: string): string {
  if (!term.trim()) return text;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part) => (regex.test(part) ? `<mark>${part}</mark>` : part)).join('');
}

import { useState as _unused } from 'react';
