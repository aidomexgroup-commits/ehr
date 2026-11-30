import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatRent } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const SAMPLE_REQUESTS = [
  {
    id: 'r1',
    title: 'Looking for a single room around Kireka, Banda or Kyaliwajjala',
    description: 'Budget UGX 40,000 per month. Must have electricity and accessible water. Willing to move within two weeks.',
    budget: 'UGX 40,000/month',
    location: 'Kampala',
    budgetMin: 40000,
    budgetMax: 50000,
    bedrooms: 1,
    author: 'Aisha N.',
    timeAgo: '2 hours ago',
    matchCount: 3,
    matched: [
      { title: 'Single room in Kireka', rent: formatRent(40000, 'month') },
      { title: 'Affordable room near Banda', rent: formatRent(45000, 'month') },
      { title: 'Room in Kyaliwajjala — soon available', rent: formatRent(40000, 'month') },
    ],
  },
  {
    id: 'r2',
    title: 'Need a double room around Entebbe road',
    description: 'Preferably furnished. Budget UGX 90,000–150,000 per month. Must have water and secure compound.',
    budgetRange: 'UGX 90,000–150,000/month',
    location: 'Entebbe road, Kampala',
    budgetMin: 90000,
    budgetMax: 150000,
    bedrooms: 1,
    author: 'Joseph K.',
    timeAgo: '5 hours ago',
    matchCount: 2,
    matched: [
      { title: 'Furnished double room — Entebbe road', rent: formatRent(120000, 'month') },
      { title: 'Double room with water access', rent: formatRent(95000, 'month') },
    ],
  },
  {
    id: 'r3',
    title: 'Searching for a shop in Jinja town',
    description: 'Looking for a retail space near the main street. Budget UGX 200,000 to 400,000 per month. Foot traffic important.',
    budgetRange: 'UGX 200,000–400,000/month',
    location: 'Jinja town',
    budgetMin: 200000,
    budgetMax: 400000,
    bedrooms: 0,
    author: 'Sarah T.',
    timeAgo: '1 day ago',
    matchCount: 1,
    matched: [
      { title: 'Shop along busy market street — Jinja', rent: formatRent(300000, 'month') },
    ],
  },
];

export function HousingRequestsPage() {
  const [tab, setTab] = useState<'active' | 'matching'>('active');

  return (
    <>
      <NavBar showPostButton={true} />
      <main>
        <section className="requests-hero container">
          <h1 className="page-title">Housing requests</h1>
          <p className="page-sub">People who need a place can post what they are looking for. Landlords and agents can see matching requests and reach out.</p>
          <div className="requests-actions">
            <Link to={ROUTES.POST_REQUEST} className="btn btn-primary btn-lg"><Icon name="plus" size={20} aria-hidden="true" /> Post a housing request</Link>
          </div>
        </section>

        <section className="requests-section container">
          <div className="requests-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'active'} className={tab === 'active' ? 'tab active' : 'tab'} onClick={() => setTab('active')}>Active requests (3)</button>
            <button role="tab" aria-selected={tab === 'matching'} className={tab === 'matching' ? 'tab active' : 'tab'} onClick={() => setTab('matching')}>Matching for me</button>
          </div>

          <div className="requests-grid">
            {SAMPLE_REQUESTS.map((req) => (
              <article key={req.id} className="request-card card">
                <div className="request-head">
                  <div className="request-location"><Icon name="pin" size={16} aria-hidden="true" />{req.location}</div>
                  <div className="request-time"><Icon name="clock" size={14} aria-hidden="true" />{req.timeAgo}</div>
                </div>
                <h3 className="request-title">{req.title}</h3>
                <p className="request-desc">{req.description}</p>
                <div className="request-meta">
                  <span className="request-budget"><Icon name="star" size={14} aria-hidden="true" />Budget: {req.budget ?? req.budgetRange}</span>
                  {req.bedrooms > 0 && <span className="request-meta-chip"><Icon name="bed" size={12} aria-hidden="true" />{req.bedrooms} bedroom{req.bedrooms > 1 ? 's' : ''}</span>}
                </div>
                <div className="request-foot">
                  <span className="request-author">By {req.author}</span>
                  {req.matchCount > 0 && (
                    <span className="request-match-chip badge badge-success">{req.matchCount} match{req.matchCount > 1 ? 'es' : ''}</span>
                  )}
                </div>
                {tab === 'matching' && req.matched && req.matched.length > 0 && (
                  <div className="request-matches">
                    <p className="request-matches-title">Matching properties</p>
                    {req.matched.map((m, i) => (
                      <div key={i} className="request-match-item">
                        <span className="request-match-title">{m.title}</span>
                        <span className="request-match-rent">{m.rent}</span>
                        <Link to={ROUTES.LISTING.replace(':id', 'sample-' + i)} className="request-match-link btn btn-sm btn-primary">View</Link>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        <section className="requests-cta container">
          <div className="cta-card">
            <div>
              <h2 className="cta-title">Cannot find what you need?</h2>
              <p className="cta-desc">Post a housing request describing your budget, preferred location, property type and must-have amenities. Landlords and agents with matching properties can see it and reach out.</p>
            </div>
            <Link to={ROUTES.POST_REQUEST} className="btn btn-accent btn-lg"><Icon name="plus" size={20} aria-hidden="true" /> Post a housing request</Link>
          </div>
        </section>
      </main>
      <style>{`
        .requests-hero {
          padding: var(--space-10) 0 var(--space-6);
        }
        .page-title {
          font-size: clamp(1.6rem, 3.2vw, 2.1rem);
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
          max-width: 640px;
          margin-bottom: var(--space-5);
        }
        .requests-actions {
          display: flex;
          gap: var(--space-3);
        }
        .requests-section {
          padding: var(--space-8) 0 var(--space-12);
        }
        .requests-tabs {
          display: flex;
          gap: var(--space-2);
          margin-bottom: var(--space-6);
          border-bottom: 1px solid var(--color-border);
        }
        .tab {
          padding: var(--space-2) var(--space-4);
          font-size: 0.95rem;
          font-weight: 500;
          color: var(--color-muted);
          border-bottom: 2px solid transparent;
          margin-bottom: -1px;
          transition: color 120ms ease, border-color 120ms ease;
        }
        .tab:hover {
          color: var(--color-ink);
        }
        .tab.active {
          color: var(--color-primary-dark);
          border-bottom-color: var(--color-primary);
        }
        .requests-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: var(--space-4);
        }
        .request-card {
          background: white;
        }
        .request-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: var(--space-3);
        }
        .request-location {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.85rem;
          color: var(--color-muted);
        }
        .request-time {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.8rem;
          color: var(--color-muted);
        }
        .request-title {
          font-size: 1rem;
          line-height: 1.3;
          margin-bottom: var(--space-2);
        }
        .request-desc {
          font-size: 0.9rem;
          color: var(--color-muted);
          margin-bottom: var(--space-3);
        }
        .request-meta {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          margin-bottom: var(--space-3);
        }
        .request-budget {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--color-primary-dark);
          background: rgba(11,110,79,0.08);
          padding: 2px 8px;
          border-radius: var(--radius-pill);
        }
        .request-meta-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 0.8rem;
          color: var(--color-muted);
          background: var(--color-bg);
          padding: 2px 8px;
          border-radius: var(--radius-pill);
        }
        .request-foot {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding-top: var(--space-2);
          border-top: 1px solid var(--color-border);
        }
        .request-author {
          font-size: 0.85rem;
          color: var(--color-muted);
        }
        .request-match-chip {
          font-size: 0.8rem;
        }
        .request-matches {
          margin-top: var(--space-4);
          padding-top: var(--space-3);
          border-top: 1px solid var(--color-border);
        }
        .request-matches-title {
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--color-muted);
          margin-bottom: var(--space-2);
        }
        .request-match-item {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) 0;
          border-bottom: 1px solid var(--color-border);
        }
        .request-match-item:last-child {
          border-bottom: none;
        }
        .request-match-title {
          flex: 1;
          font-size: 0.85rem;
        }
        .request-match-rent {
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--color-primary-dark);
          min-width: 110px;
        }
        .request-match-link {
          white-space: nowrap;
        }
        .requests-cta {
          padding: var(--space-10) 0 var(--space-12);
        }
        .cta-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-6) var(--space-6);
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
        }
      `}</style>
    </>
  );
}
