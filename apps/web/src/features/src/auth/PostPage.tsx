import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

const POST_CARDS = [
  {
    id: 'post-property',
    title: 'Post a property listing',
    description: 'Publish a rental or for-sale property so tenants across Uganda can find it. Set the rent, location, photos and contact options.',
    media: '/assets/Golden-Hour Row Houses.png',
    mediaAlt: 'Post a property listing',
    to: ROUTES.POST_PROPERTY,
  },
  {
    id: 'post-request',
    title: 'Post a housing request',
    description: 'Share what kind of home you are looking for — budget, town, bedrooms and move-in date — so landlords and agents can respond.',
    media: '/assets/Colorful Self-Contained Urban Home-2.png',
    mediaAlt: 'Post a housing request',
    to: ROUTES.POST_REQUEST,
  },
  {
    id: 'post-status',
    title: 'Share a housing status',
    description: 'Post a quick update about rent changes, a new listing, a satisfied tenant or a housing story for the community feed.',
    media: '/assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png',
    mediaAlt: 'Post a housing status',
    to: ROUTES.POST_PROPERTY,
  },
];

export function PostPage() {
  const [active, setActive] = useState<string>('post-property');

  return (
    <>
      <NavBar />
      <main className="post-page container">
        <div className="post-header">
          <h1 className="page-title">What do you want to post?</h1>
          <p className="page-sub">Choose the kind of post to get started. You can switch at any time.</p>
        </div>

        <div className="post-cards" data-what="cards">
          {POST_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className={`post-card ${active === card.id ? 'active' : ''}`}
              onClick={() => setActive(card.id)}
              aria-pressed={active === card.id}
            >
              <div className="post-card-media"><img src={card.media} alt={card.mediaAlt} loading="lazy" width={400} height={260} className="post-card-img" /></div>
              <div className="post-card-body">
                <h3 className="post-card-title">{card.title}</h3>
                <p className="post-card-desc">{card.description}</p>
                <Link to={card.to} className={`post-card-action btn btn-sm ${active === card.id ? 'btn-primary' : 'btn-secondary'}`}>
                  {active === card.id ? 'Continue' : 'Preview'} <Icon name={active === card.id ? 'arrowRight' : 'chevronRight'} size={14} aria-hidden="true" />
                </Link>
              </div>
            </button>
          ))}
        </div>

        <div className="post-next">
          <Link to={ROUTES.EXPLORE} className="btn btn-secondary"><Icon name="arrowLeft" size={16} aria-hidden="true" /> Back to browse</Link>
        </div>
      </main>
      <style>{`
        .post-page { padding-top: var(--space-8); padding-bottom: var(--space-14); }
        .post-header { margin-bottom: var(--space-6); }
        .page-title { font-size: clamp(1.6rem, 3.2vw, 2.0rem); margin-bottom: var(--space-2); }
        .page-sub { color: var(--color-muted); max-width: 600px; }
        .post-cards { display: grid; gap: var(--space-4); }
        .post-card { display: block; text-align: left; width: 100%; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: white; overflow: hidden; transition: border-color 150ms ease, box-shadow 150ms ease; }
        .post-card:hover, .post-card.active { border-color: var(--color-primary-dark); box-shadow: var(--shadow-md); }
        .post-card.active { border-color: var(--color-primary-dark); }
        .post-card-media { aspect-ratio: 20/13; overflow: hidden; background: var(--color-bg); }
        .post-card-img { width: 100%; height: 100%; object-fit: cover; }
        .post-card-body { padding: var(--space-4) var(--space-5) var(--space-5); }
        .post-card-title { margin: 0 0 6px; font-size: 1.05rem; }
        .post-card-desc { margin: 0 0 16px; color: var(--color-ink); font-size: 0.95rem; }
        .post-card-action { display: inline-flex; align-items: center; gap: 8px; }
        .post-next { margin-top: var(--space-8); display: flex; gap: var(--space-3); }
      `}</style>
    </>
  );
}
