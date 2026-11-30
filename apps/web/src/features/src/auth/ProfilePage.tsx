import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

export function ProfilePage() {
  const [form, setForm] = useState({
    displayName: 'Nsubuga Sponsors',
    email: 'nsubuga@example.com',
    phone: '+256772123456',
    bio: 'We rent out well-located rooms and houses across Kampala.',
    locationTag: 'Kampala',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await new Promise((r) => setTimeout(r, 700));
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch {
      setError('Could not save your profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const towns = [
    'Kampala', 'Nansana', 'Kira', 'Nakawa', 'Wakiso', 'Mukono', 'Buwama', 'Mpererwe', 'Entebbe', 'Lugazi',
  ];

  return (
    <>
      <NavBar />
      <div className="profile-shell container">
        <nav className="profile-nav">
          <Link to={ROUTES.DASHBOARD} className="back-link"><Icon name="chevronLeft" size={16} aria-hidden="true" /> Back to dashboard</Link>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.DASHBOARD}>Dashboard</Link>
            <span aria-hidden="true">›</span>
            <span>Profile</span>
          </nav>
        </nav>

        <div className="profile-grid">
          <aside className="profile-sidebar">
            <div className="profile-card card">
              <div className="profile-media">
                <img src="assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png" alt="Your profile" width={280} height={210} loading="lazy" className="profile-media-img" />
                <div className="profile-avatar">
                  <span>N</span>
                </div>
              </div>
              <div className="profile-body">
                <span className="profile-sub">Public profile</span>
                <h1 className="profile-name">Nsubuga Sponsors</h1>
                <p className="profile-bio">We rent out well-located rooms and houses across Kampala.</p>
                <div className="profile-meta">
                  <span><Icon name="mapPin" size={14} aria-hidden="true" /> Kampala, Uganda</span>
                  <span><Icon name="user" size={14} aria-hidden="true" /> Landlord</span>
                </div>
                <Link to={ROUTES.POST_PROPERTY} className="profile-cta btn btn-primary">
                  <Icon name="plus" size={16} aria-hidden="true" /> Post a property
                </Link>
              </div>
            </div>
            <div className="profile-stats">
              <div className="stat"><span className="stat-num">1</span><span className="stat-label">Listing</span></div>
              <div className="stat"><span className="stat-num">3</span><span className="stat-label">Saved</span></div>
              <div className="stat"><span className="stat-num">2</span><span className="stat-label">Inquiries</span></div>
            </div>
          </aside>

          <main className="profile-edit card">
            <h2 className="section-title">Edit profile</h2>
            {error && <p className="profile-error" role="alert">{error}</p>}

            <form className="profile-form" onSubmit={handleSubmit} noValidate>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="displayName">Display name</label>
                  <input id="displayName" className="input" type="text" value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} maxLength={80} />
                  <p className="field-hint">This name appears on your profile and listings.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="email">Email</label>
                  <input id="email" className="input" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                  <p className="field-hint">Used to sign in and receive notifications.</p>
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="phone">Phone</label>
                  <input id="phone" className="input" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} inputMode="numeric" />
                  <p className="field-hint">Shown on listings you choose to publish with your contact.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="locationTag">Primary location</label>
                  <select id="locationTag" className="input select" value={form.locationTag} onChange={(e) => setForm((f) => ({ ...f, locationTag: e.target.value }))}>
                    <option value="Kampala">Kampala</option>
                    {towns.filter((t) => t !== 'Kampala').map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <p className="field-hint">Shown on your profile as your main area of operation.</p>
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="bio">Bio</label>
                <textarea id="bio" className="input" rows={3} placeholder="Tell renters who you are." value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} maxLength={300}></textarea>
                <p className="field-hint">{300 - form.bio.length} characters remaining.</p>
              </div>
              <div className="profile-form-actions">
                <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
                  {loading ? 'Saving…' : saved ? 'Saved' : 'Save profile'}
                </button>
              </div>
            </form>
          </main>
        </div>
      </div>
      <style>{`
        .profile-shell {
          padding-top: var(--space-6);
          padding-bottom: var(--space-16);
        }
        .profile-nav {
          margin-bottom: var(--space-5);
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--space-3);
        }
        .back-link {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: var(--color-muted);
          font-size: 0.875rem;
        }
        .back-link:hover {
          color: var(--color-primary-dark);
          text-decoration: underline;
        }
        .breadcrumb {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.85rem;
          color: var(--color-muted);
          margin-left: auto;
        }
        .breadcrumb a {
          color: var(--color-primary-dark);
          text-decoration: none;
        }
        .breadcrumb a:hover {
          text-decoration: underline;
        }
        .profile-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-5);
        }
        @media (min-width: 820px) {
          .profile-grid {
            grid-template-columns: 320px 1fr;
          }
        }
        .profile-sidebar {
          display: flex;
          flex-direction: column;
          gap: var(--space-5);
        }
        .profile-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-sm);
          overflow: hidden;
        }
        .profile-media {
          position: relative;
          aspect-ratio: 4/3;
          background: var(--color-bg);
        }
        .profile-media-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .profile-avatar {
          position: absolute;
          bottom: 12px;
          right: 12px;
          width: 52px;
          height: 52px;
          border-radius: 50%;
          background: var(--color-primary);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.4rem;
          font-weight: 700;
          border: 3px solid white;
          box-shadow: var(--shadow-sm);
        }
        .profile-body {
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .profile-sub {
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--color-muted);
          font-weight: 700;
        }
        .profile-name {
          font-size: 1.3rem;
          margin: 0;
        }
        .profile-bio {
          color: var(--color-muted);
          font-size: 0.875rem;
          margin: 0;
        }
        .profile-meta {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-3);
          font-size: 0.8rem;
          color: var(--color-muted);
          margin-top: var(--space-1);
        }
        .profile-meta span {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .profile-cta {
          margin-top: var(--space-3);
          align-self: flex-start;
        }
        .profile-stats {
          display: flex;
          gap: var(--space-4);
          padding: var(--space-4);
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-sm);
        }
        .stat {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
        }
        .stat-num {
          font-size: 1.3rem;
          font-weight: 700;
          color: var(--color-primary-dark);
        }
        .stat-label {
          font-size: 0.78rem;
          color: var(--color-muted);
        }
        .profile-edit {
          padding: var(--space-6);
          display: flex;
          flex-direction: column;
          gap: var(--space-5);
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-sm);
        }
        .section-title {
          font-size: 1.2rem;
        }
        .profile-error {
          background: #f7dcd9;
          color: var(--color-danger);
          padding: var(--space-3);
          border-radius: var(--radius);
          font-size: 0.875rem;
        }
        .profile-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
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
        .field {
          display: flex;
          flex-direction: column;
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
        .profile-form-actions {
          display: flex;
          gap: var(--space-2);
          margin-top: var(--space-2);
        }
      `}</style>
    </>
  );
}
