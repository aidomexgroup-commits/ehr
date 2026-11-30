import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { formatRent, classNames, rentPeriodLongLabel } from '@/lib/format';
import type { SocialPost, Listing } from '@/lib/types';
import { LOCATION_DISPLAY } from '@/lib/locations';

interface PostCardProps {
  post: SocialPost | Listing;
  onSave?: (post: SocialPost | Listing) => void;
  saved?: boolean;
  compact?: boolean;
}

export function PostCard({ post, onSave, saved, compact = false }: PostCardProps) {
  const isListing = 'rentAmount' in post && post.id && post.availability != null;
  const title = (post as Listing | SocialPost).title ?? 'Untitled';
  const location = LOCATION_DISPLAY(post.location);
  const rentText = isListing && post.rentAmount != null
    ? formatRent(post.rentAmount, (post as Listing).rentPeriod)
    : null;
  const image = (post as Listing | SocialPost).images?.[0];
  const src = image ? image.r2Key : null;
  const category = post.category as Listing['category'] | undefined;
  const categoryLabel = category?.name;

  return (
    <article className={classNames('post-card', compact && 'compact', !image && 'no-image')}>
      <Link to={isListing ? ROUTES.LISTING.replace(':id', post.id) : '#'} className="post-card-link">
        {image ? (
          <div className="post-card-media">
            <img
              src={src!}
              alt={image.altText ?? (title || 'Property photo')}
              loading="lazy"
              width={image.width || 800}
              height={image.height || 600}
              className="post-card-img"
            />
            {isListing && post.availability !== 'available' && (
              <span className={`post-card-availability-badge badge ${post.availability === 'occupied' ? 'badge-warning' : 'badge-danger'}`}>
                {post.availability === 'occupied' ? 'Occupied' : 'Unavailable'}
              </span>
            )}
          </div>
        ) : (
          <div className="post-card-placeholder">
            <Icon name="building" size={32} aria-hidden="true" />
          </div>
        )}
        <div className="post-card-body">
          {categoryLabel && <span className="post-card-category">{categoryLabel}</span>}
          <h3 className="post-card-title">{title}</h3>
          {location && <p className="post-card-location"><Icon name="pin" size={14} aria-hidden="true" /> {location}</p>}
          {rentText && <p className="post-card-rent"><Icon name="star" size={14} aria-hidden="true" /> {rentText}</p>}
          <p className="post-card-meta">
            <Icon name="clock" size={14} aria-hidden="true" />
            <time>{formatRelative(post.createdAt)}</time>
          </p>
        </div>
      </Link>
      <div className="post-card-actions">
        <button className="post-action-btn" onClick={() => onSave?.(post)} aria-label={saved ? 'Remove from saved' : 'Save this listing'}>
          <Icon name={saved ? 'bookmark' : 'bookmark'} size={18} aria-hidden="true" />
          {saved ? 'Saved' : 'Save'}
        </button>
        <div className="post-action-share">
          <button className="post-action-btn" onClick={() => sharePost(post)} aria-label="Share">
            <Icon name="share" size={18} aria-hidden="true" />
          </button>
          <button className="post-action-btn" onClick={() => reportPost(post)} aria-label="Report">
            <Icon name="report" size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <style>{`
        .post-card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          transition: box-shadow 150ms ease, transform 150ms ease;
        }
        .post-card:hover {
          box-shadow: var(--shadow);
        }
        .post-card.compact {
          flex-direction: row;
          gap: var(--space-3);
          align-items: stretch;
        }
        .post-card.no-image .post-card-media {
          display: none;
        }
        .post-card.compact.no-image {
          padding: var(--space-3) 0;
        }
        .post-card-link {
          flex: 1;
          display: block;
          text-decoration: none;
          color: inherit;
        }
        .post-card.compact .post-card-link {
          flex: 1 1 auto;
        }
        .post-card-media {
          position: relative;
          aspect-ratio: 4/3;
          background: var(--color-bg);
          overflow: hidden;
        }
        .post-card-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 400ms ease;
        }
        .post-card:hover .post-card-img {
          transform: scale(1.02);
        }
        .post-card-placeholder {
          display: none;
        }
        .post-card.compact .post-card-placeholder {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 96px;
          background: var(--color-bg);
          border-radius: var(--radius);
        }
        .post-card.compact.no-image .post-card-placeholder {
          display: flex;
        }
        .post-card-availability-badge {
          position: absolute;
          top: var(--space-2);
          right: var(--space-2);
        }
        .post-card-body {
          padding: var(--space-3) var(--space-4) var(--space-4);
        }
        .post-card-category {
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--color-primary-dark);
          margin-bottom: var(--space-1);
        }
        .post-card-title {
          font-size: 1.05rem;
          line-height: 1.3;
          margin-bottom: var(--space-1);
          color: var(--color-ink);
        }
        .post-card-location,
        .post-card-rent,
        .post-card-meta {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.85rem;
          color: var(--color-muted);
          margin-bottom: 2px;
        }
        .post-card-rent {
          color: var(--color-primary-dark);
          font-weight: 600;
        }
        .post-card-actions {
          display: flex;
          align-items: center;
          gap: var(--space-1);
          padding: var(--space-2) var(--space-3);
          border-top: 1px solid var(--color-border);
          background: var(--color-bg);
        }
        .post-action-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 10px;
          border-radius: var(--radius);
          font-size: 0.8rem;
          font-weight: 500;
          color: var(--color-ink);
          transition: background-color 120ms ease;
        }
        .post-action-btn:hover {
          background: rgba(11,110,79,0.08);
        }
        .post-action-share {
          margin-left: auto;
          display: flex;
          gap: 4px;
        }
        @media (max-width: 480px) {
          .post-card-actions {
            flex-wrap: wrap;
          }
          .post-action-share {
            margin-left: 0;
            width: 100%;
            justify-content: flex-end;
          }
        }
      `}</style>
    </article>
  );
}

function formatRelative(date: string): string {
  const then = new Date(date);
  const diff = Date.now() - then.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function sharePost(post: SocialPost | Listing) {
  if (!navigator.share) {
    promptShare(post);
    return;
  }
  navigator.share({ title: post.title || 'Erikot listing', text: 'Check this listing on Erikot House Rentals', url: window.location.href }).catch(() => {});
}

function promptShare(post: SocialPost | Listing) {
  const title = post.title || 'Erikot listing';
  const url = window.location.href;
  prompt(`Copy this link to share the listing: ${url}`);
}

function reportPost(post: SocialPost | Listing) {
  const reason = prompt('Why do you want to report this? (scam, duplicate, inaccurate, unavailable, inappropriate, other)');
  if (reason) {
    window.location.href = `/report/${post.id}`;
  }
}
