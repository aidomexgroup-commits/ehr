import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { FOOTER_LINKS } from '@/lib/config';

export function LayoutShell({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <footer className="site-footer">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to={ROUTES.HOME} className="footer-logo">
              <img src="/favicon.png" alt="Erikot House Rentals flag" width={44} height={44} loading="lazy" className="footer-flag" />
              <div>
                <span className="footer-logo-text">Erikot House Rentals</span>
                <span className="footer-logo-sub">Uganda’s social rental marketplace</span>
              </div>
            </Link>
            <p className="footer-tagline">Find affordable rentals, post properties, publish housing requests, and contact landlords and agents across Uganda.</p>
            <div className="footer-contact">
              <a href="mailto:hello@erikot.example" className="footer-link"><Icon name="mail" size={14} aria-hidden="true" /> hello@erikot.example</a>
              <a href="tel:+256772123456" className="footer-link"><Icon name="phone" size={14} aria-hidden="true" /> +256 772 123 456</a>
              <span className="footer-link"><Icon name="clock" size={14} aria-hidden="true" /> Mon–Sat, 8am–6pm EAT</span>
            </div>
          </div>

          <div className="footer-links-group">
            <h3 className="footer-group-title">Explore</h3>
            <ul className="footer-links-list">
              {FOOTER_LINKS.slice(0, 3).map((link) => (
                <li key={link.label}>
                  <Link to={link.href} className="footer-link">{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer-links-group">
            <h3 className="footer-group-title">Policy & help</h3>
            <ul className="footer-links-list">
              {FOOTER_LINKS.slice(3, 5).map((link) => (
                <li key={link.label}>
                  <Link to={link.href} className="footer-link">{link.label}</Link>
                </li>
              ))}
              <li><Link to={ROUTES.CONTACT} className="footer-link">Contact</Link></li>
            </ul>
          </div>

          <div className="footer-links-group">
            <h3 className="footer-group-title">For landlords & agents</h3>
            <ul className="footer-links-list">
              <li><Link to={ROUTES.POST_PROPERTY} className="footer-link">Post a property</Link></li>
              <li><Link to={ROUTES.POST_REQUEST} className="footer-link">Post a housing request</Link></li>
              <li><Link to={ROUTES.DASHBOARD} className="footer-link">Dashboard</Link></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copy">© {new Date().getFullYear()} Erikot House Rentals. Built for affordable housing across Uganda.</p>
          <p className="footer-copy-small">
            <Link to={ROUTES.TERMS} className="footer-link">Terms</Link>
            <span className="footer-sep">·</span>
            <Link to={ROUTES.PRIVACY} className="footer-link">Privacy</Link>
            <span className="footer-sep">·</span>
            <Link to={ROUTES.SAFETY} className="footer-link">Safety</Link>
          </p>
        </div>
      </footer>
      <style>{`
        .site-footer {
          background: #fff;
          border-top: 1px solid var(--color-border);
          padding: var(--space-10) 0 var(--space-5);
          margin-top: var(--space-12);
        }
        .footer-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-8);
          max-width: 980px;
          margin: 0 auto;
          padding: 0 var(--space-5);
        }
        @media (min-width: 680px) {
          .footer-grid {
            grid-template-columns: 2fr 1fr 1fr 1fr;
            gap: var(--space-8);
          }
        }
        .footer-brand { display: flex; flex-direction: column; gap: var(--space-4); }
        .footer-logo {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          text-decoration: none;
          color: inherit;
        }
        .footer-flag { border-radius: 8px; background: var(--color-bg); }
        .footer-logo-text {
          display: block;
          font-weight: 700;
          font-size: 1.05rem;
          color: var(--color-ink);
        }
        .footer-logo-sub {
          display: block;
          font-size: 0.75rem;
          color: var(--color-muted);
          margin-top: 2px;
        }
        .footer-tagline {
          font-size: 0.85rem;
          color: var(--color-muted);
          margin: 0;
          max-width: 40rem;
        }
        .footer-contact {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          font-size: 0.8rem;
        }
        .footer-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: var(--color-muted);
          text-decoration: none;
          transition: color 150ms ease;
        }
        .footer-link:hover {
          color: var(--color-primary-dark);
        }
        .footer-links-group { display: flex; flex-direction: column; gap: var(--space-3); }
        .footer-group-title {
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--color-muted);
          font-weight: 700;
          margin: 0 0 var(--space-2);
        }
        .footer-links-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .footer-bottom {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: var(--space-3);
          margin-top: var(--space-8);
          padding: var(--space-4) var(--space-5);
          border-top: 1px solid var(--color-border);
          max-width: 980px;
          margin-left: auto;
          margin-right: auto;
        }
        .footer-copy {
          font-size: 0.78rem;
          color: var(--color-muted);
          margin: 0;
        }
        .footer-copy-small {
          font-size: 0.78rem;
          color: var(--color-muted);
          display: flex;
          align-items: center;
          gap: 6px;
          margin: 0;
        }
        .footer-sep {
          color: var(--color-border);
        }
      `}</style>
    </>
  );
}
