import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { formatPricePerPeriod, classNames, truncate } from '@/lib/format';
import { locationLabel } from '@/lib/locations';
import { categoryLabel } from '@/lib/categories';
import type { Listing } from '@/lib/types';

interface PostCardProps {
  post: Listing;
  onSave?: (post: Listing) => void;
  saved?: boolean;
  compact?: boolean;
}

/**
 * Compact listing card used in feeds and saved lists. Renders only fields that
 * exist on the Listing model; availability is shown only when it is known.
 */
export function PostCard({ post, onSave, saved = false, compact = false }: PostCardProps) {
  const imageSrc = post.image
    ? post.image.startsWith('/')
      ? post.image
      : `/assets/${post.image}`
    : null;

  return (
    <article className={classNames('post-card', compact && 'compact', !imageSrc && 'no-image')}>
      <Link to={ROUTES.LISTING.replace(':slug', post.slug)} className="post-card-link">
        {imageSrc && (
          <div className="post-card-media">
            <img
              src={imageSrc}
              alt={post.title}
              loading="lazy"
              width={400}
              height={260}
              className="post-card-img"
            />
          </div>
        )}
        <div className="post-card-body">
          <span className="post-card-category">{categoryLabel(post.categoryId)}</span>
          <h3 className="post-card-title">{truncate(post.title, 64)}</h3>
          <p className="post-card-location">
            <Icon name="location" size={12} aria-hidden="true" /> {locationLabel(post.town)}
          </p>
          <p className="post-card-price">
            {formatPricePerPeriod(post.rentAmount, post.rentPeriod)}
          </p>
          {post.availability === 'available' && (
            <span className="badge badge-success">Available</span>
          )}
        </div>
      </Link>
      {onSave && (
        <button
          type="button"
          className={classNames('post-card-save', saved && 'saved')}
          onClick={() => onSave(post)}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from saved' : 'Save listing'}
        >
          <Icon name="bookmark" size={16} aria-hidden="true" />
        </button>
      )}
    </article>
  );
}
