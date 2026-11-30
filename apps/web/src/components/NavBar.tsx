import { Link, useLocation } from 'react-router-dom';
import { Icon, LogoMark } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { classNames } from '@/lib/format';

interface NavBarProps {
  user?: { id: string; displayName?: string } | null;
  showPostButton?: boolean;
}

const NAV_LINKS = [
  { to: ROUTES.HOME, label: 'Home', icon: 'home' },
  { to: ROUTES.EXPLORE, label: 'Rentals', icon: 'search' },
  { to: ROUTES.LANDING_VIDEO, label: 'Videos', icon: 'video' },
  { to: ROUTES.HOUSING_REQUESTS, label: 'Requests', icon: 'list' },
  { to: ROUTES.SAVED, label: 'Saved', icon: 'bookmark' },
];

export function NavBar({ user, showPostButton = true }: NavBarProps) {
  const location = useLocation();
  const pathname = location.pathname;
  const hideMobile = pathname.startsWith('/admin') || pathname.startsWith('/dashboard') || pathname.startsWith('/forgot-password') || pathname.startsWith('/login') || pathname.startsWith('/register');

  return (
    <>
      <header className="navbar" role="banner">
        <div className="navbar-inner container">
          <Link to={ROUTES.HOME} className="brand" aria-label="Erikot House Rentals home">
            <LogoMark size={30} />
            <span className="brand-name">Erikot</span>
          </Link>
          <nav className="nav-links" aria-label="Primary navigation">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.to || (link.to !== ROUTES.HOME && pathname.startsWith(link.to));
              return (
                <Link key={link.to} to={link.to} className={classNames('nav-link', active && 'active')} aria-current={active ? 'page' : undefined}>
                  <Icon name={link.icon} size={18} aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="nav-actions">
            {showPostButton && (
              <>
                <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary btn-sm post-btn" aria-label="Post a property">
                  <Icon name="plus" size={18} aria-hidden="true" />
                  <span>Post</span>
                </Link>
                {user ? (
                  <Link to={ROUTES.ACCOUNT} className="btn btn-ghost btn-sm icon-btn" aria-label="Account">
                    <Icon name="user" size={18} aria-hidden="true" />
                  </Link>
                ) : (
                  <Link to={ROUTES.LOGIN} className="btn btn-ghost btn-sm icon-btn" aria-label="Account">
                    <Icon name="user" size={18} aria-hidden="true" />
                  </Link>
                )}
              </>
            )}
            <button className="mobile-menu-btn" onClick={toggleMenu} aria-label="Toggle menu" aria-expanded={menuOpen} aria-controls="mobile-menu">
              <Icon name="menu" size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
        {!hideMobile && (
          <div className="mobile-menu" id="mobile-menu" hidden={!menuOpen}>
            <nav className="mobile-nav" aria-label="Mobile navigation">
              {NAV_LINKS.map((link) => (
                <Link key={link.to} to={link.to} className="mobile-nav-link" onClick={closeMenu}>
                  <Icon name={link.icon} size={20} aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              ))}
              {showPostButton && (
                <>
                  <Link to={ROUTES.POST_PROPERTY} className="mobile-nav-link" onClick={closeMenu}>
                    <Icon name="plus" size={20} aria-hidden="true" />
                    <span>Post a property</span>
                  </Link>
                  <Link to={ROUTES.POST_REQUEST} className="mobile-nav-link" onClick={closeMenu}>
                    <Icon name="list" size={20} aria-hidden="true" />
                    <span>Post a housing request</span>
                  </Link>
                </>
              )}
            </nav>
          </div>
        )}
      </header>
      <style>{`
        .navbar {
          position: sticky;
          top: 0;
          z-index: 50;
          background: rgba(255,255,255,0.92);
          backdrop-filter: saturate(180%) blur(8px);
          border-bottom: 1px solid var(--color-border);
          box-shadow: var(--shadow-sm);
        }
        .navbar-inner {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          height: 56px;
        }
        .brand {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          text-decoration: none;
          color: var(--color-ink);
          flex: 0 0 auto;
        }
        .brand-name {
          font-size: 1.05rem;
          font-weight: 700;
          color: var(--color-primary-dark);
          letter-spacing: -0.01em;
        }
        .nav-links {
          display: none;
          align-items: center;
          gap: var(--space-1);
          margin-left: auto;
        }
        @media (min-width: 640px) {
          .nav-links {
            display: flex;
          }
        }
        .nav-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-height: 40px;
          padding: 6px 10px;
          border-radius: var(--radius);
          color: var(--color-ink);
          font-size: 0.925rem;
          font-weight: 500;
          transition: background-color 120ms ease, color 120ms ease;
        }
        .nav-link:hover {
          background: rgba(11,110,79,0.06);
        }
        .nav-link.active {
          background: rgba(11,110,79,0.12);
          color: var(--color-primary-dark);
        }
        .nav-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .post-btn {
          font-weight: 700;
          letter-spacing: 0.01em;
        }
        .icon-btn {
          padding: 6px;
          min-height: 36px;
          min-width: 36px;
        }
        .mobile-menu-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: var(--radius);
          color: var(--color-ink);
        }
        @media (min-width: 640px) {
          .mobile-menu-btn { display: none; }
        }
        .mobile-menu {
          position: absolute;
          top: 56px;
          left: 0;
          right: 0;
          background: white;
          border-bottom: 1px solid var(--color-border);
          box-shadow: var(--shadow);
          padding: var(--space-4) var(--space-2) var(--space-4);
          transform: translateY(-4px);
          opacity: 0;
          transition: opacity 150ms ease, transform 150ms ease;
        }
        .mobile-menu:not([hidden]) {
          transform: translateY(0);
          opacity: 1;
        }
        .mobile-nav {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .mobile-nav-link {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: var(--space-3) var(--space-2);
          border-radius: var(--radius);
          color: var(--color-ink);
          font-size: 1rem;
          font-weight: 500;
        }
        .mobile-nav-link:hover {
          background: rgba(11,110,79,0.06);
        }
      `}</style>
    </>
  );
}

function toggleMenu() { menuOpen = !menuOpen; }
function closeMenu() { menuOpen = false; }
let menuOpen = false;
