import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { formatRent } from '@/lib/format';
import './VideosPage.css';

const VIDEOS = [
  {
    id: 'v1',
    src: '/assets/Golden-Hour Row Houses.png',
    poster: '/assets/Golden-Hour Row Houses.png',
    title: 'Row houses at golden hour — Kireka, Kampala',
    rent: formatRent(40000, 'month'),
    location: 'Kireka, Kampala',
    duration: 42,
    owner: 'Mukasa Properties',
    category: 'Single rooms',
    featured: true,
  },
  {
    id: 'v2',
    src: '/assets/Colorful Self-Contained Urban Home-2.png',
    poster: '/assets/Colorful Self-Contained Urban Home-2.png',
    title: 'Self-contained room tour — Banda, Kampala',
    rent: formatRent(120000, 'month'),
    location: 'Banda, Kampala',
    duration: 60,
    owner: 'Nsubuga Rentals',
    category: 'Self-contained',
    featured: true,
  },
  {
    id: 'v3',
    src: '/assets/a0e08bfe-7d70-403b-8109-cbf4a004da89.png',
    poster: '/assets/a0e08bfe-7d70-403b-8109-cbf4a004da89.png',
    title: 'Double room walkthrough — Kyaliwajjala',
    rent: formatRent(80000, 'month'),
    location: 'Kyaliwajjala, Kampala',
    duration: 35,
    owner: 'Elsie Homes',
    category: 'Double rooms',
    featured: false,
  },
  {
    id: 'v4',
    src: '/assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png',
    poster: '/assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png',
    title: 'Family house exterior and compound — Wakiso town',
    rent: formatRent(450000, 'month'),
    location: 'Wakiso town',
    duration: 70,
    owner: 'Wakiso Estate Agents',
    category: 'Family homes',
    featured: false,
  },
  {
    id: 'v5',
    src: '/assets/Vibrant Urban Market Shops.png',
    poster: '/assets/Vibrant Urban Market Shops.png',
    title: 'Shop with foot traffic — Jinja town',
    rent: formatRent(300000, 'month'),
    location: 'Jinja town',
    duration: 45,
    owner: 'Jin Business Rentals',
    category: 'Commercial',
    featured: false,
  },
];

export function VideosPage() {
  return (
    <>
      <NavBar showPostButton={true} />
      <main>
        <section className="videos-hero container">
          <h1 className="page-title">Property video discovery</h1>
          <p className="page-sub">Watch short video tours of available homes and commercial spaces across Uganda. Tap to pause, swipe to explore.</p>
          <div className="videos-actions">
            <Link to={ROUTES.EXPLORE} className="btn btn-primary"><Icon name="search" size={18} aria-hidden="true" /> Browse rentals</Link>
            <Link to={ROUTES.POST_PROPERTY} className="btn btn-secondary"><Icon name="plus" size={18} aria-hidden="true" /> Post a video</Link>
          </div>
        </section>
        <section className="videos-section container" aria-label="Video feed">
          <div className="videos-grid">
            {VIDEOS.map((v) => (
              <article key={v.id} className="video-card card">
                <Link to={ROUTES.LISTING.replace(':id', v.id)} className="video-card-link">
                  <div className="video-media" aria-hidden="true">
                    <img src={v.poster} alt={v.title} loading="lazy" width={480} height={270} className="video-poster" />
                    <div className="video-play-badge"><Icon name="play" size={24} aria-hidden="true" /></div>
                    {v.featured && <span className="video-featured-badge badge badge-warning">Featured</span>}
                    <span className="video-duration">{v.duration}s</span>
                  </div>
                  <div className="video-body">
                    <p className="video-category">{v.category}</p>
                    <h3 className="video-title">{v.title}</h3>
                    <p className="video-location"><Icon name="pin" size={14} aria-hidden="true" />{v.location}</p>
                    <p className="video-rent">{v.rent}</p>
                    <p className="video-owner">Owner: {v.owner}</p>
                  </div>
                </Link>
                <div className="video-actions">
                  <button className="video-action-btn"><Icon name="share" size={16} aria-hidden="true" /> Share</button>
                  <button className="video-action-btn"><Icon name="report" size={16} aria-hidden="true" /> Report</button>
                </div>
              </article>
            ))}
          </div>
          <div className="videos-empty">
            <p>No videos yet. <Link to={ROUTES.POST_PROPERTY}>Publish your first property video</Link>.</p>
          </div>
        </section>
        <section className="video-tips container" aria-label="Video tips">
          <div className="tips-grid">
            <div className="tip-item"><Icon name="video" size={20} aria-hidden="true" /><div><p>Show the exterior and access road so tenants can locate the property.</p></div></div>
            <div className="tip-item"><Icon name="bed" size={20} aria-hidden="true" /><div><p>Film bedrooms, bathrooms and kitchen so expectations are clear.</p></div></div>
            <div className="tip-item"><Icon name="security" size={20} aria-hidden="true" /><div><p>Highlight compound, water and electricity where they exist.</p></div></div>
            <div className="tip-item"><Icon name="clock" size={20} aria-hidden="true" /><div><p>Keep videos brief and focused — a few seconds per room is enough.</p></div></div>
          </div>
        </section>
      </main>
    </>
  );
}
