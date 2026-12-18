import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon, LogoMark } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { CONTACT, whatsAppLink } from '@/lib/company';
import { classNames } from '@/lib/format';
import './navbar.css';

interface NavBarProps {
  user?: { id: string; displayName?: string } | null;
  showPostButton?: boolean;
}

// Clean primary navigation: Home, Explore Rentals, Map, Categories, About,
// Contact and Post Property. Nothing else is crowded into the bar.
const NAV_LINKS = [
  { to: ROUTES.HOME, label: 'Home', icon: 'home' },
  { to: ROUTES.MARKETPLACE, label: 'Discover', icon: 'search' },
  { to: ROUTES.EXPLORE, label: 'Explore Rentals', icon: 'grid' },
  { to: ROUTES.MAP, label: 'Map', icon: 'map' },
  { to: ROUTES.CATEGORIES, label: 'Categories', icon: 'grid' },
  { to: ROUTES.ABOUT, label: 'About', icon: 'landmark' },
  { to: ROUTES.PORTAL, label: 'Portal', icon: 'user' },
] as const;

export function NavBar({ user, showPostButton = true }: NavBarProps) {
  const location = useLocation();
  const pathname = location.pathname;
  // The menu is tied to the route it was opened on, so navigating closes it
  // without an effect that would trigger a second render.
  const [menu, setMenu] = useState({ open: false, path: pathname });
  const menuOpen = menu.open && menu.path === pathname;

  const isActive = (to: string) =>
    pathname === to || (to !== ROUTES.HOME && pathname.startsWith(to));

  return (
    <header className="navbar" role="banner">
      <div className="navbar-inner container">
        <Link to={ROUTES.HOME} className="brand" aria-label="Erikot Properties home">
          <LogoMark size={30} />
          <span className="brand-text">
            <span className="brand-name">Erikot</span>
            <span className="brand-sub">Properties</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={classNames('nav-link', isActive(link.to) && 'active')}
              aria-current={isActive(link.to) ? 'page' : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="nav-actions">
          <a
            href={CONTACT.phoneTel}
            className="nav-icon-btn"
            aria-label={`Call ERIKOT PROPERTIES on ${CONTACT.phoneDisplay}`}
            title={`Call ${CONTACT.phoneDisplay}`}
          >
            <Icon name="phone" size={18} aria-hidden="true" />
          </a>
          <a
            href={whatsAppLink('Hello ERIKOT PROPERTIES, I would like to ask about a rental.')}
            className="nav-icon-btn"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Message ERIKOT PROPERTIES on WhatsApp"
            title="WhatsApp ERIKOT PROPERTIES"
          >
            <Icon name="whatsapp" size={18} aria-hidden="true" />
          </a>

          {showPostButton && (
            <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary btn-sm nav-post">
              <Icon name="plus" size={16} aria-hidden="true" />
              <span>Post Property</span>
            </Link>
          )}

          <Link
            to={user ? ROUTES.ACCOUNT : ROUTES.LOGIN}
            className="nav-icon-btn nav-account"
            aria-label={user ? 'Your account' : 'Sign in'}
          >
            <Icon name="user" size={18} aria-hidden="true" />
          </Link>

          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMenu((current) => ({ open: !(current.open && current.path === pathname), path: pathname }))}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
          >
            <Icon name={menuOpen ? 'x' : 'menu'} size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-menu" id="mobile-menu">
          <nav className="mobile-nav" aria-label="Mobile navigation">
            <Link to={ROUTES.EXPLORE} className="mobile-explore">
              <Icon name="search" size={18} aria-hidden="true" /> Explore Rentals
            </Link>
            {NAV_LINKS.filter((link) => link.to !== ROUTES.EXPLORE).map((link) => (
              <Link key={link.to} to={link.to} className="mobile-nav-link">
                <Icon name={link.icon} size={18} aria-hidden="true" />
                <span>{link.label}</span>
              </Link>
            ))}
            <Link to={ROUTES.POST_PROPERTY} className="mobile-nav-link">
              <Icon name="plus" size={18} aria-hidden="true" />
              <span>Post Property</span>
            </Link>
            <div className="mobile-contact">
              <a href={CONTACT.phoneTel} className="btn btn-secondary btn-sm">
                <Icon name="phone" size={15} aria-hidden="true" /> {CONTACT.phoneDisplay}
              </a>
              <a
                href={whatsAppLink('Hello ERIKOT PROPERTIES, I would like to ask about a rental.')}
                className="btn btn-secondary btn-sm"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="whatsapp" size={15} aria-hidden="true" /> WhatsApp
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
