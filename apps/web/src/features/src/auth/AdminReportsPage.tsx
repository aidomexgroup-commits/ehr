import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const TOWN = UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala';

type Severity = 'low' | 'medium' | 'high';

interface Report {
  id: string;
  reason: string;
  detail: string;
  listing: { id: string; title: string; slug: string; image: string; status: string };
  reporter: { displayName: string };
  createdAt: string;
  severity: Severity;
  status: 'open' | 'in_review' | 'resolved' | 'dismissed';
}

const reports: Report[] = [
  {
    id: 'r-1',
    reason: 'Listing looks fake',
    detail: 'The photos look like a different property than what the title says. The location seems wrong.',
    listing: { id: 'l-4', title: 'Bedsitter in Nansana', slug: 'bedsitter-nansana', image: 'Vibrant Urban Market Shops.png', status: 'flagged' },
    reporter: { displayName: 'Concerned user' },
    createdAt: 'Today, 10:14',
    severity: 'medium',
    status: 'open',
  },
  {
    id: 'r-2',
    reason: 'Misleading rent',
    detail: 'The rent shown is UGX 280,000, but the landlord says UGX 400,000 when contacted.',
    listing: { id: 'l-2', title: 'Single room around Kireka', slug: 'single-room-kireka', image: 'Golden-Hour Hillside Settlement.png', status: 'pending' },
    reporter: { displayName: 'Renter' },
    createdAt: 'Today, 09:52',
    severity: 'high',
    status: 'open',
  },
  {
    id: 'r-3',
    reason: 'Broken contact',
    detail: 'The phone number does not work and the WhatsApp link does not open.',
    listing: { id: 'l-1', title: 'Self-contained room near town', slug: 'self-contained-room-near-town', image: 'Golden-Hour Row Houses.png', status: 'published' },
    reporter: { displayName: 'Renter' },
    createdAt: 'Yesterday',
    severity: 'low',
    status: 'in_review',
  },
  {
    id: 'r-4',
    reason: 'Duplicate listing',
    detail: 'This looks the same as another listing already published.',
    listing: { id: 'l-3', title: 'Two-bedroom house near Bwaise', slug: 'two-bedroom-bwaise', image: 'Colorful Self-Contained Urban Home-2.png', status: 'pending' },
    reporter: { displayName: 'Another moderator' },
    createdAt: 'Oct 30',
    severity: 'medium',
    status: 'resolved',
  },
  {
    id: 'r-5',
    reason: 'Spam',
    detail: 'This listing was posted many times and looks like spam.',
    listing: { id: 'l-5', title: 'Single room in Kireka', slug: 'single-room-kireka', image: 'Golden-Hour Hillside Settlement.png', status: 'archived' },
    reporter: { displayName: 'System' },
    createdAt: 'Oct 29',
    severity: 'high',
    status: 'dismissed',
  },
];

const STATUS_OPTIONS: { value: Report['status']; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In review' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

export function AdminReportsPage() {
  const [filter, setFilter] = useState<Report['status'] | 'all'>('open');
  const [resolved, setResolved] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<Record<string, boolean>>({});

  const filtered = filter === 'all' ? reports : reports.filter((r) => r.status === filter);

  function resolve(report: Report, action: 'mark_resolved' | 'mark_dismissed') {
    const target = action === 'mark_resolved' ? 'resolved' : 'dismissed';
    setResolved((s) => ({ ...s, [report.id]: target }));
  }

  function removeReport(report: Report) {
    setRemoving((m) => ({ ...m, [report.id]: true }));
    setTimeout(() => setRemoving((m) => ({ ...m, [report.id]: false })), 600);
  }

  const openCount = reports.filter((r) => r.status === 'open').length;
  const inReviewCount = reports.filter((r) => r.status === 'in_review').length;
  const resolvedCount = reports.filter((r) => r.status === 'resolved').length;
  const dismissedCount = reports.filter((r) => r.status === 'dismissed').length;

  return (
    <>
      <NavBar />
      <main className="admin-shell container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
          <span aria-hidden="true">›</span>
          <span data-what="current">Admin</span>
          <span aria-hidden="true">›</span>
          <span>Reports</span>
        </nav>
        <div className="page-header">
          <div>
            <h1 className="page-title">Reports</h1>
            <p className="page-sub">{reports.length} reports · {openCount} open · {inReviewCount} in review · {resolvedCount} resolved · {dismissedCount} dismissed</p>
          </div>
        </div>

        <div className="filter-bar">
          <div className="filter-group" data-what="queue" role="group" aria-label="Filter by status">
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s.value}
                type="button"
                className={`queue-chip ${filter === s.value ? 'active' : ''}`}
                data-what={`filter-${s.value}`}
                onClick={() => setFilter(s.value)}
                aria-pressed={filter === s.value}
              >
                {s.label}
                {s.value !== 'all' && reports.filter((r) => r.status === s.value).length > 0 && <span className="queue-count">{reports.filter((r) => r.status === s.value).length}</span>}
              </button>
            ))}
          </div>
          <div className="action-summary" data-what="summary">
            <span className="summary-label" data-what="label">Last action: <strong data-what="last">None</strong></span>
            {Object.keys(resolved).length > 0 && (
              <span className="summary-label" data-what="resolved">{Object.keys(resolved).length} report(s) {Object.values(resolved).filter((v) => v === 'resolved').length > 0 ? `resolved` : `dismissed`}</span>
            )}
          </div>
        </div>

        <div className="reports-section" data-what={`reports-${filter}`}>
          {filtered.length === 0 ? (
            <div className="empty-state" data-what="empty">
              <Icon name="shield" size={32} aria-hidden="true" />
              <p className="empty-title">No reports in this view</p>
              <p className="empty-desc">Reports submitted by users will appear here for review.</p>
            </div>
          ) : (
            <ul className="reports-grid" data-what="grid">
              {filtered.map((report) => (
                <li key={report.id} className="report-card card" data-what={`report-${report.id}`}>
                  <div className="report-header" data-what="header">
                    <div className="report-avatar">
                      <span>{report.reporter.displayName.charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="report-meta-top">
                      <h3 className="report-title">{report.reason}</h3>
                      <span className="report-reporter" data-what="reporter">from <strong>{report.reporter.displayName}</strong></span>
                      <span className="report-time" data-what="time">{report.createdAt}</span>
                    </div>
                    <div className="report-status-badge" data-what="status" data-status={report.status}>
                      <Icon name={report.status === 'open' ? 'flag' : report.status === 'in_review' ? 'clock' : report.status === 'resolved' ? 'check' : 'x'} size={12} aria-hidden="true" />
                      {report.status === 'open' ? 'Open' : report.status === 'in_review' ? 'In review' : report.status === 'resolved' ? 'Resolved' : 'Dismissed'}
                    </div>
                  </div>

                  <div className="report-body" data-what="body">
                    <p className="report-detail" data-what="detail">{report.detail}</p>

                    <div className="report-listing" data-what="listing">
                      <span className="report-listing-label">Listing</span>
                      <Link to={`/listing/${report.listing.slug}`} className="report-listing-link" data-what="link">
                        <img src={`assets/${report.listing.image}`} alt={report.listing.title} loading="lazy" width={64} height={40} className="listing-thumb" data-what="thumb" />
                        <div>
                          <span className="listing-name" data-what="name">{report.listing.title}</span>
                          <span className="listing-status" data-what="status" data-status={report.listing.status}>{report.listing.status === 'published' ? 'Published' : report.listing.status === 'pending' ? 'Pending' : report.listing.status === 'flagged' ? 'Flagged' : 'Archived'}</span>
                        </div>
                      </Link>
                    </div>

                    <div className="report-severity" data-what="severity" data-severity={report.severity}>
                      <Icon name={report.severity === 'high' ? 'warning' : report.severity === 'medium' ? 'clock' : 'info'} size={14} aria-hidden="true" />
                      <span className="severity-label">{report.severity === 'high' ? 'High' : report.severity === 'medium' ? 'Medium' : 'Low'}</span>
                    </div>
                  </div>

                  <div className="report-actions" data-what="actions">
                    <Link to={`/listing/${report.listing.slug}`} className="action-link btn btn-ghost btn-sm" data-action="view"><Icon name="eye" size={14} aria-hidden="true" /> View listing</Link>
                    {report.status === 'open' && (
                      <button type="button" className="action-link btn btn-primary btn-sm" data-action="mark_resolved" onClick={() => resolve(report, 'mark_resolved')} disabled={resolved[report.id] === 'resolved'}>
                        {resolved[report.id] === 'resolved' ? 'Resolved' : <><Icon name="check" size={14} aria-hidden="true" /> Resolve</>}
                      </button>
                    )}
                    {report.status === 'in_review' && (
                      <button type="button" className="action-link btn btn-primary btn-sm" data-action="mark_resolved" onClick={() => resolve(report, 'mark_resolved')} disabled={resolved[report.id] === 'resolved'}>
                        {resolved[report.id] === 'resolved' ? 'Resolved' : <><Icon name="check" size={14} aria-hidden="true" /> Resolve</>}
                      </button>
                    )}
                    {report.status !== 'resolved' && report.status !== 'dismissed' && (
                      <button type="button" className="action-link btn btn-ghost btn-sm" data-action="mark_dismissed" onClick={() => resolve(report, 'mark_dismissed')} disabled={resolved[report.id] === 'dismissed'}>
                        <Icon name="x" size={14} aria-hidden="true" /> Dismiss
                      </button>
                    )}
                    {report.status === 'open' && !resolved[report.id] && (
                      <button type="button" className="action-link btn btn-danger btn-sm" data-action="remove" onClick={() => removeReport(report)} disabled={removing[report.id]}>
                        {removing[report.id] ? 'Removing…' : <><Icon name="trash" size={14} aria-hidden="true" /> Remove</>}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="admin-summary" data-what="summary">
          <div className="summary-row">
            <span>Total reports</span>
            <strong>{reports.length}</strong>
          </div>
          <div className="summary-row" data-what="row-open">
            <span data-what="label">Open</span>
            <strong data-what="count">{openCount}</strong>
          </div>
          <div className="summary-row" data-what="row-review">
            <span data-what="label">In review</span>
            <strong data-what="count">{inReviewCount}</strong>
          </div>
          <div className="summary-row" data-what="row-resolved">
            <span data-what="label">Resolved</span>
            <strong data-what="count">{resolvedCount}</strong>
          </div>
          <div className="summary-row" data-what="row-dismissed">
            <span data-what="label">Dismissed</span>
            <strong data-what="count">{dismissedCount}</strong>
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
          gap: var(--space-3);
          flex-wrap: wrap;
        }
        .summary-label {
          font-size: 0.78rem;
          color: var(--color-muted);
        }
        .summary-label strong {
          color: var(--color-ink);
        }
        .reports-section {
          margin: var(--space-4) 0;
        }
        .reports-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
        }
        @media (min-width: 720px) {
          .reports-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        .report-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
          box-shadow: var(--shadow-sm);
        }
        .report-header {
          display: flex;
          gap: var(--space-3);
          align-items: flex-start;
        }
        .report-avatar {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: var(--color-primary);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.85rem;
          font-weight: 700;
          flex-shrink: 0;
        }
        .report-meta-top {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
        }
        .report-title {
          font-size: 0.95rem;
          margin: 0;
        }
        .report-reporter {
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .report-time {
          font-size: 0.72rem;
          color: var(--color-muted);
        }
        .report-status-badge {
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
          flex-shrink: 0;
        }
        .report-status-badge[data-status="open"] { background: rgba(205,130,0,0.9); }
        .report-status-badge[data-status="in_review"] { background: rgba(11,110,79,0.9); }
        .report-status-badge[data-status="resolved"] { background: rgba(11,110,79,0.8); }
        .report-status-badge[data-status="dismissed"] { background: rgba(0,0,0,0.6); }
        .report-body {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .report-detail {
          font-size: 0.85rem;
          color: var(--color-ink);
          margin: 0;
          line-height: 1.5;
        }
        .report-listing {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          background: var(--color-bg);
          border-radius: var(--radius);
        }
        .report-listing-label {
          font-size: 0.65rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--color-muted);
          font-weight: 700;
        }
        .report-listing-link {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          text-decoration: none;
          color: inherit;
          flex: 1;
          min-width: 0;
        }
        .listing-thumb {
          width: 64px;
          height: 40px;
          object-fit: cover;
          border-radius: var(--radius);
          flex-shrink: 0;
          background: var(--color-bg);
        }
        .listing-name {
          display: block;
          font-size: 0.8rem;
          font-weight: 500;
          color: var(--color-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .listing-status {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.65rem;
          color: var(--color-muted);
          text-transform: capitalize;
        }
        .report-severity {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.7rem;
          padding: 3px 10px;
          border-radius: var(--radius-pill);
          font-weight: 600;
          text-transform: capitalize;
        }
        .report-severity[data-severity="high"] { background: rgba(196,69,45,0.1); color: var(--color-danger); }
        .report-severity[data-severity="medium"] { background: rgba(205,130,0,0.1); color: #8f6400; }
        .report-severity[data-severity="low"] { background: var(--color-bg); color: var(--color-muted); }
        .severity-label { text-transform: capitalize; }
        .report-actions {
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
        [data-what="row-open"] strong { color: var(--color-warning); }
        [data-what="row-review"] strong { color: var(--color-primary-dark); }
        [data-what="row-resolved"] strong { color: var(--color-primary-dark); }
        [data-what="row-dismissed"] strong { color: var(--color-muted); }
      `}</style>
    </>
  );
}
