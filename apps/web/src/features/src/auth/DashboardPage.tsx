import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatPrice } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const TOWN = UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala';

const SAMPLE_LISTINGS = [
  { id: 'l-1', title: 'Self-contained room near town', slug: 'self-contained-room-near-town', image: 'Golden-Hour Row Houses.png', rentAmount: 450000, rentPeriod: 'month', status: 'published', createdAt: 'Oct 12', views: 34 },
  { id: 'l-2', title: 'Single room around Kireka', slug: 'single-room-kireka', image: 'Golden-Hour Hillside Settlement.png', rentAmount: 350000, rentPeriod: 'month', status: 'draft', createdAt: 'Oct 8' },
  { id: 'l-3', title: 'Two-bedroom house near Bwaise', slug: 'two-bedroom-bwaise', image: 'Colorful Self-Contained Urban Home-2.png', rentAmount: 1200000, rentPeriod: 'month', status: 'pending', createdAt: 'Oct 5', views: 87 },
];

const STATS = [
  { label: 'Active listings', value: '2', icon: 'home' },
  { label: 'Drafts', value: '1', icon: 'pencil' },
  { label: 'Pending review', value: '1', icon: 'clock' },
  { label: 'Total views', value: '121', icon: 'eye' },
];

export function DashboardPage() {
  return (
    <>
      <NavBar />
      <main className="dashboard-shell container">
        <header className="dashboard-header">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.EXPLORE}>Home</Link>
            <span aria-hidden="true">›</span>
            <span>Dashboard</span>
          </nav>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-sub">Manage your listings, housing requests and account.</p>
        </header>

        <div className="dashboard-grid">
          <div className="dashboard-card card">
            <div className="dashboard-card-header">
              <h2 className="dashboard-card-title">Overview</h2>
              <Link to={ROUTES.DASHBOARD_LISTINGS} className="dashboard-card-link"><Icon name="plus" size={16} aria-hidden="true" /> Add listing</Link>
            </div>
            <div className="dashboard-stats">
              {STATS.map((s) => (
                <div key={s.label} className="dashboard-stat">
                  <div className="dashboard-stat-icon"><Icon name={s.icon} size={20} aria-hidden="true" /></div>
                  <div>
                    <span className="dashboard-stat-value">{s.value}</span>
                    <span className="dashboard-stat-label">{s.label}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="dashboard-card-footer">
              <Link to={ROUTES.DASHBOARD_LISTINGS} className="dashboard-link"><Icon name="home" size={14} aria-hidden="true" /> Manage listings</Link>
              <Link to={ROUTES.HOUSING_REQUESTS} className="dashboard-link"><Icon name="message" size={14} aria-hidden="true" /> Requests</Link>
            </div>
          </div>

          <div className="dashboard-card card">
            <div className="dashboard-card-header">
              <h2 className="dashboard-card-title">Recent listings</h2>
              <Link to={ROUTES.DASHBOARD_LISTINGS} className="dashboard-card-link">See all</Link>
            </div>
            <ul className="dashboard-listings">
              {SAMPLE_LISTINGS.map((listing) => (
                <li key={listing.id} className="dashboard-listing" data-what={`listing-${listing.id}`}>
                  <div className="listing-media">
                    <img src={`assets/${listing.image}`} alt={listing.title} loading="lazy" width={120} height={80} className="listing-media-img" />
                  </div>
                  <div className="listing-body">
                    <div className="listing-meta">
                      <span className="listing-price">{formatPrice(listing.rentAmount)}/{listing.rentPeriod}</span>
                      <span className="listing-status badge badge-sm" data-status={listing.status}>{listing.status}</span>
                    </div>
                    <h3 className="listing-title">{listing.title}</h3>
                    <div className="listing-row">
                      <span className="listing-town"><Icon name="mapPin" size={12} aria-hidden="true" /> {(listing as { town?: string }).town ?? TOWN}</span>
                      <span className="listing-date">{listing.createdAt}</span>
                    </div>
                  </div>
                  <div className="listing-actions">
                    <Link to={`/listing/${listing.slug}`} className="listing-link btn btn-ghost btn-sm"><Icon name="eye" size={14} aria-hidden="true" /> View</Link>
                    <Link to={ROUTES.DASHBOARD_LISTING_EDIT.replace(':id', listing.id)} className="listing-link btn btn-ghost btn-sm"><Icon name="pencil" size={14} aria-hidden="true" /> Edit</Link>
                    {listing.status === 'draft' && <Link to={ROUTES.DASHBOARD_LISTING_EDIT.replace(':id', listing.id) + '#submit'} className="listing-link btn btn-primary btn-sm">Submit</Link>}
                  </div>
                </li>
              ))}
            </ul>
            <div className="dashboard-card-footer">
              <Link to={ROUTES.DASHBOARD_LISTINGS} className="dashboard-link">See all listings</Link>
              <Link to={ROUTES.POST_PROPERTY} className="dashboard-link"><Icon name="plus" size={14} aria-hidden="true" /> Post new</Link>
            </div>
          </div>

          <div className="dashboard-card card">
            <div className="dashboard-card-header">
              <h2 className="dashboard-card-title">Recent activity</h2>
            </div>
            <ul className="dashboard-activity">
              <li className="activity-item"><Icon name="check" size={14} aria-hidden="true" /> {SAMPLE_LISTINGS[0].title} was published</li>
              <li className="activity-item"><Icon name="clock" size={14} aria-hidden="true" /> {SAMPLE_LISTINGS[2].title} is waiting for review</li>
              <li className="activity-item"><Icon name="message" size={14} aria-hidden="true" /> You started a new conversation about {SAMPLE_LISTINGS[0].title}</li>
              <li className="activity-item"><Icon name="schedule" size={14} aria-hidden="true" /> {SAMPLE_LISTINGS[2].title} got 87 views</li>
              <li className="activity-item"><Icon name="eye" size={14} aria-hidden="true" /> Your profile was viewed 12 times</li>
            </ul>
          </div>
        </div>

        <div className="dashboard-cta container">
          <div className="cta-card">
            <div>
              <h2 className="cta-title">Start listing a property</h2>
              <p className="cta-desc">Post a property or housing request in a few steps. Your listing goes through a quick review before it becomes public.</p>
            </div>
            <div className="cta-actions">
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary btn-lg"><Icon name="plus" size={20} aria-hidden="true" /> Post a property</Link>
              <Link to={ROUTES.POST_REQUEST} className="btn btn-secondary btn-lg btn-secondary-hover"><Icon name="search" size={20} aria-hidden="true" /> Post a request</Link>
            </div>
          </div>
        </div>
      </main>
      <style>{`
        .dashboard-shell {
          padding-top: var(--space-6);
          padding-bottom: var(--space-16);
          max-width: 960px;
        }
        .dashboard-header {
          margin-bottom: var(--space-5);
        }
        .breadcrumb {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.85rem;
          color: var(--color-muted);
          margin-bottom: var(--space-3);
        }
        .breadcrumb a {
          color: var(--color-primary-dark);
          text-decoration: none;
        }
        .breadcrumb a:hover {
          text-decoration: underline;
        }
        .page-title {
          font-size: 1.7rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
          max-width: 420px;
        }
        .dashboard-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-5);
        }
        @media (min-width: 820px) {
          .dashboard-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        .dashboard-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
          box-shadow: var(--shadow-sm);
          display: flex;
          flex-direction: column;
        }
        .dashboard-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: var(--space-4);
        }
        .dashboard-card-title {
          font-size: 1rem;
          margin: 0;
        }
        .dashboard-card-link {
          font-size: 0.8rem;
          color: var(--color-primary-dark);
          text-decoration: none;
          display: flex;
          align-items: center;
          gap: 4px;
          transition: color 120ms ease;
        }
        .dashboard-card-link:hover {
          color: var(--color-primary);
          text-decoration: underline;
        }
        .dashboard-stats {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: var(--space-3);
          margin-bottom: var(--space-4);
        }
        .dashboard-stat {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-3);
          background: var(--color-bg);
          border-radius: var(--radius);
        }
        .dashboard-stat-icon {
          width: 40px;
          height: 40px;
          background: rgba(11,110,79,0.1);
          border-radius: var(--radius);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-primary-dark);
          flex-shrink: 0;
        }
        .dashboard-stat-value {
          display: block;
          font-size: 1.3rem;
          font-weight: 700;
          color: var(--color-primary-dark);
        }
        .dashboard-stat-label {
          display: block;
          font-size: 0.75rem;
          color: var(--color-muted);
          margin-top: 2px;
        }
        .dashboard-card-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: var(--space-4);
          border-top: 1px dashed var(--color-border);
          margin-top: auto;
        }
        .dashboard-link {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.8rem;
          color: var(--color-ink);
          text-decoration: none;
          transition: color 120ms ease;
        }
        .dashboard-link:hover {
          color: var(--color-primary-dark);
        }
        .dashboard-listings {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          flex: 1;
        }
        .dashboard-listing {
          display: flex;
          gap: var(--space-3);
          padding: var(--space-3);
          background: var(--color-bg);
          border-radius: var(--radius);
          align-items: flex-start;
        }
        .listing-media {
          width: 120px;
          height: 80px;
          border-radius: var(--radius);
          overflow: hidden;
          flex-shrink: 0;
          background: var(--color-bg);
        }
        .listing-media-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .listing-body {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .listing-meta {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          justify-content: space-between;
        }
        .listing-price {
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--color-primary-dark);
        }
        .listing-status {
          text-transform: capitalize;
        }
        .listing-title {
          font-size: 0.95rem;
          margin: 0;
          color: var(--color-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .listing-row {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .listing-row span {
          display: flex;
          align-items: center;
          gap: 3px;
        }
        .listing-actions {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding-left: var(--space-3);
          border-left: 1px dashed var(--color-border);
          flex-wrap: wrap;
          margin-top: var(--space-1);
        }
        .listing-link {
          font-size: 0.75rem;
        }
        .dashboard-activity {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .activity-item {
          display: flex;
          align-items: flex-start;
          gap: var(--space-3);
          font-size: 0.85rem;
          padding: var(--space-2) 0;
          border-bottom: 1px dashed var(--color-border);
          color: var(--color-ink);
        }
        .activity-item:last-child {
          border-bottom: none;
        }
        .activity-item .icon {
          color: var(--color-primary);
          flex-shrink: 0;
          margin-top: 2px;
        }
        .dashboard-cta {
          margin-top: var(--space-8);
          padding: var(--space-8) 0;
        }
        .cta-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-6);
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-6);
          align-items: center;
          justify-content: space-between;
          box-shadow: var(--shadow-sm);
        }
        .cta-title {
          font-size: 1.2rem;
          margin-bottom: var(--space-2);
        }
        .cta-desc {
          color: var(--color-muted);
          max-width: 420px;
          margin: 0;
        }
        .cta-actions {
          display: flex;
          gap: var(--space-3);
          flex-wrap: wrap;
        }
        .btn-secondary-hover:hover {
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
        .badge[data-status="published"] {
          background: rgba(11,110,79,0.12);
          color: var(--color-primary-dark);
        }
        .badge[data-status="draft"] {
          background: rgba(11,110,79,0.06);
          color: var(--color-muted);
        }
        .badge[data-status="pending"] {
          background: rgba(205,130,0,0.1);
          color: #8f6400;
        }
      `}</style>
    </>
  );
}
