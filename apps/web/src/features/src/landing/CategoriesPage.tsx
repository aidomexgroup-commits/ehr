import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from './LayoutShell';
import { Icon } from '@/components/Icon';
import { CATEGORY_GROUPS } from '@/lib/categories';
import { ROUTES } from '@/lib/config';
import './categories.css';

export function CategoriesPage() {
  return (
    <>
      <NavBar />
      <main className="categories-page container">
        <header className="categories-header">
          <nav className="categories-breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">›</span>
            <span>Categories</span>
          </nav>
          <h1>Browse by property category</h1>
          <p>
            Find the kind of rental you need, from affordable single rooms to family homes, short
            stays and commercial premises. Categories are illustrative — open a category to see the
            listings currently available.
          </p>
        </header>

        {CATEGORY_GROUPS.map((group) => (
          <section key={group.id} className="category-group" aria-labelledby={`group-${group.id}`}>
            <div className="category-group-header">
              <h2 id={`group-${group.id}`}>{group.title}</h2>
              <p>{group.description}</p>
            </div>
            <div className="category-grid">
              {group.categories.map((category) => (
                <Link
                  key={category.slug}
                  to={`${ROUTES.EXPLORE}?categoryId=${encodeURIComponent(category.slug)}`}
                  className="category-card"
                >
                  <span className="category-card-media">
                    <img
                      src={category.image}
                      alt={category.imageAlt}
                      width={320}
                      height={210}
                      loading="lazy"
                      className="category-card-img"
                    />
                  </span>
                  <span className="category-card-body">
                    <span className="category-card-name">{category.name}</span>
                    <span className="category-card-action">
                      View rentals <Icon name="chevronRight" size={13} aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}

        <p className="categories-note">
          <Icon name="alertTriangle" size={14} aria-hidden="true" />
          Category images are illustrative of the property type. They are not photographs of
          currently available listings. Always confirm a property in person before paying.
        </p>

        <div className="categories-cta">
          <Link to={ROUTES.EXPLORE} className="btn btn-primary btn-lg">
            <Icon name="search" size={18} aria-hidden="true" /> Explore all rentals
          </Link>
          <Link to={ROUTES.MAP} className="btn btn-secondary btn-lg">
            <Icon name="map" size={18} aria-hidden="true" /> Open the map
          </Link>
        </div>
      </main>
      <LayoutShell />
    </>
  );
}
