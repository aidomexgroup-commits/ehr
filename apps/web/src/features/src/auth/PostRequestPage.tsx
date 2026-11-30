import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { classNames } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const CATEGORIES = [
  { id: 'single-room', name: 'Single room' },
  { id: 'double-room', name: 'Double room' },
  { id: 'shared-accommodation', name: 'Shared accommodation' },
  { id: 'self-contained', name: 'Self-contained room' },
  { id: 'bedsitter', name: 'Bedsitter' },
  { id: 'studio', name: 'Studio apartment' },
  { id: 'one-bedroom', name: 'One-bedroom house' },
  { id: 'two-bedroom', name: 'Two-bedroom house' },
  { id: 'three-bedroom', name: 'Three-bedroom house' },
  { id: 'family-home', name: 'Family home' },
  { id: 'apartment', name: 'Apartment' },
  { id: 'bungalow', name: 'Bungalow' },
  { id: 'maisonette', name: 'Maisonette' },
  { id: 'villa', name: 'Villa' },
  { id: 'maison', name: 'Mansion' },
  { id: 'serviced-apartment', name: 'Serviced apartment' },
  { id: 'guest-house', name: 'Guest house' },
  { id: 'airbnb', name: 'Airbnb / short-stay' },
  { id: 'shop', name: 'Shop' },
  { id: 'retail', name: 'Retail space' },
  { id: 'office', name: 'Office' },
  { id: 'commercial', name: 'Commercial building' },
  { id: 'warehouse', name: 'Warehouse' },
  { id: 'workshop', name: 'Workshop' },
  { id: 'restaurant', name: 'Restaurant' },
  { id: 'hotel', name: 'Hotel' },
  { id: 'hostel', name: 'Hostel' },
  { id: 'business-premises', name: 'Business premises' },
];

const PRICE_RANGES = [
  { label: 'Any budget', min: null as number | null, max: null as number | null },
  { label: 'Below UGX 30,000', min: 0, max: 29999 },
  { label: 'UGX 30,000 – 49,999', min: 30000, max: 49999 },
  { label: 'UGX 50,000 – 99,999', min: 50000, max: 99999 },
  { label: 'UGX 100,000 – 199,999', min: 100000, max: 199999 },
  { label: 'UGX 200,000 – 299,999', min: 200000, max: 299999 },
  { label: 'UGX 300,000 – 499,999', min: 300000, max: 499999 },
  { label: 'UGX 500,000 – 999,999', min: 500000, max: 999999 },
  { label: 'UGX 1,000,000+', min: 1000000, max: null as number | null },
];

const BEDROOM_OPTIONS = [
  { label: 'No preference', value: null as number | null },
  { label: 'Studio / bedsitter', value: 0 },
  { label: '1 bedroom', value: 1 },
  { label: '2 bedrooms', value: 2 },
  { label: '3 bedrooms', value: 3 },
  { label: '4+ bedrooms', value: 4 },
];

export function PostRequestPage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    title: '',
    description: '',
    categoryId: '',
    locationId: '',
    town: '',
    budgetMin: '',
    budgetMax: '',
    rentPeriod: 'month',
    minimumBedrooms: '',
    facilities: [] as string[],
    expectedMoveDate: '',
    additionalRequirements: '',
  });

  function update(field: string, value: unknown) {
    setForm((f) => ({ ...f, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: '' }));
  }

  function fieldError(field: string): string | null {
    return errors[field] ?? null;
  }

  function toggleFacility(facilityId: string, on: boolean) {
    setForm((f) => {
      const next = on ? [...f.facilities, facilityId] : f.facilities.filter((id) => id !== facilityId);
      return { ...f, facilities: next };
    });
  }

  function runValidation(): boolean {
    const next: Record<string, string> = {};
    if (!form.title.trim()) next.title = 'Give your request a title.';
    if (form.title.trim().length > 120) next.title = 'Title must be 120 characters or fewer.';
    if (!form.description.trim()) next.description = 'Tell landlords and agents what you need.';
    if (form.description.trim().length > 2000) next.description = 'Description must be 2000 characters or fewer.';
    if (!form.categoryId) next.categoryId = 'Choose the type of property you want.';
    if (!form.town) next.town = 'Choose a preferred town or city.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!runValidation()) return;
    setSubmitting(true);
    try {
      await new Promise((r) => setTimeout(r, 800));
      setSubmitted(true);
      navigate(ROUTES.HOUSING_REQUESTS, { replace: true });
    } catch {
      setErrors((prev) => ({ ...prev, submit: 'Unable to post your request. Please try again.' }));
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <>
        <NavBar showPostButton={true} />
        <main className="post-success container">
          <div className="success-card card">
            <div className="success-icon"><Icon name="check" size={40} aria-hidden="true" /></div>
            <h1 className="success-title">Housing request posted</h1>
            <p className="success-desc">Your housing request is now visible to landlords and agents. They can see matching properties and reach out to you. You can view and manage your request from your dashboard.</p>
            <div className="success-actions">
              <Link to={ROUTES.HOUSING_REQUESTS} className="btn btn-primary">View requests</Link>
              <button className="btn btn-secondary" onClick={() => setSubmitted(false)}>Make another request</button>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <NavBar showPostButton={true} />
      <div className="post-shell container">
        <div className="post-header">
          <Link to={ROUTES.POST} className="back-link"><Icon name="chevronLeft" size={16} aria-hidden="true" /> Back to post</Link>
          <h1 className="page-title">Post a housing request</h1>
          <p className="page-sub">Tell landlords and agents what accommodation you are looking for. Matching properties can be suggested to you.</p>
        </div>

        <form className="post-form card" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <section className="form-section">
              <h2 className="section-title">Request details</h2>
              <div className="field">
                <label className="field-label" htmlFor="title">Request title</label>
                <input id="title" className="input" type="text" placeholder="e.g. Looking for a single room around Kireka" value={form.title} onChange={(e) => update('title', e.target.value)} maxLength={120} />
                {fieldError('title') && <p className="field-error">{errors.title}</p>}
                <p className="field-hint">A clear title helps landlords understand what you need quickly.</p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="description">What you are looking for</label>
                <textarea id="description" className="input" placeholder="Describe your budget, preferred location, property type, rooms, must-have facilities, move date and any other requirements." value={form.description} onChange={(e) => update('description', e.target.value)} rows={5} maxLength={2000}></textarea>
                {fieldError('description') && <p className="field-error">{errors.description}</p>}
                <p className="field-hint">Include budget, location, rooms, facilities and when you want to move.</p>
              </div>
            </section>

            <section className="form-section">
              <h2 className="section-title">Property & location</h2>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="categoryId">Property type</label>
                  <div className="category-picker">
                    <select id="categoryId" className="input select" value={form.categoryId} onChange={(e) => update('categoryId', e.target.value)}>
                      <option value="">What type of property…</option>
                      {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  {fieldError('categoryId') && <p className="field-error">{errors.categoryId}</p>}
                  <p className="field-hint">Choose the property type that best matches what you want.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="locationId">Preferred location</label>
                  <select id="locationId" className="input select" value={form.locationId} onChange={(e) => update('locationId', e.target.value)}>
                    <option value="">Select a district…</option>
                    <option value="kampala-district">Kampala District</option>
                    <option value="wakiso-district">Wakiso District</option>
                    <option value="mukono-district">Mukono District</option>
                    <option value="entebbe-district">Entebbe</option>
                    <option value="jinja-district">Jinja District</option>
                    <option value="mbarara-district">Mbarara District</option>
                    <option value="gulu-district">Gulu District</option>
                    <option value="mbale-district">Mbale District</option>
                    <option value="masaka-district">Masaka District</option>
                    <option value="fort-portal-district">Fort Portal</option>
                    <option value="hoima-district">Hoima</option>
                    <option value="lira-district">Lira District</option>
                    <option value="soroti-district">Soroti District</option>
                    <option value="arua-district">Arua District</option>
                    <option value="kabale-district">Kabale District</option>
                    <option value="kasese-district">Kasese District</option>
                    <option value="tororo-district">Tororo District</option>
                    <option value="iganga-district">Iganga District</option>
                  </select>
                  <p className="field-hint">Optional, but it helps matching.</p>
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="town">Preferred town / city</label>
                <select id="town" className="input select" value={form.town} onChange={(e) => update('town', e.target.value)}>
                  <option value="">Select a town or city…</option>
                  {UGANDA_TOP_TOWNS.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
                </select>
                {fieldError('town') && <p className="field-error">{errors.town}</p>}
                <p className="field-hint">This helps matching properties appear near where you want to live.</p>
              </div>
            </section>

            <section className="form-section">
              <h2 className="section-title">Budget & rooms</h2>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="budgetMin">Budget (minimum, UGX)</label>
                  <input id="budgetMin" className="input" type="number" min="0" placeholder="e.g. 40000" value={form.budgetMin} onChange={(e) => update('budgetMin', e.target.value)} inputMode="numeric" />
                  <p className="field-hint">Eg UGX 40,000 per month. Leave blank if you want any budget.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="budgetMax">Budget (maximum, UGX)</label>
                  <input id="budgetMax" className="input" type="number" min="0" placeholder="e.g. 60000" value={form.budgetMax} onChange={(e) => update('budgetMax', e.target.value)} inputMode="numeric" />
                  <p className="field-hint">Optional. Helps matching suggest affordable properties.</p>
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rentPeriod">Rent period</label>
                <select id="rentPeriod" className="input select" value={form.rentPeriod} onChange={(e) => update('rentPeriod', e.target.value)}>
                  <option value="month">Per month</option>
                  <option value="week">Per week</option>
                  <option value="night">Per night</option>
                  <option value="year">Per year</option>
                </select>
                <p className="field-hint">Match the period to how you expect to pay.</p>
              </div>
              <div className="price-quick">
                <p className="price-quick-label">Quick budget range</p>
                <div className="price-quick-chips">
                  {PRICE_RANGES.map((r) => (
                    <button key={r.label} type="button" className={classNames('price-chip', r.min === form.budgetMin && r.max === null && 'active', r.min === form.budgetMin && r.max === form.budgetMax && 'active')} onClick={() => { update('budgetMin', r.min?.toString() ?? ''); update('budgetMax', r.max == null ? '' : String(r.max)); }}>
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="minimumBedrooms">Minimum bedrooms</label>
                <select id="minimumBedrooms" className="input select" value={form.minimumBedrooms} onChange={(e) => update('minimumBedrooms', e.target.value)}>
                  <option value="">No preference</option>
                  {BEDROOM_OPTIONS.filter((o) => o.value != null).map((o) => (
                    <option key={String(o.value)} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <p className="field-hint">Optional. Helps matching suggest properties with the right number of rooms.</p>
              </div>
            </section>

            <section className="form-section">
              <h2 className="section-title">Must-have features</h2>
              <fieldset className="field">
                <legend className="field-label">Facilities & features you need</legend>
                <div className="facility-grid">
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('water')} onChange={(e) => toggleFacility('water', e.target.checked)} /><span>Water</span></label>
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('electricity')} onChange={(e) => toggleFacility('electricity', e.target.checked)} /><span>Electricity</span></label>
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('security')} onChange={(e) => toggleFacility('security', e.target.checked)} /><span>Security</span></label>
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('parking')} onChange={(e) => toggleFacility('parking', e.target.checked)} /><span>Parking</span></label>
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('compound')} onChange={(e) => toggleFacility('compound', e.target.checked)} /><span>Compound</span></label>
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('accessibility')} onChange={(e) => toggleFacility('accessibility', e.target.checked)} /><span>Accessibility</span></label>
                  <label className="facility-option"><input type="checkbox" checked={form.facilities.includes('short-stay')} onChange={(e) => toggleFacility('short-stay', e.target.checked)} /><span>Short-stay available</span></label>
                </div>
              </fieldset>
              <div className="field">
                <label className="field-label" htmlFor="expectedMoveDate">Expected move date</label>
                <input id="expectedMoveDate" className="input" type="date" value={form.expectedMoveDate} onChange={(e) => update('expectedMoveDate', e.target.value)} />
                <p className="field-hint">Optional. Landlords can see when you are likely to move.</p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="additionalRequirements">Additional requirements</label>
                <textarea id="additionalRequirements" className="input" placeholder="Any other needs, preferences or constraints." value={form.additionalRequirements} onChange={(e) => update('additionalRequirements', e.target.value)} rows={3} maxLength={1000}></textarea>
                <p className="field-hint">Optional. Keep it short and specific.</p>
              </div>
            </section>
          </div>

          <div className="form-footer">
            <div className="form-status">
              {errors.submit && <p className="field-error" role="alert">{errors.submit}</p>}
              <p className="form-notice">
                <Icon name="shield" size={14} aria-hidden="true" />
                Your housing request is public to landlords and agents with matching properties. You can edit or remove it later.
              </p>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => navigate(ROUTES.POST, { replace: true })}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                {submitting ? 'Posting…' : 'Post request'}
              </button>
            </div>
          </div>
        </form>
      </div>
      <style>{`
        .post-shell {
          padding-top: var(--space-6);
          padding-bottom: var(--space-16);
          max-width: 900px;
        }
        .post-header {
          margin-bottom: var(--space-5);
        }
        .back-link {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: var(--color-muted);
          font-size: 0.875rem;
          margin-bottom: var(--space-3);
        }
        .back-link:hover {
          color: var(--color-primary-dark);
          text-decoration: underline;
        }
        .page-title {
          font-size: clamp(1.6rem, 3vw, 2rem);
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
        }
        .post-form {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-6);
          display: flex;
          flex-direction: column;
          gap: var(--space-6);
          box-shadow: var(--shadow-sm);
        }
        .form-grid {
          display: flex;
          flex-direction: column;
          gap: var(--space-6);
        }
        .form-section {
          border-top: 1px solid var(--color-border);
          padding-top: var(--space-5);
        }
        .form-section:first-of-type {
          border-top: none;
          padding-top: 0;
        }
        .section-title {
          font-size: 1.05rem;
          margin-bottom: var(--space-4);
        }
        .field {
          margin-bottom: var(--space-4);
        }
        .field:last-child {
          margin-bottom: 0;
        }
        .field-row {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
        }
        @media (min-width: 560px) {
          .field-row {
            grid-template-columns: 1fr 1fr;
          }
        }
        .field-label {
          display: block;
          font-weight: 600;
          font-size: 0.95rem;
          margin-bottom: var(--space-2);
        }
        .field-hint {
          font-size: 0.8rem;
          color: var(--color-muted);
          margin-top: var(--space-2);
        }
        .category-picker select {
          appearance: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%235c6b65' stroke-width='1.75'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 10px center;
          padding-right: 32px;
          cursor: pointer;
        }
        .facility-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
          gap: var(--space-2);
        }
        .facility-option {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          background: white;
          font-size: 0.85rem;
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease;
        }
        .facility-option:hover {
          border-color: var(--color-primary);
          background: rgba(11,110,79,0.04);
        }
        .facility-option input {
          accent-color: var(--color-primary);
        }
        .facility-option input:checked + span {
          color: var(--color-primary-dark);
          font-weight: 500;
        }
        .price-quick {
          margin-top: var(--space-2);
        }
        .price-quick-label {
          font-size: 0.78rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--color-muted);
          font-weight: 700;
          margin-bottom: var(--space-2);
        }
        .price-quick-chips {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
        }
        .price-chip {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-pill);
          padding: 5px 10px;
          font-size: 0.78rem;
          font-weight: 500;
          color: var(--color-ink);
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
        }
        .price-chip:hover {
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
        .price-chip.active {
          background: var(--color-primary);
          color: white;
          border-color: var(--color-primary);
        }
        .form-footer {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: var(--space-4);
          padding-top: var(--space-4);
          border-top: 1px solid var(--color-border);
        }
        .form-notice {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          color: var(--color-muted);
        }
        .form-actions {
          display: flex;
          gap: var(--space-2);
          flex-wrap: wrap;
        }
        .form-status {
          flex: 1;
        }
        .post-success {
          padding-top: var(--space-12);
          padding-bottom: var(--space-16);
        }
        .success-card {
          max-width: 520px;
          margin: 0 auto;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-4);
          padding: var(--space-8);
        }
        .success-icon {
          width: 64px;
          height: 64px;
          background: rgba(11,110,79,0.12);
          color: var(--color-primary-dark);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .success-title {
          font-size: 1.5rem;
        }
        .success-desc {
          color: var(--color-muted);
          max-width: 420px;
        }
        .success-actions {
          display: flex;
          gap: var(--space-2);
          flex-wrap: wrap;
          justify-content: center;
          margin-top: var(--space-2);
        }
      `}</style>
    </>
  );
}
