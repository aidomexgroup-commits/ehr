import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { LayoutShell } from './LayoutShell';
import { Icon } from '@/components/Icon';
import { COMPANY, CONTACT } from '@/lib/company';
import { ROUTES } from '@/lib/config';
import './static-pages.css';

const FOCUS_POINTS = [
  'Affordable rentals for everyday Ugandans.',
  'Convenient property discovery.',
  'Clear rental prices and payment periods.',
  'Location-based search across Uganda.',
  'Direct communication with landlords and agents.',
  'Opportunities for property owners and agents to advertise.',
];

const AUDIENCE_POINTS = [
  'People looking for affordable rooms.',
  'Low-income households and individuals.',
  'Students and workers.',
  'Families looking for affordable homes.',
  'Landlords and property agents.',
  'People relocating between Ugandan towns and cities.',
  'Travellers looking for guest houses and short stays.',
  'Businesses looking for affordable commercial premises.',
];

export function AboutPage() {
  return (
    <>
      <NavBar />
      <main className="about-page container">
        <header className="about-hero">
          <div className="about-hero-copy">
            <p className="eyebrow">{COMPANY.product} · a product of {COMPANY.name}</p>
            <h1 className="about-title">About Erikot Properties</h1>
            <p className="about-lead">
              {COMPANY.product}  is a product of {COMPANY.name}, created to make finding and
              advertising rental properties across Uganda simpler, faster and more convenient.
            </p>
          </div>
          <div className="about-hero-media">
            <img
              src="/assets/Golden-Hour Hillside Settlement.png"
              alt="Hillside homes across a Ugandan settlement at golden hour"
              width={640}
              height={420}
              loading="eager"
            />
          </div>
        </header>

        <section className="about-section">
          <p>
            We focus on making affordable rental housing easier to discover, especially for people
            searching for low-budget rooms and homes. From single rooms and self-contained units to
            family houses, apartments, guest houses and commercial spaces, ERIKOT PROPERTIES brings rental
            opportunities together in one convenient platform.
          </p>
          <p>
            Our goal is to connect people with rental opportunities through accessible property
            listings, clear prices, location-based discovery and direct contact with landlords and
            agents.
          </p>
        </section>

        <section className="about-section">
          <h2>Our focus</h2>
          <ul className="check-list">
            {FOCUS_POINTS.map((point) => (
              <li key={point}>
                <Icon name="check" size={16} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="about-section">
          <h2>Who ERIKOT PROPERTIES is for</h2>
          <ul className="simple-list">
            {AUDIENCE_POINTS.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>

        <section className="about-section about-ownership">
          <Icon name="building" size={26} aria-hidden="true" />
          <div>
            <h2>Ownership</h2>
            <p>
              {COMPANY.product} is a product of {COMPANY.name}. ERIKOT PROPERTIES is a property discovery and
              communication platform: we do not own, manage or guarantee the properties advertised,
              and we do not claim that every property is verified, available or guaranteed.
            </p>
            <p className="about-contact-line">
              <a href={CONTACT.phoneTel}>{CONTACT.phoneDisplay}</a>
              <span aria-hidden="true">·</span>
              <a href={CONTACT.emailHref}>{CONTACT.email}</a>
            </p>
          </div>
        </section>

        <div className="about-cta">
          <Link to={ROUTES.EXPLORE} className="btn btn-primary btn-lg">
            <Icon name="search" size={18} aria-hidden="true" /> Explore rentals
          </Link>
          <Link to={ROUTES.CONTACT} className="btn btn-secondary btn-lg">
            <Icon name="message" size={18} aria-hidden="true" /> Contact us
          </Link>
        </div>
      </main>
      <LayoutShell />
    </>
  );
}
