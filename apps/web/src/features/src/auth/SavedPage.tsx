import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatPrice } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';
import { SAMPLE_FEATURED_LISTINGS } from '@/features/src/landing/HomePage';

export function SavedPage() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  const savedListings = SAMPLE_FEATURED_LISTINGS.slice(0, 3).map((listing, i) => ({
    ...listing,
    savedAt: '2 days ago',
  }));

  const savedRequests = [
    {
      id: 'req-1',
      title: 'Looking for a single room around Kireka',
      budget: 'UGX 50,000 – 70,000 per month',
      town: UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala',
      propertyType: 'Self-contained room',
      createdAt: '5 days ago',
    },
    {
      id: 'req-2',
      title: 'Two-bedroom house near Mpererwe',
      budget: 'UGX 700,000 – 900,000 per month',
      town: UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala',
      propertyType: 'Two-bedroom house',
      createdAt: '1 week ago',
    },
  ];

  function toggleSaving(id: string, currentlySaving: boolean) {
    setSaving((s) => ({ ...s, [id]: currentlySaving }));
  }

  return (
    <>
      <NavBar />
      <div className="saved-shell container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
          <span aria-hidden="true">›</span>
          <span>Saved</span>
        </nav>
        <h1 className="page-title">Saved</h1>
        <p className="page-sub">Properties and housing requests you saved. In production, you would also see wishlist notes and matching suggestions here.</p>

        <section className="saved-section">
          <h2 className="section-title">Saved properties</h2>
          {savedListings.length === 0 ? (
            <div className="empty-card card">
              <Icon name="bookmark" size={32} aria-hidden="true" />
              <p className="empty-title">No saved properties yet</p>
              <p className="empty-desc">Browse rentals and tap the bookmark to save one here.</p>
              <Link to={ROUTES.EXPLORE} className="btn btn-primary">Browse rentals</Link>
            </div>
          ) : (
            <div className="saved-grid">
              {savedListings.map((listing) => (
                <article key={listing.id} className="saved-card card" data-what="list">
                  <div className="saved-media">
                    <img src={`assets/${listing.image}`} alt={listing.title} loading="lazy" width={240} height={150} className="saved-media-img" />
                    <div className="saved-media-actions">
                      <button className="saved-action" onClick={() => toggleSaving(listing.id, !saving[listing.id])} aria-label="Bookmark">
                        <Icon name="bookmark" size={18} aria-hidden="true" /> {saving[listing.id] ? 'Saving…' : ''}Saved
                      </button>
                      <Link to={`/listing/${listing.slug}`} className="saved-action link">
                        <Icon name="eye" size={18} aria-hidden="true" /> View
                      </Link>
                      <Link to={`/listing/${listing.slug}#contact`} className="saved-action link">
                        <Icon name="phone" size={18} aria-hidden="true" /> Contact
                      </Link>
                    </div>
                  </div>
                  <div className="saved-body">
                    <div className="saved-meta">
                      <span className="saved-price">{formatPrice(listing.rentAmount)}/{listing.rentPeriod}</span>
                      <span className="saved-town">{listing.town}</span>
                    </div>
                    <h3 className="saved-title">{listing.title}</h3>
                    <p className="saved-desc">{listing.description.slice(0, 60)}…</p>
                    <div className="saved-tags">
                      <span className="badge badge-sm badge-neutral">{listing.categoryId === 'single-room' ? 'Single room' : listing.categoryId === 'self-contained' ? 'Self-contained' : 'Apartment'}</span>
                      <span className="badge badge-sm badge-neutral"><Icon name="star" size={11} aria-hidden="true" /> {listing.rating}</span>
                    </div>
                  </div>
                  <div className="saved-footer">
                    <span className="saved-saved-at">Saved {listing.savedAt}</span>
                    <Link to={`/listing/${listing.slug}#contact`} className="view-btn btn btn-primary btn-sm">Contact landlord</Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="saved-section">
          <h2 className="section-title">Saved housing requests</h2>
          {savedRequests.length === 0 ? (
            <div className="empty-card card">
              <Icon name="message" size={32} aria-hidden="true" />
              <p className="empty-title">No saved requests yet</p>
              <p className="empty-desc">Post a housing request to match landlords with your needs.</p>
              <Link to={ROUTES.POST_REQUEST} className="btn btn-primary">Post a request</Link>
            </div>
          ) : (
            <div className="requests-list">
              {savedRequests.map((req) => (
                <div key={req.id} className="request-card card" data-what="request">
                  <div className="request-body">
                    <div className="request-meta">
                      <span className="badge badge-primary badge-sm">Housing request</span>
                      <span className="request-date">Posted {req.createdAt}</span>
                    </div>
                    <h3 className="request-title">{req.title}</h3>
                    <p className="request-desc">{req.budget} · {req.town}</p>
                    <div className="request-tags">
                      <span className="badge badge-sm badge-neutral">{req.propertyType}</span>
                      <span className="badge badge-sm badge-neutral"><Icon name="search" size={11} aria-hidden="true" /> {req.town}</span>
                    </div>
                  </div>
                  <div className="request-actions">
                    <Link to={`/request/${req.id}`} className="btn btn-ghost btn-sm"><Icon name="pencil" size={14} aria-hidden="true" /> View</Link>
                    <button className="btn btn-ghost btn-sm"><Icon name="trash" size={14} aria-hidden="true" /> Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="saved-section">
          <h2 className="section-title">Saved messages</h2>
          <div className="empty-card card">
            <Icon name="message" size={32} aria-hidden="true" />
            <p className="empty-title">No saved messages yet</p>
            <p className="empty-desc">Conversations with landlords and agents will appear here once you start interacting.</p>
            <Link to={ROUTES.MESSAGES} className="btn btn-primary">Go to messages</Link>
          </div>
        </section>
      </div>
      <style>{`
        .saved-shell {
          padding-top: var(--space-6);
          padding-bottom: var(--space-16);
          max-width: 960px;
        }
        .breadcrumb {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.85rem;
          color: var(--color-muted);
          margin-bottom: var(--space-4);
        }
        .breadcrumb a {
          color: var(--color-primary-dark);
          text-decoration: none;
        }
        .breadcrumb a:hover {
          text-decoration: underline;
        }
        .page-title {
          font-size: 1.6rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
        }
        .saved-section {
          margin-top: var(--space-9);
        }
        .section-title {
          font-size: 1.1rem;
          margin-bottom: var(--space-4);
          padding-top: var(--space-5);
          border-top: 1px solid var(--color-border);
        }
        .saved-section:first-child .section-title {
          border-top: none;
          padding-top: 0;
        }
        .saved-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
        }
        @media (min-width: 640px) {
          .saved-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        .saved-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          box-shadow: var(--shadow-sm);
        }
        .saved-media {
          position: relative;
          aspect-ratio: 8/5;
          background: var(--color-bg);
          overflow: hidden;
        }
        .saved-media-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 300ms ease;
        }
        .saved-card:hover .saved-media-img {
          transform: scale(1.04);
        }
        .saved-media-actions {
          position: absolute;
          top: 8px;
          left: 8px;
          display: flex;
          gap: var(--space-2);
          background: rgba(0,0,0,0.45);
          padding: var(--space-1) var(--space-2);
          border-radius: var(--radius);
          backdrop-filter: blur(2px);
        }
        .saved-action {
          background: rgba(255,255,255,0.9);
          border: none;
          padding: var(--space-1) var(--space-2);
          border-radius: var(--radius);
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.78rem;
          font-weight: 600;
          color: var(--color-ink);
          cursor: pointer;
          font-family: inherit;
          transition: background 120ms ease;
        }
        .saved-action .link {
          background: transparent;
          color: white;
          text-decoration: none;
          padding: 0;
        }
        .saved-action .link:hover {
          color: rgba(255,255,255,0.95);
        }
        .saved-action:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }
        .saved-body {
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
          flex: 1;
        }
        .saved-meta {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: var(--space-2);
        }
        .saved-price {
          font-size: 0.85rem;
          color: var(--color-primary-dark);
          font-weight: 600;
        }
        .saved-town {
          font-size: 0.75rem;
          color: var(--color-muted);
          text-align: right;
          margin-top: 2px;
        }
        .saved-title {
          font-size: 1rem;
          margin: 0;
        }
        .saved-desc {
          font-size: 0.8rem;
          color: var(--color-muted);
          margin: 0;
        }
        .saved-tags {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          margin-top: var(--space-1);
        }
        .saved-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 var(--space-4) var(--space-3);
          border-top: 1px dashed var(--color-border);
          margin: 0 var(--space-4);
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .view-btn {
          align-self: flex-start;
        }
        .saved-saved-at {
          margin-right: var(--space-2);
        }
        .requests-list {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .request-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          box-shadow: var(--shadow-sm);
        }
        .request-body {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .request-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: var(--space-2);
        }
        .request-date {
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .request-title {
          font-size: 1rem;
          margin: 0;
        }
        .request-desc {
          font-size: 0.85rem;
          color: var(--color-muted);
          margin: 0;
        }
        .request-tags {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          margin-top: var(--space-1);
        }
        .request-actions {
          display: flex;
          gap: var(--space-2);
          justify-content: flex-end;
          padding-top: var(--space-3);
          border-top: 1px dashed var(--color-border);
        }
        .empty-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-8) var(--space-6);
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-3);
          box-shadow: var(--shadow-sm);
          color: var(--color-muted);
        }
        .empty-title {
          font-size: 1.1rem;
          color: var(--color-ink);
          margin: 0;
        }
        .empty-desc {
          max-width: 380px;
          margin: 0;
        }
      `}</style>
    </>
  );
}
