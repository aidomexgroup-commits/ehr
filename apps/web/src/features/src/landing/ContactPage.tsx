import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from './LayoutShell';
import { Icon } from '@/components/Icon';
import { COMPANY, CONTACT, mailLink, whatsAppLink } from '@/lib/company';
import { ROUTES } from '@/lib/config';
import './static-pages.css';

export function ContactPage() {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('General enquiry');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const canSend = message.trim().length > 0;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    const body = [
      `Name: ${name || 'Not provided'}`,
      `Topic: ${topic}`,
      '',
      message.trim(),
    ].join('\n');
    // Email links open the user's email application; ERIKOT PROPERTIES does not silently
    // send mail from the browser.
    window.location.href = mailLink(`ERIKOT PROPERTIES enquiry — ${topic}`, body);
    setSent(true);
  }

  return (
    <>
      <NavBar />
      <main className="contact-page container">
        <header className="contact-header">
          <p className="eyebrow">{COMPANY.product} · a product of {COMPANY.name}</p>
          <h1>Contact ERIKOT PROPERTIES</h1>
          <p className="contact-lead">
            Call, message on WhatsApp or email us about rentals, listings, reports or privacy. We
            usually respond during working hours.
          </p>
        </header>

        <div className="contact-grid">
          <a href={CONTACT.phoneTel} className="contact-card" aria-label={`Call ${CONTACT.phoneDisplay}`}>
            <span className="contact-card-icon"><Icon name="phone" size={22} aria-hidden="true" /></span>
            <span className="contact-card-label">Telephone</span>
            <span className="contact-card-value">{CONTACT.phoneDisplay}</span>
            <span className="contact-card-hint">Opens your device dialler</span>
          </a>

          <a
            href={whatsAppLink(`Hello ERIKOT PROPERTIES, I would like to ask about rentals on ${COMPANY.product}.`)}
            className="contact-card"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="contact-card-icon"><Icon name="whatsapp" size={22} aria-hidden="true" /></span>
            <span className="contact-card-label">WhatsApp</span>
            <span className="contact-card-value">{CONTACT.phoneDisplay}</span>
            <span className="contact-card-hint">Opens a WhatsApp conversation with ERIKOT PROPERTIES</span>
          </a>

          <a href={CONTACT.emailHref} className="contact-card">
            <span className="contact-card-icon"><Icon name="mail" size={22} aria-hidden="true" /></span>
            <span className="contact-card-label">Email</span>
            <span className="contact-card-value">{CONTACT.email}</span>
            <span className="contact-card-hint">Opens your email application</span>
          </a>
        </div>

        <p className="contact-hours">
          <Icon name="clock" size={15} aria-hidden="true" /> {CONTACT.hours}
        </p>

        <div className="contact-layout">
          <section className="contact-form-card">
            <h2>Send us a message</h2>
            <p className="contact-form-sub">
              This form prepares an email in your own email application, so your message is sent
              directly to {CONTACT.email}.
            </p>

            {sent ? (
              <div className="contact-sent" role="status">
                <Icon name="check" size={20} aria-hidden="true" />
                <p>
                  Your email application should now be open with the message prepared. If it did not
                  open, email us directly at <a href={CONTACT.emailHref}>{CONTACT.email}</a>.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSent(false)}>
                  Write another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="contact-form">
                <div className="field">
                  <label className="field-label" htmlFor="contactName">Your name (optional)</label>
                  <input
                    id="contactName"
                    className="input"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    maxLength={80}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="contactTopic">Topic</label>
                  <select
                    id="contactTopic"
                    className="input select"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  >
                    <option>General enquiry</option>
                    <option>Finding a rental</option>
                    <option>Advertising a property</option>
                    <option>Report a listing</option>
                    <option>Privacy or data request</option>
                    <option>Legal or takedown request</option>
                    <option>Technical problem</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="contactMessage">Message</label>
                  <textarea
                    id="contactMessage"
                    className="input"
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={2000}
                    placeholder="Tell us what you need help with. If you are reporting a listing, include its title and reference."
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-lg" disabled={!canSend}>
                  <Icon name="mail" size={18} aria-hidden="true" /> Prepare email
                </button>
                <p className="contact-privacy-note">
                  Please do not send passwords or financial details. See our{' '}
                  <Link to={ROUTES.PRIVACY}>Privacy Policy</Link> and{' '}
                  <Link to={ROUTES.COMPLAINTS}>Complaints and Reports</Link> pages.
                </p>
              </form>
            )}
          </section>

          <aside className="contact-side">
            <div className="contact-side-card">
              <h2>Report a listing</h2>
              <p>
                Found a suspicious, duplicated or misleading listing? Use the report action on the
                listing so we receive its reference automatically.
              </p>
              <Link to={ROUTES.EXPLORE} className="btn btn-secondary btn-sm">Browse rentals</Link>
            </div>
            <div className="contact-side-card">
              <h2>For landlords and agents</h2>
              <p>Advertise a rental property and reach renters across Uganda.</p>
              <Link to={ROUTES.POST_PROPERTY} className="btn btn-primary btn-sm">
                <Icon name="plus" size={15} aria-hidden="true" /> Post a property
              </Link>
            </div>
            <div className="contact-side-card">
              <h2>Helpful pages</h2>
              <ul className="contact-side-links">
                <li><Link to={ROUTES.SAFETY}>Housing Seeker Guidelines</Link></li>
                <li><Link to={ROUTES.ADVERTISER_POLICY}>Advertiser Policy</Link></li>
                <li><Link to={ROUTES.TERMS}>Terms and Conditions</Link></li>
                <li><Link to={ROUTES.LEGAL_NOTICES}>Legal Notices</Link></li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <LayoutShell />
    </>
  );
}
