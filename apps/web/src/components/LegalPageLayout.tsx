import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from '@/features/src/landing/LayoutShell';
import { Icon } from '@/components/Icon';
import { CONTACT, COMPANY, LEGAL_DRAFT_NOTICE, MISSING_COMPANY_DETAILS } from '@/lib/company';
import { LEGAL_DOCUMENTS, LEGAL_PUBLICATION, type LegalDocument } from '@/lib/legal';
import { ROUTES } from '@/lib/config';
import './legal.css';

const LEGAL_ROUTE_BY_SLUG: Record<string, string> = {
  terms: ROUTES.TERMS,
  privacy: ROUTES.PRIVACY,
  'cookie-policy': ROUTES.COOKIES,
  'advertiser-policy': ROUTES.ADVERTISER_POLICY,
  'housing-seeker-guidelines': ROUTES.SEEKER_GUIDELINES,
  'acceptable-use-policy': ROUTES.ACCEPTABLE_USE,
  'complaints-and-reports': ROUTES.COMPLAINTS,
  'legal-notices': ROUTES.LEGAL_NOTICES,
};

export function LegalPageLayout({ document }: { document: LegalDocument }) {
  const isApproved = LEGAL_PUBLICATION.approvedForProduction;
  const related = LEGAL_DOCUMENTS.filter((doc) => doc.id !== document.id);

  return (
    <>
      <NavBar />
      <main className="legal-page container" id="legal-content">
        {!isApproved && (
          <div className="legal-draft-banner" role="note">
            <Icon name="alertTriangle" size={20} aria-hidden="true" />
            <div>
              <strong>Draft — pending legal review and company approval</strong>
              <p>{LEGAL_DRAFT_NOTICE}</p>
            </div>
          </div>
        )}

        <header className="legal-header">
          <nav className="legal-breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">›</span>
            <span>{document.shortTitle}</span>
          </nav>
          <h1 className="legal-title">{document.title}</h1>
          <p className="legal-company">{COMPANY.product} — a product of {COMPANY.name}</p>
          <p className="legal-summary">{document.summary}</p>

          <dl className="legal-meta">
            <div>
              <dt>Version</dt>
              <dd>{document.version}</dd>
            </div>
            <div>
              <dt>Effective date</dt>
              <dd>{document.effectiveDate}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{document.lastUpdated}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>Draft — not approved</dd>
            </div>
          </dl>

          <div className="legal-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
              <Icon name="list" size={14} aria-hidden="true" /> Print this document
            </button>
            <a href={CONTACT.emailHref} className="btn btn-secondary btn-sm">
              <Icon name="mail" size={14} aria-hidden="true" /> {CONTACT.email}
            </a>
            <a href={CONTACT.phoneTel} className="btn btn-secondary btn-sm">
              <Icon name="phone" size={14} aria-hidden="true" /> {CONTACT.phoneDisplay}
            </a>
          </div>
        </header>

        <div className="legal-layout">
          <nav className="legal-toc" aria-label="Table of contents">
            <h2 className="legal-toc-title">Contents</h2>
            <ol>
              {document.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="legal-body">
            {document.sections.map((section) => (
              <section key={section.id} id={section.id} className="legal-section">
                <h2>{section.title}</h2>
                {section.blocks.map((block, index) =>
                  block.type === 'p' ? (
                    <p key={index}>{block.text}</p>
                  ) : (
                    <ul key={index}>
                      {block.items.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  ),
                )}
              </section>
            ))}

            <section className="legal-review" aria-labelledby="review-status">
              <h2 id="review-status">Review status and outstanding company details</h2>
              <p>
                {LEGAL_PUBLICATION.reviewNote} The items below are not published because they have not
                been verified. They must be supplied by the company administrator before approval.
              </p>
              <ul>
                {MISSING_COMPANY_DETAILS.map((item) => (
                  <li key={item.label}>
                    <strong>{item.label}:</strong> {item.note}
                  </li>
                ))}
              </ul>
            </section>

            <section className="legal-contact">
              <h2>Contact</h2>
              <p>
                {COMPANY.name} — {COMPANY.product}
              </p>
              <p>
                Email: <a href={CONTACT.emailHref}>{CONTACT.email}</a>
                <br />
                Telephone / WhatsApp: <a href={CONTACT.phoneTel}>{CONTACT.phoneDisplay}</a>
                <br />
                <a href={CONTACT.whatsappBase} target="_blank" rel="noopener noreferrer">
                  Message ERIKOT PROPERTIES on WhatsApp
                </a>
              </p>
            </section>

            <nav className="legal-related" aria-label="Related legal documents">
              <h2>Related documents</h2>
              <ul>
                {related.map((doc) => (
                  <li key={doc.id}>
                    <Link to={LEGAL_ROUTE_BY_SLUG[doc.slug] ?? ROUTES.HOME}>{doc.title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </article>
        </div>
      </main>
      <LayoutShell />
    </>
  );
}
