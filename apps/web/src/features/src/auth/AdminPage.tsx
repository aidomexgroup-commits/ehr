import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

export function AdminPage() {
  return (
    <>
      <NavBar />
      <main className="admin-shell container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
          <span aria-hidden="true">›</span>
          <span>Admin</span>
        </nav>
        <h1 className="page-title">Admin</h1>
        <p className="page-sub">Moderation, reports, platform settings and other tools for managing the marketplace.</p>

        <div className="admin-grid">
          <section className="admin-card card" data-what="learnings">
            <div className="card-head">
              <h2 className="card-title">Moderation & reports</h2>
              <span className="card-sub">Manage listings, reports and appeals</span>
            </div>
            <div className="card-body">
              <Link to={ROUTES.ADMIN_LISTINGS} className="admin-link" data-what="link">
                <span className="admin-link-icon"><Icon name="home" size={18} aria-hidden="true" /></span>
                <span className="admin-link-title">All listings</span>
                <span className="admin-link-desc">Review, approve, reject or archive listings</span>
              </Link>
              <Link to={ROUTES.ADMIN_REPORTS} className="admin-link" data-what="link">
                <span className="admin-link-icon"><Icon name="shield" size={18} aria-hidden="true" /></span>
                <span className="admin-link-title">Reports</span>
                <span className="admin-link-desc">Review reports submitted by users</span>
              </Link>
            </div>
          </section>

          <section className="admin-card card" data-what="policies">
            <div className="card-head">
              <h2 className="card-title">Platform settings</h2>
              <span className="card-sub">Manage what is allowed on the platform</span>
            </div>
            <div className="card-body">
              <div className="setting-row">
                <span>Content policy</span>
                <span>Visible to staff</span>
              </div>
              <div className="setting-row">
                <span>Listing review queue</span>
                <span>Open</span>
              </div>
              <div className="setting-row">
                <span>User reports queue</span>
                <span>Open</span>
              </div>
              <div className="setting-row">
                <span>Email notifications</span>
                <span>Configured</span>
              </div>
            </div>
            <div className="card-foot">
              <button className="btn btn-ghost btn-sm">View settings</button>
            </div>
          </section>

          <section className="admin-card card" data-what="team">
            <div className="card-head">
              <h2 className="card-title">Staff accounts</h2>
              <span className="card-sub">Who can moderate or change platform settings</span>
            </div>
            <div className="card-body">
              <div className="staff-row">
                <div className="staff-avatar"><span>M</span></div>
                <div>
                  <span className="staff-name">Moderator bot</span>
                  <span className="staff-role">Moderator</span>
                </div>
                <span className="staff-status" data-status="active">Active</span>
              </div>
              <div className="staff-row">
                <div className="staff-avatar"><span>S</span></div>
                <div>
                  <span className="staff-name">Supervisor</span>
                  <span className="staff-role">Supervisor</span>
                </div>
                <span className="staff-status" data-status="active">Active</span>
              </div>
            </div>
            <div className="card-foot">
              <button className="btn btn-ghost btn-sm">Invite staff</button>
            </div>
          </section>

          <section className="admin-card card" data-what="audit">
            <div className="card-head">
              <h2 className="card-title">Audit log</h2>
              <span className="card-sub">Recent platform actions</span>
            </div>
            <div className="card-body">
              <div className="audit-row">
                <span className="audit-time">Today</span>
                <span className="audit-action">A new listing was submitted</span>
                <span className="audit-detail">Listing id: l-3</span>
              </div>
              <div className="audit-row">
                <span className="audit-time">Yesterday</span>
                <span className="audit-action">A report was filed against a listing</span>
                <span className="audit-detail">Report id: r-1</span>
              </div>
              <div className="audit-row">
                <span className="audit-time">Oct 30</span>
                <span className="audit-action">A listing was published after review</span>
                <span className="audit-detail">Listing id: l-1</span>
              </div>
            </div>
            <div className="card-foot">
              <button className="btn btn-ghost btn-sm">View full log</button>
            </div>
          </section>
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
        .page-title {
          font-size: 1.7rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
          max-width: 520px;
        }
        .admin-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
          margin-top: var(--space-5);
        }
        @media (min-width: 720px) {
          .admin-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        .admin-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
          box-shadow: var(--shadow-sm);
          display: flex;
          flex-direction: column;
        }
        .card-head {
          margin-bottom: var(--space-4);
        }
        .card-title {
          font-size: 1.05rem;
          margin: 0 0 var(--space-1);
        }
        .card-sub {
          font-size: 0.8rem;
          color: var(--color-muted);
        }
        .card-body {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .admin-link {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-3);
          border-radius: var(--radius);
          background: var(--color-bg);
          text-decoration: none;
          color: var(--color-ink);
          border: 1px solid var(--color-border);
          transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
        }
        .admin-link:hover {
          background: rgba(11,110,79,0.04);
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
        .admin-link-icon {
          width: 36px;
          height: 36px;
          background: rgba(11,110,79,0.1);
          border-radius: var(--radius);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-primary-dark);
          flex-shrink: 0;
        }
        .admin-link-title {
          font-weight: 600;
          font-size: 0.9rem;
          display: block;
        }
        .admin-link-desc {
          font-size: 0.78rem;
          color: var(--color-muted);
        }
        .setting-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: var(--space-2) 0;
          border-bottom: 1px dashed var(--color-border);
          font-size: 0.85rem;
        }
        .setting-row:last-child {
          border-bottom: none;
        }
        .staff-row {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-2) 0;
          border-bottom: 1px dashed var(--color-border);
        }
        .staff-row:last-child {
          border-bottom: none;
        }
        .staff-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--color-primary);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.8rem;
          font-weight: 700;
          flex-shrink: 0;
        }
        .staff-name {
          display: block;
          font-weight: 600;
          font-size: 0.85rem;
        }
        .staff-role {
          display: block;
          font-size: 0.75rem;
          color: var(--color-muted);
          margin-top: 2px;
        }
        .staff-status {
          margin-left: auto;
          font-size: 0.72rem;
          font-weight: 600;
          padding: 3px 8px;
          border-radius: var(--radius-pill);
          background: rgba(11,110,79,0.1);
          color: var(--color-primary-dark);
        }
        .staff-status[data-status="active"] {
          background: rgba(11,110,79,0.1);
          color: var(--color-primary-dark);
        }
        .staff-status[data-status="inactive"] {
          background: var(--color-bg);
          color: var(--color-muted);
        }
        .audit-row {
          display: flex;
          align-items: flex-start;
          gap: var(--space-3);
          padding: var(--space-2) 0;
          border-bottom: 1px dashed var(--color-border);
          font-size: 0.85rem;
        }
        .audit-row:last-child {
          border-bottom: none;
        }
        .audit-time {
          color: var(--color-muted);
          flex-shrink: 0;
          font-size: 0.75rem;
          min-width: 80px;
        }
        .audit-action {
          flex: 1;
          color: var(--color-ink);
        }
        .audit-detail {
          color: var(--color-muted);
          font-size: 0.75rem;
        }
        .card-foot {
          margin-top: var(--space-4);
          padding-top: var(--space-3);
          border-top: 1px solid var(--color-border);
          display: flex;
          justify-content: flex-end;
        }
        .btn-ghost {
          background: transparent;
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          padding: var(--space-2) var(--space-3);
          font-size: 0.8rem;
          color: var(--color-ink);
          cursor: pointer;
          font-family: inherit;
        }
        .btn-ghost:hover {
          background: var(--color-bg);
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
      `}</style>
    </>
  );
}
