import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from './LayoutShell';
import { Icon } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { CONTACT } from '@/lib/company';
import './static-pages.css';

export function PageNotFound() {
  return (
    <>
      <NavBar />
      <main className="not-found container">
        <div className="not-found-card">
          <span className="not-found-code">404</span>
          <h1>We could not find that page</h1>
          <p>
            The page may have moved, or the address may be incorrect. You can continue browsing
            rentals or contact us if you were looking for something specific.
          </p>
          <div className="not-found-actions">
            <Link to={ROUTES.HOME} className="btn btn-primary btn-lg">
              <Icon name="home" size={18} aria-hidden="true" /> Go home
            </Link>
            <Link to={ROUTES.EXPLORE} className="btn btn-secondary btn-lg">
              <Icon name="search" size={18} aria-hidden="true" /> Explore rentals
            </Link>
            <Link to={ROUTES.CONTACT} className="btn btn-secondary btn-lg">
              <Icon name="message" size={18} aria-hidden="true" /> Contact ERIKOT PROPERTIES
            </Link>
          </div>
          <p className="not-found-help">
            Need help? Call <a href={CONTACT.phoneTel}>{CONTACT.phoneDisplay}</a> or email{' '}
            <a href={CONTACT.emailHref}>{CONTACT.email}</a>.
          </p>
        </div>
      </main>
      <LayoutShell />
    </>
  );
}
