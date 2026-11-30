import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatPrice } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const TOWN = UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala';

type QueueStatus = 'all' | 'pending' | 'published' | 'flagged' | 'archived';

interface AdminListing {
  id: string;
  title: string;
  slug: string;
  image: string;
  rentAmount: number;
  rentPeriod: string;
  town: string;
  status: 'pending' | 'published' | 'flagged' | 'archived';
  views: number;
  reports: number;
  createdAt: string;
  flaggedReason?: string;
}

const listings: AdminListing[] = [
  { id: 'l-1', title: 'Self-contained room near town', slug: 'self-contained-room-near-town', image: 'Golden-Hour Row Houses.png', rentAmount: 450000, rentPeriod: 'month', town: TOWN, status: 'published', views: 34, reports: 0, createdAt: 'Oct 12' },
  { id: 'l-2', title: 'Single room around Kireka', slug: 'single-room-kireka', image: 'Golden-Hour Hillside Settlement.png', rentAmount: 350000, rentPeriod: 'month', town: TOWN, status: 'pending', views: 0, reports: 0, createdAt: 'Oct 8', flaggedReason: '' },
  { id: 'l-3', title: 'Two-bedroom house near Bwaise', slug: 'two-bedroom-bwaise', image: 'Colorful Self-Contained Urban Home-2.png', rentAmount: 1200000, rentPeriod: 'month', town: TOWN, status: 'pending', views: 87, reports: 0, createdAt: 'Oct 5' },
  { id: 'l-4', title: 'Bedsitter in Nansana', slug: 'bedsitter-nansana', image: 'Vibrant Urban Market Shops.png', rentAmount: 280000, rentPeriod: 'month', town: TOWN, status: 'flagged', views: 12, reports: 2, createdAt: 'Sep 2', flaggedReason: 'Repeated reports of misleading rent' },
  { id: 'l-5', title: 'Single room in Kireka', slug: 'single-room-kireka', image: 'Golden-Hour Hillside Settlement.png', rentAmount: 350000, rentPeriod: 'month', town: TOWN, status: 'archived', views: 18, reports: 0, createdAt: 'Sep 18' },
];

const QUEUE: { value: QueueStatus; label: string }[] = [
  { value: 'pending', label: 'Pending review' },
  { value: 'published', label: 'Published' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

export function AdminListingsPage() {
  const navigate = useNavigate();
  const [queue, setQueue] = useState<QueueStatus>('pending');
  const [actions, setActions] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});

  const filtered = queue === 'all' ? listings : listings.filter((l) => l.status === queue);

  async function performAction(listing: AdminListing, action: string) {
    if (!actionLoading[listing.id]) {
      setActionLoading((a) => ({ ...a, [listing.id]: true }));
      try {
        await new Promise((r) => setTimeout(r, 600));
        setActions((a) => ({ ...a, [listing.id]: action }));
        setActionLoading((a) => ({ ...a, [listing.id]: false }));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        setActionLoading((a) => ({ ...a, [listing.id]: false }));
      }
    }
  }

  const pendingCount = listings.filter((l) => l.status === 'pending').length;
  const flaggedCount = listings.filter((l) => l.status === 'flagged').length;

  return (
    <>
      <NavBar />
      <main className="admin-shell container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
          <span aria-hidden="true">›</span>
          <span data-what="current">Admin</span>
          <span aria-hidden="true">›</span>
          <span>All listings</span>
        </nav>
        <div className="page-header">
          <div>
            <h1 className="page-title">All listings</h1>
            <p className="page-sub">{listings.length} listings · {pendingCount} pending review · {flaggedCount} flagged</p>
          </div>
        </div>

        <div className="filter-bar">
          <div className="filter-group" data-what="queue" role="group" aria-label="Filter by queue">
            {QUEUE.map((q) => (
              <button
                key={q.value}
                type="button"
                className={`queue-chip ${queue === q.value ? 'active' : ''}`}
                data-what={`queue-${q.value}`}
                onClick={() => setQueue(q.value)}
                aria-pressed={queue === q.value}
              >
                {q.label}
                {q.value !== 'all' && listings.filter((l) => l.status === q.value).length > 0 && <span className="queue-count">{listings.filter((l) => l.status === q.value).length}</span>}
              </button>
            ))}
          </div>
          <div className="action-summary" data-what="summary">
            <span className="summary-item" data-what="item">Last action: <strong data-what="last">None</strong></span>
          </div>
        </div>

        <div className="listings-section" data-what={`listings-${queue}`}>
          {filtered.length === 0 ? (
            <div className="empty-state" data-what="empty">
              <Icon name="fileText" size={32} aria-hidden="true" />
              <p className="empty-title">No listings in this queue</p>
              <p className="empty-desc">Listings submitted by users will appear here for review.</p>
            </div>
          ) : (
            <ul className="listings-grid" data-what="grid">
              {filtered.map((listing) => (
                <li key={listing.id} className="listing-card card" data-listing="md" data-what={`listing-${listing.id}`}>
                  <div className="listing-media" data-what="media">
                    <img src={`assets/${listing.image}`} alt={listing.title} loading="lazy" width={160} height={100} className="listing-media-img" />
                    <div className="listing-status-pill" data-status={listing.status} data-what="pill">
                      <Icon name={listing.status === 'published' ? 'check' : listing.status === 'pending' ? 'clock' : listing.status === 'flagged' ? 'flag' : 'archive'} size={12} aria-hidden="true" />
                      {listing.status === 'pending' ? 'Pending' : listing.status === 'published' ? 'Live' : listing.status === 'flagged' ? 'Flagged' : 'Archived'}
                    </div>
                  </div>
                  <div className="listing-body" data-what="body">
                    <div className="listing-meta" data-what="meta">
                      <span className="listing-price" data-what="price">{formatPrice(listing.rentAmount)}/{listing.rentPeriod}</span>
                      <span className="listing-town" data-what="town"><Icon name="mapPin" size={12} aria-hidden="true" /> {listing.town}</span>
                    </div>
                    <h3 className="listing-title" data-what="title">{listing.title}</h3>
                    <p className="listing-desc" data-what="desc">{listing.description.slice(0, 120)}{listing.description.length > 120 ? '…' : ''}</p>
                    <div className="listing-footer" data-what="footer">
                      <span className="listing-stats" data-what="stats">
                        <Icon name="eye" size={12} aria-hidden="true" /> {listing.views} views
                      </span>
                      {listing.reports > 0 && (
                        <span className="listing-reports" data-what="reports" style={{ background: listing.reports > 1 ? 'rgba(196,69,45,0.1)' : '', color: listing.reports > 1 ? 'var(--color-danger)' : 'var(--color-muted)' }}>
                          <Icon name="shield" size={12} aria-hidden="true" /> {listing.reports} report{listing.reports > 1 ? 's' : ''}
                        </span>
                      )}
                      {listing.flaggedReason && (
                        <span className="listing-flag-reason" data-what="reason">{listing.flaggedReason}</span>
                      )}
                      <span className="listing-date" data-what="date">Submitted {listing.createdAt}</span>
                    </div>
                  </div>
                  <div className="listing-actions" data-what="actions">
                    <Link to={`/listing/${listing.slug}`} className="action-link btn btn-ghost btn-sm" data-action="view"><Icon name="eye" size={14} aria-hidden="true" /> View</Link>
                    {listing.status === 'pending' && (
                      <>
                        <button type="button" className="action-link btn btn-primary btn-sm" data-action="publish" onClick={() => performAction(listing, 'publish')} disabled={actionLoading[listing.id]}>
                          {actionLoading[listing.id] ? 'Publishing…' : <><Icon name="check" size={14} aria-hidden="true" /> Publish</>}
                        </button>
                        <button type="button" className="action-link btn btn-ghost btn-sm" data-action="reject" onClick={() => performAction(listing, 'reject')} disabled={actionLoading[listing.id]}>
                          <Icon name="x" size={14} aria-hidden="true" /> Reject
                        </button>
                      </>
                    )}
                    {listing.status === 'flagged' && (
                      <button type="button" className="action-link btn btn-danger btn-sm" data-action="remove" onClick={() => performAction(listing, 'remove')} disabled={actionLoading[listing.id]}>
                        {actionLoading[listing.id] ? 'Removing…' : <><Icon name="trash" size={14} aria-hidden="true" /> Remove</>}
                      </button>
                    )}
                    {listing.status === 'published' && (
                      <button type="button" className="action-link btn btn-ghost btn-sm" data-action="archive" onClick={() => performAction(listing, 'archive')} disabled={actionLoading[listing.id]}>
                        <Icon name="archive" size={14} aria-hidden="true" /> Archive
                      </button>
                    )}
                    <button type="button" className="action-link btn btn-ghost btn-sm" data-action="flag" onClick={() => performAction(listing, 'flag')} disabled={actionLoading[listing.id]}>
                      <Icon name="flag" size={14} aria-hidden="true" /> Flag
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="admin-summary" data-what="summary">
          <div className="summary-row">
            <span>Total listings</span>
            <strong>{listings.length}</strong>
          </div>
          <div className="summary-row" data-what="row-pending">
            <span data-what="label">Pending review</span>
            <strong data-what="count">{pendingCount}</strong>
          </div>
          <div className="summary-row" data-what="row-flagged">
            <span data-what="label">Flagged</span>
            <strong data-what="count">{flaggedCount}</strong>
          </div>
          <div className="summary-row" data-what="row-published">
            <span data-what="label">Published</span>
            <strong data-what="count">{listings.filter((l) => l.status === 'published').length}</strong>
          </div>
          <div className="summary-row" data-what="row-archived">
            <span data-what="label">Archived</span>
            <strong data-what="count">{listings.filter((l) => l.status === 'archived').length}</strong>
          </div>
        </div>
      </main>
      <style>{`
        .admin-shell {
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
        .page-header {
          margin-bottom: var(--space-4);
        }
        .page-title {
          font-size: 1.6rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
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
        .queue-chip {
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
          font-family: inherit;
        }
        .queue-chip.active {
          background: var(--color-primary);
          color: white;
          border-color: var(--color-primary);
        }
        .queue-chip.active .queue-count {
          background: rgba(255,255,255,0.3);
          color: white;
        }
        .queue-count {
          font-size: 0.65rem;
          font-weight: 700;
          background: var(--color-bg);
          color: var(--color-muted);
          padding: 1px 6px;
          border-radius: var(--radius-pill);
        }
        .action-summary {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          flex-wrap: wrap;
        }
        .summary-item {
          font-size: 0.78rem;
          color: var(--color-muted);
        }
        .summary-item strong {
          color: var(--color-ink);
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
        .listing-status-pill[data-status="pending"] { background: rgba(205,130,0,0.8); }
        .listing-status-pill[data-status="published"] { background: rgba(11,110,79,0.85); }
        .listing-status-pill[data-status="flagged"] { background: rgba(196,69,45,0.85); }
        .listing-status-pill[data-status="archived"] { background: rgba(0,0,0,0.6); }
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
        .listing-town {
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
        .listing-footer {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-3);
          align-items: center;
          padding-top: var(--space-2);
          border-top: 1px dashed var(--color-border);
          margin-top: var(--space-1);
        }
        .listing-stats {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .listing-reports {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.75rem;
          padding: 2px 8px;
          border-radius: var(--radius-pill);
          font-weight: 600;
        }
        .listing-flag-reason {
          font-size: 0.72rem;
          color: var(--color-danger);
          font-weight: 500;
        }
        .listing-date {
          font-size: 0.72rem;
          color: var(--color-muted);
          margin-left: auto;
        }
        .listing-actions {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          padding-top: var(--space-3);
          border-top: 1px solid var(--color-border);
          margin-top: auto;
        }
        .action-link {
          font-size: 0.78rem;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: var(--space-2) var(--space-3);
          border-radius: var(--radius);
          font-weight: 500;
          border: 1px solid var(--color-border);
          background: white;
          color: var(--color-ink);
          cursor: pointer;
          font-family: inherit;
          transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
        }
        .action-link.btn-primary {
          background: var(--color-primary);
          color: white;
          border-color: var(--color-primary);
        }
        .action-link.btn-primary:hover:not(:disabled) {
          background: var(--color-primary-dark);
        }
        .action-link.btn-ghost:hover:not(:disabled) {
          background: var(--color-bg);
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
        .action-link:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .action-link.btn-danger {
          background: var(--color-danger);
          color: white;
          border-color: var(--color-danger);
        }
        .action-link.btn-danger:hover:not(:disabled) {
          background: #c23a2a;
        }
        .admin-summary {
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
        .empty-state {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-10) var(--space-6);
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-3);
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
        [data-what="row-pending"] strong { color: var(--color-primary-dark); }
        [data-what="row-flagged"] strong { color: var(--color-danger); }
      `}</style>
    </>
  );
}
