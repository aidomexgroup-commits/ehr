import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from '@/features/src/landing/LayoutShell';
import { ROUTES } from '@/lib/config';
import { formatPrice, formatPricePerPeriod, formatRelativeTime, classNames } from '@/lib/format';
import { locationLabel } from '@/lib/locations';
import { getListing, fallbackListingBySlug, api, type Listing } from '@/lib/api';
import { categoryLabel } from '@/lib/categories';
import { CONTACT, whatsAppLink } from '@/lib/company';
import { publicLocationFor } from '@/lib/geo';
import { PropertyMap, type MapPin } from '@/components/PropertyMap';
import './ListingPage.css';

const FACILITY_ICONS: Record<string, string> = {
  Water: 'water',
  water: 'water',
  Electricity: 'power',
  electricity: 'power',
  Security: 'security',
  security: 'security',
  Parking: 'parking',
  parking: 'parking',
  Compound: 'house',
  compound: 'house',
  Accessibility: 'accessibility',
  accessibility: 'accessibility',
  'Short-stay available': 'clock',
  'short-stay': 'clock',
};

export function ListingPage() {
  const { slug } = useParams<{ slug: string }>();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [showReportOpen, setShowReportOpen] = useState(false);
  const [reportForm, setReportForm] = useState({ reason: '', detail: '' });
  const [reportSending, setReportSending] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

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

  // The fallback only applies when the request failed, and only for a known
  // sample slug. A failed real request must never display a different property.
  const data: Listing | null = listing ?? (error && slug ? fallbackListingBySlug(slug) : null);

  if (loading) {
    return (
      <>
        <NavBar />
        <div className="listing-page container">
          <div className="listing-skeleton" aria-busy="true">
            <div className="skeleton-media" style={{ height: 220 }} />
            <div className="skeleton-card" style={{ height: 160 }} />
          </div>
        </div>
        <LayoutShell />
      </>
    );
  }

  if (!data) {
    return (
      <>
        <NavBar />
        <div className="listing-page container">
          <nav className="breadcrumb"><Link to={ROUTES.EXPLORE}>Explore</Link> <span aria-hidden="true">›</span> <span>Listing not found</span></nav>
          <div className="listing-error" role="alert">
            <Icon name="alertTriangle" size={32} aria-hidden="true" />
            <h1>This listing is not available</h1>
            <p>{error ?? 'The listing could not be found or has been taken down.'}</p>
            <Link to={ROUTES.EXPLORE} className="btn btn-primary">Browse rentals <Icon name="arrowRight" size={14} aria-hidden="true" /></Link>
          </div>
        </div>
        <LayoutShell />
      </>
    );
  }

  const facilities = data.facilities ?? [];
  const gallery = data.gallery ?? [];
  const mediaItems = gallery.length > 0
    ? gallery
    : [{ type: 'image' as const, url: `/assets/${data.image}`, alt: data.title }];

  const isSample = !listing;
  const reference = data.reference ?? data.id;
  const location = publicLocationFor(data);
  const mapPins: MapPin[] = location.point
    ? [{
        id: data.id,
        slug: data.slug,
        title: data.title,
        price: formatPricePerPeriod(data.rentAmount, data.rentPeriod),
        category: categoryLabel(data.categoryId),
        location: location.label,
        image: data.image?.startsWith('/') ? data.image : `/assets/${data.image}`,
        lat: location.point.lat,
        lng: location.point.lng,
        approximate: location.isApproximate,
      }]
    : [];

  // Advertiser contact when supplied; otherwise the official ERIKOT PROPERTIES contacts.
  const advertiserPhone = data.contact?.phone && data.contact.phone !== '+256772123456'
    ? data.contact.phone
    : null;
  const callHref = advertiserPhone ? `tel:${advertiserPhone.replace(/[^\d+]/g, '')}` : CONTACT.phoneTel;
  const callLabel = advertiserPhone ?? CONTACT.phoneDisplay;
  const enquiryMessage = [
    `Hello, I am interested in the property "${data.title}" (Ref: ${reference}).`,
    `Rent: ${formatPricePerPeriod(data.rentAmount, data.rentPeriod)}.`,
    `Location: ${location.label}.`,
    'Please confirm whether it is still available.',
  ].join(' ');

  const canShowMap = location.point != null;
  const property: Listing = data;

  async function handleShare() {
    const shareData = {
      title: property.title,
      text: `${property.title} — ${formatPricePerPeriod(property.rentAmount, property.rentPeriod)} — ${location.label}`,
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setShareNote('Link copied to your clipboard.');
    } catch {
      setShareNote('Could not share automatically. Copy the address from your browser.');
    }
  }

  async function handleReportSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!reportForm.reason || !reportForm.detail.trim()) return;
    setReportSending(true);
    setReportError(null);
    try {
      const result = await api.reportListing(property.slug, {
        reason: reportForm.reason,
        details: reportForm.detail.trim(),
      });
      if (!result.ok) {
        setReportError(result.error || 'Could not submit the report. Please try again.');
        return;
      }
      setReportSent(true);
      setShowReportOpen(false);
      setReportForm({ reason: '', detail: '' });
    } catch {
      setReportError('Could not submit the report. Please try again.');
    } finally {
      setReportSending(false);
    }
  }

  return (
    <>
      <NavBar />
      <div className="listing-page container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.EXPLORE}>Explore</Link>
          <span aria-hidden="true">›</span>
          <Link to={`${ROUTES.EXPLORE}?categoryId=${encodeURIComponent(data.categoryId)}`}>{categoryLabel(data.categoryId)}</Link>
          <span aria-hidden="true">›</span>
          <span>{data.title}</span>
        </nav>

        {isSample && (
          <p className="listing-sample-note">
            <Icon name="alertTriangle" size={14} aria-hidden="true" />
            Sample listing shown while the marketplace backend is being built. It is not a
            confirmed available property.
          </p>
        )}

        <div className="listing-layout">
          {/* Gallery */}
          <div className="listing-gallery">
            <div className="gallery-main">
              <div className="gallery-media">
                <img
                  src={mediaItems[galleryIndex]?.url}
                  alt={mediaItems[galleryIndex]?.alt ?? data.title}
                  width={480}
                  height={360}
                  className="gallery-img"
                />
              </div>
              {mediaItems.length > 1 && (
                <div className="gallery-controls">
                  <button className="gallery-arrow" onClick={() => setGalleryIndex((prev) => (prev > 0 ? prev - 1 : mediaItems.length - 1))} aria-label="Previous photo">
                    <Icon name="chevronLeft" size={18} aria-hidden="true" />
                  </button>
                  <button className="gallery-arrow" onClick={() => setGalleryIndex((prev) => (prev < mediaItems.length - 1 ? prev + 1 : 0))} aria-label="Next photo">
                    <Icon name="chevronRight" size={18} aria-hidden="true" />
                  </button>
                  <span className="gallery-index">{galleryIndex + 1} / {mediaItems.length}</span>
                </div>
              )}
            </div>
            {mediaItems.length > 1 && (
              <div className="gallery-thumbs">
                {mediaItems.map((item, i) => (
                  <button
                    key={`${item.url}-${i}`}
                    type="button"
                    className={classNames('gallery-thumb', i === galleryIndex && 'active')}
                    onClick={() => setGalleryIndex(i)}
                    aria-label={item.alt || 'Photo'}
                    aria-current={i === galleryIndex ? 'true' : undefined}
                  >
                    <img src={item.url} alt="" width={56} height={40} loading="lazy" className="thumb-img" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div className="listing-details">
            <div className="listing-header">
              <div className="listing-title-block">
                <div className="listing-badges">
                  <span className="badge badge-primary">{categoryLabel(data.categoryId)}</span>
                  {data.availability === 'available' && <span className="badge badge-success">Available</span>}
                  <span className="badge badge-neutral">
                    <Icon name="location" size={11} aria-hidden="true" /> {locationLabel(data.town)}
                  </span>
                </div>
                <h1 className="listing-title">{data.title}</h1>
                <p className="listing-sub">
                  {location.label}
                  {location.isApproximate && location.point != null && ' · approximate location'}
                </p>
                <p className="listing-reference">Reference: {reference}</p>
              </div>
              <div className="listing-price-block">
                <span className="listing-price">{formatPrice(data.rentAmount)}</span>
                <span className="listing-period">/{data.rentPeriod}</span>
                <span className="listing-price-label">per {data.rentPeriod}</span>
              </div>
            </div>

            <div className="listing-body">
              <section className="listing-section">
                <h2 className="section-title">About this listing</h2>
                <div className="listing-meta-row">
                  <span className="meta-item"><Icon name="calendar" size={14} aria-hidden="true" /> Listed {formatRelativeTime(data.createdAt)}</span>
                  {data.bedrooms != null && <span className="meta-item"><Icon name="bed" size={14} aria-hidden="true" /> {data.bedrooms === 0 ? 'Studio / bedsitter' : `${data.bedrooms} bedroom${data.bedrooms === 1 ? '' : 's'}`}</span>}
                  {data.bathrooms != null && <span className="meta-item"><Icon name="water" size={14} aria-hidden="true" /> {data.bathrooms} bathroom{data.bathrooms === 1 ? '' : 's'}</span>}
                </div>
                <p className="listing-description">{data.description}</p>
              </section>

              <section className="listing-section">
                <h2 className="section-title">Rent &amp; charges</h2>
                <div className="pricing-grid">
                  <div className="pricing-item">
                    <span className="pricing-label">Rent</span>
                    <span className="pricing-value">{formatPricePerPeriod(data.rentAmount, data.rentPeriod)}</span>
                  </div>
                  <div className="pricing-item">
                    <span className="pricing-label">Security deposit</span>
                    <span className="pricing-value">
                      {data.depositAmount != null ? formatPrice(data.depositAmount) : 'Ask the advertiser'}
                    </span>
                  </div>
                  <div className="pricing-item">
                    <span className="pricing-label">Availability</span>
                    <span className="pricing-value">
                      {data.availability === 'available'
                        ? 'Marked available by advertiser'
                        : data.availability === 'occupied'
                          ? 'Marked occupied'
                          : data.availability === 'unavailable'
                            ? 'Marked unavailable'
                            : 'Not confirmed — ask the advertiser'}
                    </span>
                  </div>
                </div>
                <p className="section-note">
                  Agency fees, service charges or other mandatory payments may apply. Confirm every
                  charge with the advertiser before paying. ERIKOT PROPERTIES does not collect rent or deposits.
                </p>
              </section>

              <section className="listing-section">
                <h2 className="section-title">Facilities &amp; features</h2>
                {facilities.length === 0 ? (
                  <p className="section-empty">No facilities listed.</p>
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
              </section>

              {canShowMap && (
                <section className="listing-section">
                  <h2 className="section-title">Location on the map</h2>
                  <p className="section-sub">
                    {location.isApproximate
                      ? 'This pin shows an approximate neighbourhood location, not the exact address.'
                      : 'The advertiser has allowed the exact location to be shown.'}
                  </p>
                  <PropertyMap
                    pins={mapPins}
                    center={[location.point!.lat, location.point!.lng]}
                    zoom={location.isApproximate ? 12 : 15}
                    height={260}
                    interactive={false}
                    ariaLabel={`Map showing the approximate location of ${data.title}`}
                  />
                </section>
              )}

              <section className="listing-section">
                <h2 className="section-title">Contact the advertiser</h2>
                <div className="contact-panel">
                  <p className="contact-intro">
                    Contact the advertiser directly. Your phone number is not shared unless you
                    choose to share it. Messages sent through ERIKOT PROPERTIES include the property title and
                    reference so the advertiser knows which property you mean.
                  </p>
                  <div className="contact-actions">
                    <a href={callHref} className="btn btn-primary btn-lg">
                      <Icon name="phone" size={18} aria-hidden="true" /> Call {callLabel}
                    </a>
                    <a
                      href={whatsAppLink(enquiryMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-lg"
                    >
                      <Icon name="whatsapp" size={18} aria-hidden="true" /> WhatsApp about this property
                    </a>
                    <a
                      href={`mailto:${encodeURIComponent(data.contact?.email ?? CONTACT.email)}?subject=${encodeURIComponent(`Enquiry: ${data.title} (${reference})`)}&body=${encodeURIComponent(enquiryMessage)}`}
                      className="btn btn-ghost btn-lg"
                    >
                      <Icon name="mail" size={18} aria-hidden="true" /> Email
                    </a>
                  </div>
                  <p className="contact-note">
                    <Icon name="shield" size={13} aria-hidden="true" />
                    ERIKOT PROPERTIES is a discovery and communication platform, not the landlord. Listings are
                    moderated, but always inspect a property and confirm ownership before paying.
                  </p>
                </div>
              </section>
            </div>

            <div className="listing-actions">
              <div className="action-buttons">
                <Link to={ROUTES.SAVED} className="btn btn-primary btn-lg">
                  <Icon name="bookmark" size={18} aria-hidden="true" /> Save listing
                </Link>
                <button type="button" className="btn btn-secondary btn-lg" onClick={handleShare}>
                  <Icon name="share" size={18} aria-hidden="true" /> Share
                </button>
                <button type="button" className="btn btn-ghost btn-lg report-btn" onClick={() => setShowReportOpen(true)}>
                  <Icon name="flag" size={18} aria-hidden="true" /> Report
                </button>
              </div>
              {shareNote && <p className="action-note" role="status">{shareNote}</p>}
            </div>

            <div className="listing-report">
              <h2 className="section-title">Report this listing</h2>
              <p className="section-sub">
                Help keep the marketplace safe. Reports are reviewed by moderation. You can also
                read our{' '}
                <Link to={ROUTES.COMPLAINTS}>Complaints, Reports and Takedown Policy</Link>.
              </p>

              {reportSent ? (
                <div className="report-success" role="status">
                  <Icon name="check" size={20} aria-hidden="true" />
                  <p><strong>Report sent</strong> — thank you. We review reports and remove listings that break the rules.</p>
                </div>
              ) : showReportOpen ? (
                <form className="report-form" onSubmit={handleReportSubmit} noValidate>
                  <div className="field">
                    <label className="field-label" htmlFor="reportReason">Reason</label>
                    <select
                      id="reportReason"
                      className="input select"
                      value={reportForm.reason}
                      onChange={(e) => setReportForm((f) => ({ ...f, reason: e.target.value }))}
                      required
                    >
                      <option value="">Choose a reason…</option>
                      <option value="inaccurate">Rent or details look misleading</option>
                      <option value="duplicate">Listing looks fake or duplicated</option>
                      <option value="unavailable">Property is not available</option>
                      <option value="scam">Suspected scam or payment request</option>
                      <option value="inappropriate">Inappropriate content</option>
                      <option value="other">Other issue</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="reportDetail">Details</label>
                    <textarea
                      id="reportDetail"
                      className="input"
                      rows={3}
                      placeholder="What made you report this listing? Please be specific."
                      value={reportForm.detail}
                      onChange={(e) => setReportForm((f) => ({ ...f, detail: e.target.value }))}
                      required
                    />
                  </div>
                  {reportError && <p className="field-error" role="alert">{reportError}</p>}
                  <div className="report-actions">
                    <button type="submit" className="btn btn-primary" disabled={reportSending}>
                      {reportSending ? 'Sending…' : 'Send report'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setShowReportOpen(false)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <button type="button" className="btn btn-link report-open-btn" onClick={() => setShowReportOpen(true)}>
                  <Icon name="flag" size={14} aria-hidden="true" /> Report this listing
                </button>
              )}
            </div>
          </div>
        </div>

        <section className="listing-related">
          <h2 className="section-title">More rentals to explore</h2>
          <div className="related-grid">
            <article className="related-card">
              <img src="/assets/Golden-Hour Hillside Settlement.png" alt="Hillside settlement" width={200} height={140} loading="lazy" className="related-img" />
              <div className="related-body">
                <h3 className="related-title">Single rooms and family homes</h3>
                <p className="related-price">Browse affordable rentals across Uganda</p>
                <Link to={ROUTES.EXPLORE} className="related-link btn btn-ghost btn-sm">Explore <Icon name="arrowRight" size={12} aria-hidden="true" /></Link>
              </div>
            </article>
            <article className="related-card">
              <img src="/assets/Vibrant Urban Market Shops.png" alt="Shops on a market street" width={200} height={140} loading="lazy" className="related-img" />
              <div className="related-body">
                <h3 className="related-title">Shops and commercial premises</h3>
                <p className="related-price">Find affordable business space</p>
                <Link to={`${ROUTES.EXPLORE}?categoryId=shop`} className="related-link btn btn-ghost btn-sm">View shops <Icon name="arrowRight" size={12} aria-hidden="true" /></Link>
              </div>
            </article>
            <article className="related-card">
              <img src="/assets/Colorful Self-Contained Urban Home-2.png" alt="Colourful self-contained home" width={200} height={140} loading="lazy" className="related-img" />
              <div className="related-body">
                <h3 className="related-title">See rentals on the map</h3>
                <p className="related-price">Search by area and rent range</p>
                <Link to={ROUTES.MAP} className="related-link btn btn-ghost btn-sm">Open map <Icon name="arrowRight" size={12} aria-hidden="true" /></Link>
              </div>
            </article>
          </div>
        </section>
      </div>
      <LayoutShell />
    </>
  );
}
