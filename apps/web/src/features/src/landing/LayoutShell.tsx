import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { ROUTES, FOOTER_LINKS } from '@/lib/config';
import { COMPANY, CONTACT, whatsAppLink } from '@/lib/company';
import './footer.css';

const FOOTER_YEAR = new Date().getFullYear();

/** Shared page shell that renders children followed by the site footer. */
export function LayoutShell({ children }: { children?: ReactNode }) {
  return (
    <>
      {children}
      <footer className="site-footer">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to={ROUTES.HOME} className="footer-logo">
              <img
                src="/favicon.png"
                alt="Erikot Properties logo"
                width={44}
                height={44}
                loading="lazy"
                className="footer-flag"
              />
              <span>
                <span className="footer-logo-text">{COMPANY.product}</span>
                <span className="footer-logo-sub">A product of {COMPANY.name}</span>
              </span>
            </Link>
            <p className="footer-tagline">{COMPANY.tagline}</p>
            <div className="footer-contact">
              <a href={CONTACT.phoneTel} className="footer-link">
                <Icon name="phone" size={14} aria-hidden="true" /> {CONTACT.phoneDisplay}
              </a>
              <a
                href={whatsAppLink('Hello ERIKOT PROPERTIES, I would like to ask about a rental.')}
                className="footer-link"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="whatsapp" size={14} aria-hidden="true" /> WhatsApp
              </a>
              <a href={CONTACT.emailHref} className="footer-link">
                <Icon name="mail" size={14} aria-hidden="true" /> {CONTACT.email}
              </a>
            </div>
          </div>

          <div className="footer-links-group">
            <h3 className="footer-group-title">Explore</h3>
            <ul className="footer-links-list">
              <li><Link to={ROUTES.EXPLORE} className="footer-link">Explore Rentals</Link></li>
              <li><Link to={ROUTES.MAP} className="footer-link">Rental Map</Link></li>
              <li><Link to={ROUTES.CATEGORIES} className="footer-link">Categories</Link></li>
              <li><Link to={ROUTES.POST_PROPERTY} className="footer-link">Post a Property</Link></li>
              <li><Link to={ROUTES.SAFETY} className="footer-link">Housing Seeker Guidelines</Link></li>
            </ul>
          </div>

          <div className="footer-links-group">
            <h3 className="footer-group-title">Company</h3>
            <ul className="footer-links-list">
              <li><Link to={ROUTES.ABOUT} className="footer-link">About ERIKOT PROPERTIES</Link></li>
              <li><Link to={ROUTES.CONTACT} className="footer-link">Contact</Link></li>
              <li><Link to={ROUTES.COMPLAINTS} className="footer-link">Complaints and Reports</Link></li>
              <li><Link to={ROUTES.LEGAL_NOTICES} className="footer-link">Legal Notices</Link></li>
            </ul>
          </div>

          <div className="footer-links-group">
            <h3 className="footer-group-title">Legal</h3>
            <ul className="footer-links-list">
              {FOOTER_LINKS.filter((link) =>
                ['/terms', '/privacy', '/cookie-policy', '/advertiser-policy'].includes(link.href),
              ).map((link) => (
                <li key={link.label}>
                  <Link to={link.href} className="footer-link">{link.label}</Link>
                </li>
              ))}
              <li><Link to={ROUTES.ACCEPTABLE_USE} className="footer-link">Acceptable Use Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copy">
            © {FOOTER_YEAR} {COMPANY.name}. {COMPANY.product} is a product of {COMPANY.name}.
          </p>
          <p className="footer-copy-small">
            <Link to={ROUTES.TERMS} className="footer-link">Terms</Link>
            <span className="footer-sep">·</span>
            <Link to={ROUTES.PRIVACY} className="footer-link">Privacy</Link>
            <span className="footer-sep">·</span>
            <Link to={ROUTES.COOKIES} className="footer-link">Cookies</Link>
            <span className="footer-sep">·</span>
            <Link to={ROUTES.LEGAL_NOTICES} className="footer-link">Legal</Link>
          </p>
        </div>
      </footer>
    </>
  );
}
