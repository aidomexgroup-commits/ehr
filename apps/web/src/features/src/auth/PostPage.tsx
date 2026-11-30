import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

export function PostPage() {
  return (
    <>
      <NavBar showPostButton={true} />
      <main className="post-page container">
        <div className="post-hero">
          <h1 className="page-title">What do you want to post?</h1>
          <p className="page-sub">Publish a property listing, a housing request, or a housing-related status update.</p>
        </div>
        <div className="post-grid">
          <div className="post-card card">
            <div className="post-card-media"><img src="assets/Golden-Hour Row Houses.png" alt="Post a property listing" loading="lazy" width={400} height={260} className="post-card-img" /></div>
            <div className="post-card-body">
              <span className="post-type-badge badge badge-primary">Property listing</span>
              <h2 className="post-card-title">Post a property</h2>
              <p className="post-card-desc">Publish a rental property with photos, videos, rent, location, amenities and contact details. Listings go through moderation before they become public.</p>
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary"><Icon name="plus" size={18} aria-hidden="true" /> Post a property</Link>
              <div className="post-card-meta">
                <span><Icon name="video" size={14} aria-hidden="true" /> Supports photos & videos</span>
                <span><Icon name="clock" size={14} aria-hidden="true" /> Moderated before publication</span>
              </div>
            </div>
          </div>

          <div className="post-card card">
            <div className="post-card-media"><img src="assets/Colorful Self-Contained Urban Home-2.png" alt="Post a housing request" loading="lazy" width={400} height={260} className="post-card-img" /></div>
            <div className="post-card-body">
              <span className="post-type-badge badge badge-success">Housing request</span>
              <h2 className="post-card-title">Post a housing request</h2>
              <p className="post-card-desc">Tell landlords and agents what you are looking for — your budget, preferred location, property type, rooms, facilities and moving date. Matching properties can be suggested to you.</p>
              <Link to={ROUTES.POST_REQUEST} className="btn btn-primary"><Icon name="plus" size={18} aria-hidden="true" /> Post a request</Link>
              <div className="post-card-meta">
                <span><Icon name="search" size={14} aria-hidden="true" /> Matching properties suggested</span>
                <span><Icon name="message" size={14} aria-hidden="true" /> Visible to landlords & agents</span>
              </div>
            </div>
          </div>

          <div className="post-card card">
            <div className="post-card-media"><img src="assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png" alt="Post a housing status" loading="lazy" width={400} height={260} className="post-card-img" /></div>
            <div className="post-card-body">
              <span className="post-type-badge badge badge-warning">Status update</span>
              <h2 className="post-card-title">Post a housing status</h2>
              <p className="post-card-desc">Share a housing-related update with your followers: a new property available, a vacancy announcement, an inspection update, a price change or a recommendation.</p>
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-secondary"><Icon name="plus" size={18} aria-hidden="true" /> Post a status</Link>
              <div className="post-card-meta">
                <span><Icon name="heart" size={14} aria-hidden="true" /> Likes, comments & shares</span>
                <span><Icon name="bookmark" size={14} aria-hidden="true" /> Save & follow</span>
              </div>
            </div>
          </div>
        </div>

        <div className="post-cta container">
          <div className="cta-card">
            <div>
              <h2 className="cta-title">Not sure where to start?</h2>
              <p className="cta-desc">If you are a tenant, start with a search or a housing request. If you are a landlord or agent, post a property. You can register or sign in when you are ready.</p>
            </div>
            <div className="cta-actions">
              <Link to={ROUTES.EXPLORE} className="btn btn-primary btn-lg"><Icon name="search" size={20} aria-hidden="true" /> Find a house</Link>
              <Link to={ROUTES.REGISTER} className="btn btn-secondary btn-lg"><Icon name="user" size={20} aria-hidden="true" /> Create an account</Link>
            </div>
          </div>
        </div>
      </main>
      <style>{`
        .post-page {
          padding-top: var(--space-10);
          padding-bottom: var(--space-16);
        }
        .post-hero {
          text-align: center;
          margin-bottom: var(--space-10);
        }
        .page-title {
          font-size: clamp(1.8rem, 3.6vw, 2.4rem);
          margin-bottom: var(--space-3);
        }
        .page-sub {
          color: var(--color-muted);
          max-width: 560px;
          margin: 0 auto;
        }
        .post-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: var(--space-4);
          margin-bottom: var(--space-10);
        }
        .post-card {
          text-decoration: none;
          color: inherit;
          display: flex;
          flex-direction: column;
        }
        .post-card-media {
          aspect-ratio: 3/2;
          overflow: hidden;
          background: var(--color-bg);
          width: 100%;
        }
        .post-card-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 400ms ease;
        }
        .post-card:hover .post-card-img {
          transform: scale(1.04);
        }
        .post-card-body {
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
          flex: 1;
        }
        .post-type-badge {
          align-self: flex-start;
        }
        .post-card-title {
          font-size: 1.1rem;
          margin: var(--space-1) 0;
        }
        .post-card-desc {
          font-size: 0.9rem;
          color: var(--color-muted);
          flex: 1;
        }
        .post-card-meta {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-3);
          font-size: 0.8rem;
          color: var(--color-muted);
          padding-top: var(--space-2);
          border-top: 1px solid var(--color-border);
        }
        .post-card-meta span {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .post-card-meta span:nth-child(2) {
          margin-left: auto;
        }
        .post-cta {
          padding: var(--space-10) 0 var(--space-16);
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
        .cta-actions {
          display: flex;
          gap: var(--space-3);
          flex-wrap: wrap;
        }
      `}</style>
    </>
  );
}
