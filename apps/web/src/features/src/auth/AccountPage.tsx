import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

export function AccountPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ displayName: 'Nsubuga Sponsors', phone: '+256772123456', bio: 'We rent out well-located rooms and houses across Kampala.' });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const roles = [
    { id: 'landlord', name: 'Landlord', on: true, hint: 'Post and manage rental properties.' },
    { id: 'agent', name: 'Agent', on: false, hint: 'Represent landlords and manage their listings.' },
    { id: 'tenant', name: 'Tenant', on: false, hint: 'Browse, save and request properties.' },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await new Promise((r) => setTimeout(r, 700));
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch {
      setError('Could not save changes. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <NavBar />
      <div className="account-shell container">
        <aside className="account-sidebar">
          <nav className="account-nav">
            <Link to={ROUTES.ACCOUNT} className="account-nav-item active"><Icon name="user" size={16} aria-hidden="true" /> Account</Link>
            <Link to={ROUTES.PROFILE} className="account-nav-item"><Icon name="user" size={16} aria-hidden="true" /> Profile</Link>
            <Link to={ROUTES.SAVED} className="account-nav-item"><Icon name="bookmark" size={16} aria-hidden="true" /> Saved</Link>
            <Link to={ROUTES.MESSAGES} className="account-nav-item"><Icon name="message" size={16} aria-hidden="true" /> Messages</Link>
            <Link to={ROUTES.DASHBOARD} className="account-nav-item"><Icon name="dashboard" size={16} aria-hidden="true" /> Dashboard</Link>
            <div className="account-nav-signout">
              <button className="account-nav-link"><Icon name="logOut" size={16} aria-hidden="true" /> Sign out</button>
            </div>
          </nav>
          <div className="account-card card" data-what="account">
            <div className="card-media"><img src="assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png" alt="Account" width={220} height={154} loading="lazy" className="card-media-img" /></div>
            <div className="card-body">
              <span className="card-sub">Current user</span>
              <h3 className="card-title">Nsubuga Sponsors</h3>
              <p className="card-meta">Landlord · 1 listing</p>
              <button className="btn btn-ghost card-action"><Icon name="pencil" size={14} aria-hidden="true" /> Edit</button>
            </div>
            <div className="card-footer">
              <a href="/post?id=sample-rental-golden-hour-row-houses" className="card-footer-link">
                <Icon name="home" size={14} aria-hidden="true" />
                <span>Currently renting</span>
              </a>
              <Link to={ROUTES.POST_PROPERTY} className="card-footer-link">
                <Icon name="plus" size={14} aria-hidden="true" />
                <span>Add listing</span>
              </Link>
            </div>
          </div>
        </aside>

        <main className="account-main">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
            <span aria-hidden="true">›</span>
            <span>Account</span>
          </nav>

          <h1 className="page-title">Account settings</h1>
          <p className="page-sub">Manage the phone, email and display name shown on your listings. In production, you would also manage passwords, privacy and verification here.</p>

          <section className="account-section card">
            <h2 className="section-title">Contact details</h2>
            {error && <p className="account-error" role="alert">{error}</p>}
            <form className="account-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label className="field-label" htmlFor="displayName">Display name</label>
                <input id="displayName" className="input" type="text" value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} maxLength={80} />
                <p className="field-hint">This appears on your listings and profile.</p>
              </div>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="phone">Phone</label>
                  <input id="phone" className="input" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} inputMode="numeric" />
                  <p className="field-hint">Used to contact you about listings you manage.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="email">Email</label>
                  <input id="email" className="input" type="email" placeholder="you@example.com" value="nsubuga@example.com" disabled />
                  <p className="field-hint">Email used to sign in. Change it from the profile page.</p>
                </div>
              </div>
              <div className="account-form-actions">
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Saving…' : saved ? 'Saved' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          <section className="account-section card">
            <h2 className="section-title">About</h2>
            <div className="field">
              <label className="field-label" htmlFor="bio">Bio</label>
              <textarea id="bio" className="input" rows={3} placeholder="Tell renters who you are." value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} maxLength={300}></textarea>
              <p className="field-hint">{300 - form.bio.length} characters remaining.</p>
            </div>
          </section>

          <section className="account-section card">
            <h2 className="section-title">Roles</h2>
            <p className="section-sub">Choose the roles you use this account for. Regular landlords usually check the Landlord role.</p>
            <div className="role-list">
              {roles.map((r) => (
                <label key={r.id} className={r.on ? 'role card role-on' : 'role card'}>
                  <div className="role-check">
                    <input type="checkbox" checked={r.on} onChange={() => {}} />
                    <span>{r.name}</span>
                  </div>
                  <p className="role-hint">{r.hint}</p>
                </label>
              ))}
            </div>
          </section>

          <section className="account-section card">
            <h2 className="section-title">Notifications</h2>
            <div className="field-row">
              <label className="toggle-row">
                <input type="checkbox" checked disabled />
                <span>New listing inquiries (enabled)</span>
              </label>
              <label className="toggle-row">
                <input type="checkbox" checked />
                <span>Moderation updates (enabled)</span>
              </label>
            </div>
          </section>
        </main>
      </div>
      <style>{`
        .account-shell {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-6);
          padding-top: var(--space-6);
          padding-bottom: var(--space-16);
        }
        @media (min-width: 820px) {
          .account-shell {
            grid-template-columns: 260px 1fr;
          }
        }
        .account-sidebar {
          display: flex;
          flex-direction: column;
          gap: var(--space-5);
        }
        .account-nav {
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
        }
        .account-nav-item {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border-radius: var(--radius);
          color: var(--color-ink);
          font-size: 0.9rem;
          font-weight: 500;
          text-decoration: none;
          transition: background 120ms ease, color 120ms ease;
          background: transparent;
          border: none;
          cursor: pointer;
          font-family: inherit;
        }
        .account-nav-item:hover {
          background: rgba(11,110,79,0.06);
          color: var(--color-primary-dark);
        }
        .account-nav-item.active {
          background: rgba(11,110,79,0.12);
          color: var(--color-primary-dark);
        }
        .account-nav-signout {
          margin-top: var(--space-2);
        }
        .account-nav-link {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border-radius: var(--radius);
          color: var(--color-danger);
          font-size: 0.9rem;
          font-weight: 500;
          background: transparent;
          border: none;
          cursor: pointer;
          font-family: inherit;
          text-decoration: none;
          width: 100%;
        }
        .account-nav-link:hover {
          background: rgba(196,69,45,0.1);
        }
        .account-main {
          display: flex;
          flex-direction: column;
          gap: var(--space-5);
        }
        .breadcrumb {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.85rem;
          color: var(--color-muted);
        }
        .breadcrumb a {
          color: var(--color-primary-dark);
          text-decoration: none;
        }
        .breadcrumb a:hover {
          text-decoration: underline;
        }
        .page-title {
          font-size: 1.4rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
          margin-bottom: 0;
        }
        .account-section {
          padding: var(--space-6);
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }
        .section-title {
          font-size: 1.05rem;
          margin-bottom: var(--space-2);
        }
        .section-sub {
          color: var(--color-muted);
          font-size: 0.85rem;
          margin-bottom: 0;
        }
        .account-error {
          background: #f7dcd9;
          color: var(--color-danger);
          padding: var(--space-3);
          border-radius: var(--radius);
          font-size: 0.875rem;
        }
        .account-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
          width: 100%;
        }
        .field {
          display: flex;
          flex-direction: column;
          width: 100%;
        }
        .field-row {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
        }
        @media (min-width: 560px) {
          .field-row {
            grid-template-columns: 1fr 1fr;
          }
        }
        .field-label {
          font-weight: 600;
          font-size: 0.9rem;
          margin-bottom: var(--space-2);
        }
        .field-hint {
          font-size: 0.75rem;
          color: var(--color-muted);
          margin-top: var(--space-2);
        }
        .field-row .field:last-child {
          width: 100%;
        }
        .account-form-actions {
          display: flex;
          gap: var(--space-2);
          margin-top: var(--space-2);
        }
        .role-list {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .role {
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          background: white;
          padding: var(--space-4);
          cursor: pointer;
          transition: border-color 120ms ease, background 120ms ease;
        }
        .role:hover {
          border-color: var(--color-primary);
        }
        .role-on {
          border-color: var(--color-primary);
          background: rgba(11,110,79,0.04);
        }
        .role-check {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-weight: 600;
          color: var(--color-ink);
        }
        .role-check input {
          accent-color: var(--color-primary);
        }
        .role-hint {
          font-size: 0.8rem;
          color: var(--color-muted);
          margin: 0;
        }
        .toggle-row {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          background: white;
          cursor: pointer;
          font-size: 0.85rem;
          flex: 1;
          min-width: 180px;
        }
        .toggle-row input {
          accent-color: var(--color-primary);
        }
        .toggle-row span {
          flex: 1;
        }
        .account-card {
          box-shadow: var(--shadow-sm);
        }
        .card-media {
          position: relative;
        }
        .card-media-img {
          width: 100%;
          object-fit: cover;
        }
        .card-body {
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
        }
        .card-sub {
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--color-muted);
          font-weight: 700;
        }
        .card-title {
          font-size: 1.1rem;
        }
        .card-meta {
          font-size: 0.85rem;
          color: var(--color-muted);
          margin: 0;
        }
        .card-action {
          align-self: flex-start;
          margin-top: var(--space-2);
        }
        .card-footer {
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
          padding: var(--space-3);
          border-top: 1px solid var(--color-border);
        }
        .card-footer-link {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          color: var(--color-ink);
          font-size: 0.85rem;
          text-decoration: none;
          padding: var(--space-1) 0;
          transition: color 120ms ease;
        }
        .card-footer-link:hover {
          color: var(--color-primary-dark);
        }
      `}</style>
    </>
  );
}
