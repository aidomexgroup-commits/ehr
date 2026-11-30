import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatPrice } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const TOWN = UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala';

type Status = 'published' | 'draft' | 'pending' | 'archived';

interface DashboardListing {
  id: string;
  title: string;
  slug: string;
  image: string;
  rentAmount: number;
  rentPeriod: string;
  categoryId: string;
  description: string;
  features: string[];
  status: Status;
  views: number;
  saveAction: boolean;
  createdAt: string;
  updatedAt: string;
  publishAction: boolean;
  visibility: 'phone' | 'whatsapp' | 'public';
  videos?: string[];
}

const listings: DashboardListing[] = [
  {
    id: 'l-1',
    title: 'Self-contained room near town',
    slug: 'self-contained-room-near-town',
    image: 'Golden-Hour Row Houses.png',
    rentAmount: 450000,
    rentPeriod: 'month',
    categoryId: 'self-contained',
    description: 'A well-located self-contained room with running water and electricity. Close to town centre and public transport. Clean compound with security.',
    features: ['water', 'electricity', 'security', 'parking'],
    status: 'published',
    views: 34,
    saveAction: false,
    createdAt: 'Oct 12',
    updatedAt: 'Oct 12',
    publishAction: false,
    visibility: 'public',
    videos: ['sample-video-walkthrough.mp4'],
  },
  {
    id: 'l-2',
    title: 'Single room around Kireka',
    slug: 'single-room-kireka',
    image: 'Golden-Hour Hillside Settlement.png',
    rentAmount: 350000,
    rentPeriod: 'month',
    categoryId: 'single-room',
    description: 'A single room in a quiet area near schools and a market. Good for a student or first jobholder.',
    features: ['water', 'electricity'],
    status: 'draft',
    views: 0,
    saveAction: false,
    createdAt: 'Oct 8',
    updatedAt: 'Oct 9',
    publishAction: false,
    visibility: 'phone',
  },
  {
    id: 'l-3',
    title: 'Two-bedroom house near Bwaise',
    slug: 'two-bedroom-bwaise',
    image: 'Colorful Self-Contained Urban Home-2.png',
    rentAmount: 1200000,
    rentPeriod: 'month',
    categoryId: 'two-bedroom',
    description: 'A two-bedroom house with a sitting room, store and compound. Close to a road with easy access.',
    features: ['water', 'electricity', 'security', 'parking', 'compound'],
    status: 'pending',
    views: 87,
    saveAction: false,
    createdAt: 'Oct 5',
    updatedAt: 'Oct 5',
    publishAction: true,
    visibility: 'public',
  },
  {
    id: 'l-4',
    title: 'Bedsitter in Nansana',
    slug: 'bedsitter-nansana',
    image: 'Vibrant Urban Market Shops.png',
    rentAmount: 280000,
    rentPeriod: 'month',
    categoryId: 'bedsitter',
    description: 'A bedsitter in a secure compound. Shared kitchen and bathrooms available nearby.',
    features: ['water', 'electricity'],
    status: 'archived',
    views: 12,
    saveAction: true,
    createdAt: 'Sep 2',
    updatedAt: 'Sep 2',
    publishAction: false,
    visibility: 'phone',
  },
];

const STATUS_ORDER: Status[] = ['published', 'draft', 'pending', 'archived'];

const STATUS_LABELS: Record<Status, string> = {
  published: 'Published',
  draft: 'Draft',
  pending: 'Pending review',
  archived: 'Archived',
};

const STATUS_ACTIONS: Record<Status, { active?: string }> = {
  published: { active: 'edit' },
  draft: { active: 'edit' },
  pending: {},
  archived: {},
};

export function DashboardListingsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [showConfirm, setShowConfirm] = useState<string | null>(null);
  const [draftListing, setDraftListing] = useState<DashboardListing | undefined>();
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [lastActivity, setLastActivity] = useState<string>('');

  const filtered = filter === 'all'
    ? listings
    : listings.filter((l) => l.status === filter);

  const togglePublish = (id: string, current: Status) => {
    if (current === 'pending') return;
    const target = current === 'published' ? 'archived' : 'draft';
    setShowConfirm(id);
    setDraftListing(listings.find((l) => l.id === id));
    if (current === 'published') {
      setUnsavedChanges(true);
      setLastActivity(`${listings.find((l) => l.id === id)?.title} moved to archived`);
    } else {
      setUnsavedChanges(true);
      setLastActivity(`${listings.find((l) => l.id === id)?.title} changed to draft`);
    }
  };

  const confirmChange = () => {
    if (showConfirm && draftListing) {
      setUnsavedChanges(false);
      setLastActivity(`${draftListing.title} updated`);
    }
    setShowConfirm(null);
    setDraftListing(undefined);
  };

  const cancelChange = () => {
    setShowConfirm(null);
    setDraftListing(undefined);
    setUnsavedChanges(false);
  };

  const quickDraft = (listing: DashboardListing) => {
    setDraftListing({ ...listing, status: 'draft', visibility: 'phone', title: `${listing.title} (draft)` });
    setUnsavedChanges(true);
    setLastActivity(`${listing.title} prepared as draft`);
  };

  const openEdit = (listing: DashboardListing) => {
    if (unsavedChanges) {
      setLastActivity('Unsaved changes on draft listing');
      return;
    }
    navigate(ROUTES.DASHBOARD_LISTING_EDIT.replace(':id', listing.id), { replace: false });
  };

  return (
    <>
      <NavBar />
      <main className="dashboard-shell container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
          <span aria-hidden="true">›</span>
          <span>Listings</span>
        </nav>
        <div className="page-title-row">
          <div>
            <h1 className="page-title">Listings</h1>
            <p className="page-sub">Manage the properties you posted. Use the filter to see drafts, pending reviews and archived listings.</p>
          </div>
          <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary"><Icon name="plus" size={16} aria-hidden="true" /> Post a property</Link>
        </div>

        <div className="filter-bar">
          <div className="filter-group" data-what="list" role="group" aria-label="List filter">
            {(['all', ...STATUS_ORDER] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={`filter-chip ${filter === s ? 'active' : ''}`}
                data-filter={s}
                onClick={() => setFilter(s)}
                aria-pressed={filter === s}
              >
                {s === 'all' ? 'All listings' : STATUS_LABELS[s]}
                {s !== 'all' && listings.filter((l) => l.status === s).length > 0 && <span className="chip-count">{listings.filter((l) => l.status === s).length}</span>}
              </button>
            ))}
          </div>
          {unsavedChanges && (
            <div className="unsaved-notice" data-what="unsaved">
              <Icon name="warning" size={14} aria-hidden="true" />
              { unsavedChanges ? `You have unsaved changes to a listing. ` : '' }
              { unsavedChanges && <span>Review before adding a new listing.</span> }
              <button className="notice-link" type="button" onClick={() => { setUnsavedChanges(false); setLastActivity('Changes discarded'); }}>Discard</button>
            </div>
          )}
          {lastActivity && <div className="last-activity" data-what="activity"><Icon name="clock" size={12} aria-hidden="true" /> Last action: <strong>{lastActivity}</strong></div>}
        </div>

        <div className="listings-section" data-what={`listings-${filter}`}>
          {filtered.length === 0 ? (
            <div className="empty-state">
              <Icon name="fileText" size={32} aria-hidden="true" />
              <p className="empty-title">No listings in this view</p>
              <p className="empty-desc">Post a property to get started.</p>
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary">Post a property</Link>
            </div>
          ) : (
            <ul className="listings-grid" data-what="grid">
              {filtered.map((listing) => (
                <li key={listing.id} className="listing-card card" data-listing="md" data-what={`listing-${listing.id}`}>
                  <div className="listing-media" data-what="media">
                    <img src={`assets/${listing.image}`} alt={listing.title} loading="lazy" width={160} height={100} className="listing-media-img" />
                    <div className="listing-status-pill" data-status={listing.status}>
                      <Icon name={listing.status === 'published' ? 'check' : listing.status === 'draft' ? 'pencil' : listing.status === 'pending' ? 'clock' : 'archive'} size={12} aria-hidden="true" />
                      {STATUS_LABELS[listing.status]}
                    </div>
                  </div>
                  <div className="listing-body" data-what="body">
                    <div className="listing-meta" data-what="meta">
                      <span className="listing-price" data-what="price">{formatPrice(listing.rentAmount)}/{listing.rentPeriod}</span>
                      <span className="listing-views" data-what="views"><Icon name="eye" size={12} aria-hidden="true" /> {listing.views}</span>
                    </div>
                    <h3 className="listing-title" data-what="title">{listing.title}</h3>
                    <p className="listing-desc" data-what="desc">{listing.description.slice(0, 120)}{listing.description.length > 120 ? '…' : ''}</p>
                    <div className="listing-tags" data-what="tags">
                      <span className="badge badge-sm badge-neutral">{listing.categoryId === 'self-contained' ? 'Self-contained' : listing.categoryId === 'single-room' ? 'Single room' : listing.categoryId === 'two-bedroom' ? 'Two-bedroom' : listing.categoryId === 'bedsitter' ? 'Bedsitter' : 'Listing'}</span>
                      <span className="badge badge-sm badge-neutral"><Icon name="mapPin" size={11} aria-hidden="true" /> {listing.visibility}</span>
                    </div>
                  </div>
                  <div className="listing-footer" data-what="footer">
                    <div className="listing-footer-meta">
                      <span className="listing-date">Updated {listing.updatedAt}</span>
                      {listing.saveAction && !listing.publishAction && <span className="listing-saved">Saved as draft</span>}
                    </div>
                    <div className="listing-actions" data-what="actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => openEdit(listing)}
                        data-action="edit"
                      >
                        <Icon name="pencil" size={14} aria-hidden="true" /> Edit
                      </button>
                      {listing.status === 'published' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => togglePublish(listing.id, listing.status)}
                          data-action="archive"
                        >
                          <Icon name="archive" size={14} aria-hidden="true" /> Archive
                        </button>
                      )}
                      {listing.status !== 'published' && listing.status !== 'pending' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => quickDraft(listing)}
                          data-action="prep"
                        >
                          <Icon name="play" size={14} aria-hidden="true" /> Prep for review
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          if (listing.status === 'published') return;
                          setShowConfirm(listing.id);
                          setDraftListing(listing);
                          setLastActivity(`${listing.title} marked for review`);
                        }}
                        data-action={listing.status === 'pending' ? 'pending' : 'submit'}
                        disabled={listing.status === 'pending'}
                      >
                        <Icon name={listing.status === 'pending' ? 'clock' : 'arrowUpRight'} size={14} aria-hidden="true" />
                        {listing.status === 'pending' ? 'Pending' : 'Submit'}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="listings-summary" data-what="summary">
          <div className="summary-row">
            <span>Total listings</span>
            <strong>{listings.length}</strong>
          </div>
          <div className="summary-row">
            <span>Published</span>
            <strong>{listings.filter((l) => l.status === 'published').length}</strong>
          </div>
          <div className="summary-row">
            <span>Drafts</span>
            <strong>{listings.filter((l) => l.status === 'draft').length}</strong>
          </div>
          <div className="summary-row">
            <span>Pending review</span>
            <strong>{listings.filter((l) => l.status === 'pending').length}</strong>
          </div>
          <div className="summary-row">
            <span>Archived</span>
            <strong>{listings.filter((l) => l.status === 'archived').length}</strong>
          </div>
        </div>

        {showConfirm && draftListing && (
          <div className="confirm-panel" data-what="confirm" role="alertdialog" aria-live="polite">
            <div className="confirm-card card">
              <div className="confirm-head">
                <Icon name="info" size={20} aria-hidden="true" />
                <div>
                  <h3 className="confirm-title">
                    {draftListing.status === 'published' ? 'Archive this listing?' : 'Mark for review?'}
                  </h3>
                  <p className="confirm-desc">
                    {draftListing.status === 'published'
                      ? `You are about to archive "${draftListing.title}". It will no longer be visible to the public. You can restore it later from archived listings.`
                      : 'This will send the listing to moderation for review. You can still edit it while it is pending.'}
                  </p>
                </div>
              </div>
              <div className="confirm-actions">
                <button type="button" className="btn btn-secondary" onClick={cancelChange}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={confirmChange}>Confirm</button>
              </div>
            </div>
          </div>
        )}
      </main>
      <style>{`
        .dashboard-shell {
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
        .page-title-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: var(--space-4);
          margin-bottom: var(--space-5);
          flex-wrap: wrap;
        }
        .page-title {
          font-size: 1.6rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
          max-width: 500px;
        }
        .filter-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-3) 0;
          margin-bottom: var(--space-4);
          border-bottom: 1px solid var(--color-border);
        }
        .filter-group {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          flex: 1;
        }
        .filter-chip {
          background: transparent;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-pill);
          padding: 5px 12px;
          font-size: 0.8rem;
          font-weight: 500;
          color: var(--color-ink);
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .filter-chip.active {
          background: var(--color-primary);
          color: white;
          border-color: var(--color-primary);
        }
        .filter-chip.active .chip-count {
          background: rgba(255,255,255,0.3);
          color: white;
        }
        .filter-chip .chip-count {
          font-size: 0.65rem;
          font-weight: 700;
          background: var(--color-bg);
          color: var(--color-muted);
          padding: 1px 6px;
          border-radius: var(--radius-pill);
        }
        .unsaved-notice {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.78rem;
          color: var(--color-warning);
          padding: var(--space-2) var(--space-3);
          background: rgba(205,130,0,0.1);
          border-radius: var(--radius);
          margin-left: auto;
        }
        .notice-link {
          background: transparent;
          border: none;
          color: var(--color-warning);
          font-weight: 600;
          text-decoration: underline;
          cursor: pointer;
          font-family: inherit;
          font-size: inherit;
        }
        .last-activity {
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .listings-section {
          margin: var(--space-4) 0;
        }
        .listings-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
        }
        @media (min-width: 720px) {
          .listings-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        .listing-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
          box-shadow: var(--shadow-sm);
        }
        .listing-media {
          position: relative;
          aspect-ratio: 8/5;
          background: var(--color-bg);
          border-radius: var(--radius);
          overflow: hidden;
        }
        .listing-media-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .listing-status-pill {
          position: absolute;
          top: var(--space-2);
          right: var(--space-2);
          background: rgba(0,0,0,0.55);
          color: white;
          font-size: 0.65rem;
          padding: 3px 8px;
          border-radius: var(--radius-pill);
          display: flex;
          align-items: center;
          gap: 4px;
          text-transform: capitalize;
          backdrop-filter: blur(2px);
        }
        .listing-body {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .listing-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .listing-price {
          font-weight: 600;
          color: var(--color-primary-dark);
          font-size: 0.9rem;
        }
        .listing-views {
          font-size: 0.75rem;
          color: var(--color-muted);
          display: flex;
          align-items: center;
          gap: 3px;
        }
        .listing-title {
          font-size: 1rem;
          margin: 0;
        }
        .listing-desc {
          font-size: 0.8rem;
          color: var(--color-muted);
          margin: 0;
        }
        .listing-tags {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
        }
        .listing-footer {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
          padding-top: var(--space-3);
          border-top: 1px solid var(--color-border);
          margin-top: var(--space-1);
        }
        .listing-footer-meta {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.75rem;
          color: var(--color-muted);
          min-height: 16px;
        }
        .listing-date {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .listing-saved {
          color: var(--color-primary-dark);
        }
        .listing-actions {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          align-items: center;
        }
        .listing-actions .btn-ghost {
          font-size: 0.78rem;
        }
        .listing-actions .btn-primary {
          font-size: 0.78rem;
        }
        .listings-summary {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-4);
          background: var(--color-bg);
          padding: var(--space-4);
          border-radius: var(--radius);
          margin-top: var(--space-4);
        }
        .summary-row {
          display: flex;
          align-items: baseline;
          gap: var(--space-2);
          font-size: 0.85rem;
          color: var(--color-muted);
        }
        .summary-row strong {
          color: var(--color-ink);
        }
        .confirm-panel {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--space-4);
          z-index: 20;
        }
        .confirm-card {
          background: white;
          border-radius: var(--radius-lg);
          padding: var(--space-6);
          max-width: 480px;
          width: 100%;
          box-shadow: var(--shadow);
        }
        .confirm-head {
          display: flex;
          gap: var(--space-3);
          margin-bottom: var(--space-4);
          color: var(--color-primary-dark);
        }
        .confirm-title {
          font-size: 1.1rem;
          margin: 0 0 var(--space-2);
          color: var(--color-ink);
        }
        .confirm-desc {
          font-size: 0.85rem;
          color: var(--color-muted);
          margin: 0;
          line-height: 1.5;
        }
        .confirm-actions {
          display: flex;
          gap: var(--space-2);
          justify-content: flex-end;
        }
        .badge[data-status="published"] { color: var(--color-primary-dark); }
        .badge[data-status="draft"] { color: var(--color-muted); }
        .badge[data-status="pending"] { background: rgba(205,130,0,0.15); color: #8f6400; }
        .badge[data-status="archived"] { color: var(--color-muted); }
        .badge-sm {
          font-size: 0.7rem;
          padding: 3px 8px;
          border-radius: var(--radius-pill);
          font-weight: 500;
          background: var(--color-bg);
          color: var(--color-muted);
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .badge-neutral {
          color: var(--color-muted);
        }
      `}</style>
    </>
  );
}
