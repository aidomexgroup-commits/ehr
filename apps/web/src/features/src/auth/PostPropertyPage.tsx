import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { classNames } from '@/lib/format';
import { LocationPicker } from '@/components/LocationPicker';
import { recordAcceptance } from '@/lib/legalConsent';
import type { LocationVisibility } from '@/lib/geo';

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

const TOWNS = [
  { id: 'kampala', name: 'Kampala' },
  { id: 'wakiso', name: 'Wakiso town' },
  { id: 'mukono', name: 'Mukono town' },
  { id: 'entebbe', name: 'Entebbe' },
  { id: 'jinja', name: 'Jinja town' },
  { id: 'mbarara', name: 'Mbarara' },
  { id: 'gulu', name: 'Gulu' },
  { id: 'mbale', name: 'Mbale' },
  { id: 'masaka', name: 'Masaka' },
  { id: 'fort-portal', name: 'Fort Portal' },
  { id: 'hoima', name: 'Hoima' },
  { id: 'lira', name: 'Lira' },
  { id: 'soroti', name: 'Soroti' },
  { id: 'arua', name: 'Arua' },
  { id: 'kabale', name: 'Kabale' },
  { id: 'kasese', name: 'Kasese' },
  { id: 'tororo', name: 'Tororo' },
  { id: 'iganga', name: 'Iganga' },
];

const PRICE_RANGES = [
  { label: 'Choose a range', min: null as number | null, max: null as number | null },
  { label: 'Below UGX 30,000', min: 0, max: 29999 },
  { label: 'UGX 30,000 – 49,999', min: 30000, max: 49999 },
  { label: 'UGX 50,000 – 99,999', min: 50000, max: 99999 },
  { label: 'UGX 100,000 – 199,999', min: 100000, max: 199999 },
  { label: 'UGX 200,000 – 299,999', min: 200000, max: 299999 },
  { label: 'UGX 300,000 – 499,999', min: 300000, max: 499999 },
  { label: 'UGX 500,000 – 999,999', min: 500000, max: 999999 },
  { label: 'UGX 1,000,000+', min: 1000000, max: null },
];

export function PostPropertyPage() {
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
    rentAmount: '',
    rentPeriod: 'month',
    depositAmount: '',
    bedrooms: '',
    bathrooms: '',
    furnished: false,
    selfContained: false,
    stayType: 'long_term',
    facilities: [] as string[],
    images: [] as File[],
    latitude: null as number | null,
    longitude: null as number | null,
    locationVisibility: 'approximate' as LocationVisibility,
  });

  // Publishing declarations. All five must be confirmed before a listing can
  // be submitted, and each is recorded with the document version.
  const [declarations, setDeclarations] = useState({
    authority: false,
    accuracy: false,
    rights: false,
    rules: false,
    privacy: false,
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
    if (!form.title.trim()) next.title = 'Enter a property title.';
    if (form.title.trim().length > 120) next.title = 'Title must be 120 characters or fewer.';
    if (!form.description.trim()) next.description = 'Add a description.';
    if (form.description.trim().length > 2000) next.description = 'Description must be 2000 characters or fewer.';
    if (!form.categoryId) next.categoryId = 'Choose a property type.';
    if (!form.town) next.town = 'Choose a town or city.';
    if (!form.rentAmount) next.rentAmount = 'Enter the monthly rent.';
    else if (isNaN(Number(form.rentAmount)) || Number(form.rentAmount) < 0) next.rentAmount = 'Enter a valid amount.';
    else if (Number(form.rentAmount) > 1000000000) next.rentAmount = 'Amount looks too high.';
    if (form.depositAmount && (isNaN(Number(form.depositAmount)) || Number(form.depositAmount) < 0)) next.depositAmount = 'Enter a valid deposit amount.';
    if (form.bedrooms && (isNaN(Number(form.bedrooms)) || Number(form.bedrooms) < 0)) next.bedrooms = 'Enter a valid number.';
    if (form.bathrooms && (isNaN(Number(form.bathrooms)) || Number(form.bathrooms) < 0)) next.bathrooms = 'Enter a valid number.';
    if (form.locationVisibility === 'exact' && (form.latitude == null || form.longitude == null)) {
      next.location = 'Place a pin on the map or choose a less precise public location setting.';
    }
    if (!declarations.authority || !declarations.accuracy || !declarations.rights || !declarations.rules || !declarations.privacy) {
      next.declarations = 'Please confirm all of the publishing declarations before saving.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!runValidation()) return;
    setSubmitting(true);
    try {
      const subjectRef = form.title.trim() || 'listing-draft';
      await recordAcceptance({
        documentType: 'terms',
        consentType: 'listing_declaration',
        subjectRef,
        accountOrListingRef: subjectRef,
      });
      await recordAcceptance({
        documentType: 'advertiser',
        consentType: 'listing_declaration',
        subjectRef,
        accountOrListingRef: subjectRef,
      });
      await new Promise((r) => setTimeout(r, 500));
      setSubmitted(true);
      navigate(ROUTES.DASHBOARD_LISTINGS, { replace: true });
    } catch {
      setErrors((prev) => ({ ...prev, submit: 'Unable to submit. Please try again.' }));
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
            <h1 className="success-title">Listing draft saved</h1>
            <p className="success-desc">Your property draft was saved. You can continue editing it from your dashboard, add photos and submit it for moderation when you are ready.</p>
            <div className="success-actions">
              <Link to={ROUTES.DASHBOARD_LISTINGS} className="btn btn-primary">Go to dashboard</Link>
              <button className="btn btn-secondary" onClick={() => setSubmitted(false)}>Make another listing</button>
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
          <h1 className="page-title">Post a property</h1>
          <p className="page-sub">Fill in the property details. You can save a draft and finish later.</p>
        </div>

        <form className="post-form card" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <section className="form-section">
              <h2 className="section-title">Property details</h2>
              <div className="field">
                <label className="field-label" htmlFor="title">Property title</label>
                <input id="title" className="input" type="text" placeholder="e.g. Self-contained room near town" value={form.title} onChange={(e) => update('title', e.target.value)} maxLength={120} />
                {fieldError('title') && <p className="field-error">{errors.title}</p>}
                <p className="field-hint">A clear title helps renters find your property.</p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="description">Description</label>
                <textarea id="description" className="input" placeholder="Describe the rooms, compound, access, facilities and anything a renter should know." value={form.description} onChange={(e) => update('description', e.target.value)} rows={5} maxLength={2000}></textarea>
                {fieldError('description') && <p className="field-error">{errors.description}</p>}
                <p className="field-hint">Mention water, electricity, security, parking, compound and viewing arrangements.</p>
              </div>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="categoryId">Property type</label>
                  <div className="category-picker">
                    <select id="categoryId" className="input select" value={form.categoryId} onChange={(e) => update('categoryId', e.target.value)}>
                      <option value="">Select property type…</option>
                      {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  {fieldError('categoryId') && <p className="field-error">{errors.categoryId}</p>}
                  <p className="field-hint">Choose the category that best describes the property.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="locationId">Location</label>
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
                  <p className="field-hint">Choose the district, town or locality. You can add a more specific neighbourhood in the description.</p>
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="town">Town / city</label>
                <select id="town" className="input select" value={form.town} onChange={(e) => update('town', e.target.value)}>
                  <option value="">Select a town or city…</option>
                  {TOWNS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                {fieldError('town') && <p className="field-error">{errors.town}</p>}
                <p className="field-hint">This helps renters find nearby listings.</p>
              </div>
            </section>

            <section className="form-section">
              <h2 className="section-title">Rent & pricing</h2>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="rentAmount">Rent amount (UGX)</label>
                  <input id="rentAmount" className="input" type="number" min="0" max="1000000000" placeholder="e.g. 120000" value={form.rentAmount} onChange={(e) => update('rentAmount', e.target.value)} inputMode="numeric" />
                  {fieldError('rentAmount') && <p className="field-error">{errors.rentAmount}</p>}
                  <p className="field-hint">Monthly rent by default. Use the rent period field if it is weekly, nightly or yearly.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="rentPeriod">Rent period</label>
                  <select id="rentPeriod" className="input select" value={form.rentPeriod} onChange={(e) => update('rentPeriod', e.target.value)}>
                    <option value="night">Per night</option>
                    <option value="week">Per week</option>
                    <option value="month">Per month</option>
                    <option value="year">Per year</option>
                  </select>
                  <p className="field-hint">Always show the period so renters are not confused.</p>
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="depositAmount">Security deposit (UGX, optional)</label>
                <input id="depositAmount" className="input" type="number" min="0" placeholder="e.g. 200000" value={form.depositAmount} onChange={(e) => update('depositAmount', e.target.value)} inputMode="numeric" />
                {fieldError('depositAmount') && <p className="field-error">{errors.depositAmount}</p>}
                <p className="field-hint">State the deposit clearly. Do not hide extra charges inside the advertised rent.</p>
              </div>
              <div className="price-quick">
                <p className="price-quick-label">Quick rent range</p>
                <div className="price-quick-chips">
                  {PRICE_RANGES.slice(1).map((r) => (
                    <button key={r.label} type="button" className={classNames('price-chip', form.rentAmount && r.min !== null && Number(form.rentAmount) >= r.min && (r.max == null || Number(form.rentAmount) <= r.max) && 'active')} onClick={() => { update('rentAmount', r.min?.toString() ?? ''); }}>
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="form-section">
              <h2 className="section-title">Rooms & features</h2>
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="bedrooms">Bedrooms</label>
                  <input id="bedrooms" className="input" type="number" min="0" max="20" placeholder="e.g. 1" value={form.bedrooms} onChange={(e) => update('bedrooms', e.target.value)} inputMode="numeric" />
                  {fieldError('bedrooms') && <p className="field-error">{errors.bedrooms}</p>}
                  <p className="field-hint">Leave blank if not applicable.</p>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="bathrooms">Bathrooms</label>
                  <input id="bathrooms" className="input" type="number" min="0" max="20" placeholder="e.g. 1" value={form.bathrooms} onChange={(e) => update('bathrooms', e.target.value)} inputMode="numeric" />
                  {fieldError('bathrooms') && <p className="field-error">{errors.bathrooms}</p>}
                  <p className="field-hint">Leave blank if not applicable.</p>
                </div>
              </div>
              <div className="field-row">
                <label className="chip-toggle">
                  <input type="checkbox" checked={form.furnished} onChange={(e) => update('furnished', e.target.checked)} />
                  <span className="chip-toggle-label">Furnished</span>
                </label>
                <label className="chip-toggle">
                  <input type="checkbox" checked={form.selfContained} onChange={(e) => update('selfContained', e.target.checked)} />
                  <span className="chip-toggle-label">Self-contained</span>
                </label>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="stayType">Stay type</label>
                <select id="stayType" className="input select" value={form.stayType} onChange={(e) => update('stayType', e.target.value)}>
                  <option value="long_term">Long term</option>
                  <option value="short_term">Short term</option>
                  <option value="both">Both</option>
                </select>
                <p className="field-hint">Short-stay listings may need nightly rate and check-in/out details later.</p>
              </div>
              <fieldset className="field">
                <legend className="field-label">Facilities & features</legend>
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
            </section>

            <section className="form-section">
              <h2 className="section-title">Property location on the map</h2>
              <p className="field-hint">
                Place a pin so renters can find the property on the map. You choose how much of the
                location is public. Listings without a pin remain discoverable through search.
              </p>
              <LocationPicker
                value={
                  form.latitude != null && form.longitude != null
                    ? { lat: form.latitude, lng: form.longitude }
                    : null
                }
                onChange={(next) => {
                  update('latitude', next ? next.lat : null);
                  update('longitude', next ? next.lng : null);
                }}
                visibility={form.locationVisibility}
                onVisibilityChange={(next) => update('locationVisibility', next)}
                townLabel={form.town}
              />
              {fieldError('location') && <p className="field-error">{errors.location}</p>}
            </section>

            <section className="form-section">
              <h2 className="section-title">Publishing declarations</h2>
              <p className="field-hint">
                You must confirm each statement before saving the listing. Your confirmations are
                recorded with the document version and timestamp.
              </p>
              <div className="declarations">
                <label className="declaration-item">
                  <input type="checkbox" checked={declarations.authority} onChange={(e) => setDeclarations((d) => ({ ...d, authority: e.target.checked }))} />
                  <span>I am authorised to advertise this property, as the owner or with the owner's permission.</span>
                </label>
                <label className="declaration-item">
                  <input type="checkbox" checked={declarations.accuracy} onChange={(e) => setDeclarations((d) => ({ ...d, accuracy: e.target.checked }))} />
                  <span>The property details and prices are accurate to the best of my knowledge, including the rent period and any deposit or fees.</span>
                </label>
                <label className="declaration-item">
                  <input type="checkbox" checked={declarations.rights} onChange={(e) => setDeclarations((d) => ({ ...d, rights: e.target.checked }))} />
                  <span>I own or have permission to use the photographs and other content I upload.</span>
                </label>
                <label className="declaration-item">
                  <input type="checkbox" checked={declarations.rules} onChange={(e) => setDeclarations((d) => ({ ...d, rules: e.target.checked }))} />
                  <span>I understand and will follow the listing and moderation rules, including the{' '}<Link to={ROUTES.ADVERTISER_POLICY} target="_blank" rel="noopener noreferrer">Landlord and Advertiser Policy</Link>.</span>
                </label>
                <label className="declaration-item">
                  <input type="checkbox" checked={declarations.privacy} onChange={(e) => setDeclarations((d) => ({ ...d, privacy: e.target.checked }))} />
                  <span>I have selected an appropriate public location privacy setting and have not published anyone's private address without authorisation.</span>
                </label>
              </div>
              {errors.declarations && <p className="field-error" role="alert">{errors.declarations}</p>}
            </section>

            <section className="form-section">
              <h2 className="section-title">Photos & video</h2>
              <p className="field-hint">Add clear photos and, if possible, a short video walkthrough. Videos help renters inspect the property remotely.</p>
              <div className="media-zone">
                <div className="media-placeholder">
                  <Icon name="image" size={32} aria-hidden="true" />
                  <p>Drag photos or videos here, or</p>
                  <label className="btn btn-primary btn-sm">
                    <Icon name="plus" size={16} aria-hidden="true" /> Choose files
                    <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm" multiple onChange={(e) => { const files = Array.from(e.target.files ?? []); update('images', [...form.images, ...files]); }} />
                  </label>
                </div>
                {form.images.length > 0 && (
                  <div className="media-preview">
                    {form.images.map((file, i) => (
                      <div key={i} className="media-thumb">
                        <img src={URL.createObjectURL(file)} alt={`Selected ${file.type.startsWith('video') ? 'video' : 'photo'}`} className="thumb-img" />
                        <button type="button" className="media-remove" onClick={() => update('images', form.images.filter((_, j) => j !== i))} aria-label="Remove"><Icon name="x" size={14} aria-hidden="true" /></button>
                        {file.type.startsWith('video') && <span className="media-badge">Video</span>}
                      </div>
                    ))}
                    {form.images.length < 8 && (
                      <label className="media-add">
                        <Icon name="plus" size={20} aria-hidden="true" />
                        <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm" multiple onChange={(e) => { const files = Array.from(e.target.files ?? []); update('images', [...form.images, ...files]); }} />
                      </label>
                    )}
                  </div>
                )}
                <p className="field-hint">Up to 8 items. Images are optimized automatically. Avoid sending unnecessarily large files.</p>
              </div>
            </section>
          </div>

          <div className="form-footer">
            <div className="form-status">
              {errors.submit && <p className="field-error" role="alert">{errors.submit}</p>}
              <p className="form-notice">
                <Icon name="shield" size={14} aria-hidden="true" />
                Listings are reviewed before they become public. You can edit this listing later and change availability from your dashboard.
              </p>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => navigate(ROUTES.POST, { replace: true })}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                {submitting ? 'Saving…' : 'Save draft'}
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
        .chip-toggle {
          display: inline-flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-pill);
          background: white;
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease;
          font-size: 0.9rem;
          font-weight: 500;
          color: var(--color-ink);
        }
        .chip-toggle:hover {
          border-color: var(--color-primary);
        }
        .chip-toggle input {
          accent-color: var(--color-primary);
        }
        .chip-toggle input:checked + .chip-toggle-label {
          color: var(--color-primary-dark);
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
        .media-zone {
          border: 1px dashed var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
          margin-top: var(--space-2);
        }
        .media-placeholder {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-2);
          color: var(--color-muted);
          text-align: center;
        }
        .media-placeholder p {
          margin: 0;
          font-size: 0.85rem;
        }
        .media-zone label input {
          position: absolute;
          opacity: 0;
          pointer-events: none;
          width: 0.1px;
          height: 0.1px;
        }
        .media-preview {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          margin-top: var(--space-3);
        }
        .media-thumb {
          position: relative;
          width: 100px;
          height: 100px;
          border-radius: var(--radius);
          overflow: hidden;
          background: var(--color-bg);
        }
        .thumb-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          background: var(--color-bg);
        }
        .media-remove {
          position: absolute;
          top: 4px;
          right: 4px;
          width: 22px;
          height: 22px;
          background: rgba(0,0,0,0.6);
          color: white;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
        }
        .media-badge {
          position: absolute;
          bottom: 4px;
          left: 4px;
          background: var(--color-primary);
          color: white;
          font-size: 0.65rem;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: var(--radius-pill);
        }
        .media-add {
          width: 100px;
          height: 100px;
          border: 2px dashed var(--color-border);
          border-radius: var(--radius);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-muted);
          cursor: pointer;
          background: transparent;
        }
        .media-add:hover {
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
        .media-add input {
          position: absolute;
          opacity: 0;
          pointer-events: none;
          width: 0.1px;
          height: 0.1px;
        }
        .declarations {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
          margin-top: var(--space-3);
        }
        .declaration-item {
          display: flex;
          align-items: flex-start;
          gap: var(--space-2);
          padding: var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          background: white;
          font-size: 0.83rem;
          line-height: 1.55;
          cursor: pointer;
        }
        .declaration-item input {
          accent-color: var(--color-primary);
          margin-top: 2px;
          flex: 0 0 auto;
        }
        .declaration-item a {
          color: var(--color-primary-dark);
          font-weight: 600;
          text-decoration: underline;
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
          max-width: 380px;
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
