import { Link, useNavigate } from 'react-router-dom';
import { useState, useCallback, useMemo } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { classNames } from '@/lib/format';

const EXISTING_LISTING = {
  id: 'l-3',
  title: 'Two-bedroom house near Bwaise',
  slug: 'two-bedroom-bwaise',
  description: 'A two-bedroom house with a sitting room, store and compound. Close to a road with easy access.',
  typeId: 'two-bedroom',
  townId: 'Kampala',
  locationId: 'Bwaise',
  rentAmount: '',
  rentPeriod: 'month',
  depositAmount: '',
  bedrooms: '2',
  bathrooms: '1',
  furnished: true,
  selfContained: false,
  facilities: ['water', 'electricity', 'security', 'parking', 'compound'],
  notes: '',
  images: ['Golden-Hour Row Houses.png'],
  videos: [],
  shortStay: false,
  contactPhone: '+256772123456',
  contactWhatsapp: true,
  contactEmail: 'landlord@example.com',
  status: 'pending' as const,
  createdAt: 'Oct 5',
  updatedAt: 'Oct 5',
  views: 87,
};

const TYPES = [
  'Single room',
  'Double room',
  'Shared accommodation',
  'Self-contained room',
  'Bedsitter',
  'Studio apartment',
  'One-bedroom house',
  'Two-bedroom house',
  'Three-bedroom house',
  'Family home',
  'Apartment',
  'Bungalow',
  'Maisonette',
  'Villa',
  'Mansion',
  'Serviced apartment',
  'Guest house',
  'Airbnb / short-stay',
  'Shop',
  'Retail space',
  'Office',
  'Commercial building',
  'Warehouse',
  'Workshop',
  'Restaurant',
  'Hotel',
  'Hostel',
  'Business premises',
];

const TOWNS = [
  'Kampala',
  'Wakiso',
  'Mukono',
  'Entebbe',
  'Jinja',
  'Mbarara',
  'Gulu',
  'Mbale',
  'Masaka',
  'Fort Portal',
  'Hoima',
  'Lira',
  'Soroti',
  'Arua',
  'Kabale',
  'Kasese',
  'Tororo',
  'Iganga',
];

const RENT_PERIODS = [
  { value: 'night', label: 'Per night' },
  { value: 'week', label: 'Per week' },
  { value: 'month', label: 'Per month' },
  { value: 'year', label: 'Per year' },
];

const FACILITIES = ['Water', 'Electricity', 'Security', 'Parking', 'Compound', 'Accessibility', 'Short-stay available'];

const RENT_OPTIONS = [
  { label: 'Below UGX 30,000', min: 0, max: 29999 },
  { label: 'UGX 30,000 – 49,999', min: 30000, max: 49999 },
  { label: 'UGX 50,000 – 99,999', min: 50000, max: 99999 },
  { label: 'UGX 100,000 – 199,999', min: 100000, max: 199999 },
  { label: 'UGX 200,000 – 299,999', min: 200000, max: 299999 },
  { label: 'UGX 300,000 – 499,999', min: 300000, max: 499999 },
  { label: 'UGX 500,000 – 999,999', min: 500000, max: 999999 },
  { label: 'UGX 1,000,000+', min: 1000000, max: null as number | null },
];

export function DashboardListingEditPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState(EXISTING_LISTING);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [changed, setChanged] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const update = useCallback((key: keyof typeof form, value: unknown) => {
    const prev = form[key];
    setForm((f) => ({ ...f, [key]: value }));
    if (prev !== value) setChanged(true);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  }, [form, errors]);

  const toggleFacility = useCallback((f) => {
    setForm((x) => ({ ...x, facilities: x.facilities.includes(f) ? x.facilities.filter((y) => y !== f) : [...x.facilities, f] }));
    setChanged(true);
  }, []);

  const toggleImage = useCallback((i: number) => {
    setForm((x) => ({ ...x, images: x.images.filter((_, j) => j !== i) }));
    setChanged(true);
  }, []);

  const toggleVideo = useCallback((i: number) => {
    setForm((x) => ({ ...x, videos: x.videos.filter((_, j) => j !== i) }));
    setChanged(true);
  }, []);

  const addImage = useCallback(() => {
    const url = URL.createObjectURL(new File([''], 'sample.png', { type: 'image/png' }));
    setForm((x) => ({ ...x, images: [...x.images, url] }));
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setChanged(true);
  }, []);

  const addVideo = useCallback(() => {
    const url = URL.createObjectURL(new File([''], 'sample.mp4', { type: 'video/mp4' }));
    setForm((x) => ({ ...x, videos: [...x.videos, url] }));
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setChanged(true);
  }, []);

  const removeImage = useCallback((i: number) => {
    setForm((x) => ({ ...x, images: x.images.filter((_, j) => j !== i) }));
    setChanged(true);
  }, []);

  const removeVideo = useCallback((i: number) => {
    setForm((x) => ({ ...x, videos: x.videos.filter((_, j) => j !== i) }));
    setChanged(true);
  }, []);

  const validate = useCallback((): boolean => {
    const next: Record<string, string> = {};
    if (!form.title?.trim()) next.title = 'Add a title.';
    if (form.title && form.title.length > 120) next.title = 'Title must be 120 characters or fewer.';
    if (!form.description?.trim()) next.description = 'Add a description.';
    if (form.description && form.description.length > 2000) next.description = 'Description must be 2000 characters or fewer.';
    if (!form.typeId) next.typeId = 'Choose a property type.';
    if (!form.townId) next.townId = 'Choose a town or city.';
    if (form.rentAmount && (Number(form.rentAmount) < 0 || Number(form.rentAmount) > 1000000000)) next.rentAmount = 'Rent amount must be between 0 and 1,000,000,000.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [form]);

  const handleSubmit = useCallback(async (submitForReview: boolean = false) => {
    if (!validate()) return;
    setSaving(true);
    try {
      await new Promise((r) => setTimeout(r, 800));
      if (submitForReview) {
        setSubmitted(true);
        setSaved(false);
        setChanged(false);
      } else {
        setSaved(true);
        setTimeout(() => setSaved(false), 2200);
        setChanged(false);
      }
    } catch {
      setErrors((prev) => ({ ...prev, submit: 'Save failed. Please try again.' }));
    } finally {
      setSaving(false);
    }
  }, [validate]);

  if (submitted) {
    return (
      <>
        <NavBar />
        <main className="dashboard-shell container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.DASHBOARD_LISTINGS}>Listings</Link>
            <span aria-hidden="true">›</span>
            <span>Edited listing submitted</span>
          </nav>
          <div className="success-card card" data-what="success">
            <div className="success-icon"><Icon name="check" size={40} aria-hidden="true" /></div>
            <h1 className="success-title">Listing submitted</h1>
            <p className="success-desc">Your changes have been sent for review. You can continue editing the listing while it is pending.</p>
            <div className="success-actions">
              <Link to={ROUTES.DASHBOARD_LISTINGS} className="btn btn-primary"><Icon name="home" size={16} aria-hidden="true" /> Back to listings</Link>
              <Link to={ROUTES.DASHBOARD_LISTING_EDIT} className="btn btn-secondary"><Icon name="pencil" size={16} aria-hidden="true" /> Continue editing</Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const renderMedia = () => (
    <div className="media-zone" data-what="zone">
      <div className="media-empty" data-what="empty" style={{ display: form.images.length + form.videos.length === 0 ? '' : 'none' }}>
        <span className="empty-icon"><Icon name="image" size={32} aria-hidden="true" /></span>
        <p className="empty-text">This listing has no photos or videos yet.</p>
        <div className="empty-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={addImage} data-what="action"><Icon name="plus" size={14} aria-hidden="true" /> Add photo</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={addVideo} data-what="action"><Icon name="video" size={14} aria-hidden="true" /> Add video</button>
        </div>
      </div>

      {form.images.length > 0 && (
        <div className="media-grid" data-what="images">
          {form.images.map((src, i) => (
            <div key={i} className="media-thumb" data-what="thumb">
              <img src={src} alt={`Photo ${i + 1}`} className="thumb-img" data-what="img" />
              {form.images.length > 1 && (
                <div className="thumb-overlay" data-what="overlay">
                  <button type="button" className="thumb-remove" onClick={() => removeImage(i)} data-what="remove" aria-label="Remove this photo"><Icon name="x" size={14} aria-hidden="true" /></button>
                  <span className="thumb-badge main">Main</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {form.videos.length > 0 && (
        <div className="media-grid" data-what="videos">
          {form.videos.map((src, i) => (
            <div key={i} className="media-thumb video-thumb" data-what="thumb">
              <div className="video-thumb-inner" data-what="inner">
                <Icon name="play" size={32} aria-hidden="true" />
                <span className="video-label">Video {i + 1}</span>
              </div>
              <div className="thumb-overlay" data-what="overlay">
                <button type="button" className="thumb-remove" onClick={() => removeVideo(i)} data-what="remove" aria-label="Remove this video"><Icon name="x" size={14} aria-hidden="true" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="media-hint" data-what="hint">Up to 8 photos and 1 video. Keep videos short and clear.</p>
    </div>
  );

  return (
    <>
      <NavBar />
      <main className="dashboard-shell container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to={ROUTES.DASHBOARD_LISTINGS}>Listings</Link>
          <span aria-hidden="true">›</span>
          <span>Edit: {form.title}</span>
        </nav>

        <div className="editor-header" data-what="header">
          <div className="header-left">
            <h1 className="page-title">Edit listing</h1>
            <p className="page-sub">Update the details of this property and choose how to publish it.</p>
          </div>
          <div className="header-actions" data-what="actions">
            <span className={classNames('save-state', saved ? 'saved' : '')} data-what="state">{saved ? 'Saved' : ''}</span>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              data-what="save"
            >
              {saving ? 'Saving…' : 'Save draft'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving || !form.title || !form.description || !form.typeId || !form.townId}
              onClick={() => handleSubmit(true)}
              data-what="submit"
            >
              {saving ? 'Submitting…' : 'Submit for review'}
            </button>
          </div>
        </div>

        {errors.submit && <div className="global-error" data-what="error">{errors.submit}</div>}

        <div className="editor-grid" data-what="grid">
          <section className="card" data-section="basics" data-what="section">
            <div className="section-head" data-what="head">
              <h2 className="section-title">Basics</h2>
              <span className="section-step" data-what="step">Basics</span>
            </div>
            <p className="section-desc" data-what="desc">Describe what kind of property this is and where it is.</p>

            <div className="field-row" data-what="row">
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="title">Title</label>
                <input
                  id="title"
                  className="input"
                  type="text"
                  placeholder="e.g. Self-contained close to town"
                  value={form.title ?? ''}
                  onChange={(e) => update('title', e.target.value)}
                  maxLength={120}
                  data-what="input"
                />
                {errors.title && <p className="field-error" data-what="error">{errors.title}</p>}
                <span className="field-hint" data-what="hint">{120 - (form.title?.length ?? 0)} characters left.</span>
              </div>
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="typeId">Property type</label>
                <select
                  id="typeId"
                  className="input select"
                  value={form.typeId ?? ''}
                  onChange={(e) => update('typeId', e.target.value)}
                  data-what="input"
                >
                  <option value="">Choose a type…</option>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {errors.typeId && <p className="field-error" data-what="error">{errors.typeId}</p>}
              </div>
            </div>

            <div className="field" data-what="field">
              <label className="field-label" htmlFor="description">Description</label>
              <textarea
                id="description"
                className="input"
                rows={5}
                placeholder="Describe the property, rooms, compound, access and anything a renter should know."
                value={form.description ?? ''}
                onChange={(e) => update('description', e.target.value)}
                maxLength={2000}
                data-what="input"
              ></textarea>
              {errors.description && <p className="field-error" data-what="error">{errors.description}</p>}
              <span className="field-hint" data-what="hint">{2000 - (form.description?.length ?? 0)} characters left.</span>
            </div>

            <div className="field-row" data-what="row">
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="townId">Town or city</label>
                <select
                  id="townId"
                  className="input select"
                  value={form.townId ?? ''}
                  onChange={(e) => update('townId', e.target.value)}
                  data-what="input"
                >
                  <option value="">Choose a town…</option>
                  {TOWNS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {errors.townId && <p className="field-error" data-what="error">{errors.townId}</p>}
              </div>
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="locationId">Location</label>
                <input
                  id="locationId"
                  className="input"
                  type="text"
                  placeholder="e.g. Bwaise, Kireka, Nansana"
                  value={form.locationId ?? ''}
                  onChange={(e) => update('locationId', e.target.value)}
                  maxLength={80}
                  data-what="input"
                />
                <span className="field-hint" data-what="hint">A specific area, street or landmark.</span>
              </div>
            </div>
          </section>

          <section className="card" data-section="pricing" data-what="section">
            <div className="section-head" data-what="head">
              <h2 className="section-title">Pricing</h2>
              <span className="section-step" data-what="step">Price</span>
            </div>
            <p className="section-desc" data-what="desc">Set the rent and how often it is charged. Always show the period clearly.</p>

            <div className="field-row" data-what="row">
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="rentAmount">Rent amount (UGX)</label>
                <input
                  id="rentAmount"
                  className="input"
                  type="number"
                  min={0}
                  max={1000000000}
                  placeholder="e.g. 450000"
                  value={form.rentAmount ?? ''}
                  onChange={(e) => update('rentAmount', e.target.value)}
                  inputMode="numeric"
                  data-what="input"
                />
                {errors.rentAmount && <p className="field-error" data-what="error">{errors.rentAmount}</p>}
                <span className="field-hint" data-what="hint">Monthly rent is the default.</span>
              </div>
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="rentPeriod">Rent period</label>
                <select
                  id="rentPeriod"
                  className="input select"
                  value={form.rentPeriod ?? 'month'}
                  onChange={(e) => update('rentPeriod', e.target.value)}
                  data-what="input"
                >
                  {RENT_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
                <span className="field-hint" data-what="hint">Always show the period so renters are not confused.</span>
              </div>
            </div>

            <div className="field-row" data-what="row">
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="depositAmount">Security deposit (UGX, optional)</label>
                <input
                  id="depositAmount"
                  className="input"
                  type="number"
                  min={0}
                  max={1000000000}
                  placeholder="e.g. 200000"
                  value={form.depositAmount ?? ''}
                  onChange={(e) => update('depositAmount', e.target.value)}
                  inputMode="numeric"
                  data-what="input"
                />
                <span className="field-hint" data-what="hint">State the deposit clearly.</span>
              </div>
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="bedrooms">Bedrooms</label>
                <input
                  id="bedrooms"
                  className="input"
                  type="number"
                  min={0}
                  max={20}
                  placeholder="e.g. 1"
                  value={form.bedrooms ?? ''}
                  onChange={(e) => update('bedrooms', e.target.value)}
                  inputMode="numeric"
                  data-what="input"
                />
                <span className="field-hint" data-what="hint">Number of bedrooms.</span>
              </div>
            </div>

            <div className="field-row" data-what="row">
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="bathrooms">Bathrooms</label>
                <input
                  id="bathrooms"
                  className="input"
                  type="number"
                  min={0}
                  max={20}
                  placeholder="e.g. 1"
                  value={form.bathrooms ?? ''}
                  onChange={(e) => update('bathrooms', e.target.value)}
                  inputMode="numeric"
                  data-what="input"
                />
                <span className="field-hint" data-what="hint">Number of bathrooms.</span>
              </div>
              <div className="field-row-inline" data-what="inline">
                <label className="toggle" data-what="toggle">
                  <input type="checkbox" checked={form.furnished} onChange={(e) => update('furnished', e.target.checked)} />
                  <span className="toggle-label">Furnished</span>
                </label>
                <label className="toggle" data-what="toggle">
                  <input type="checkbox" checked={form.selfContained} onChange={(e) => update('selfContained', e.target.checked)} />
                  <span className="toggle-label">Self-contained</span>
                </label>
              </div>
            </div>

            <div className="price-quick" data-what="quick">
              <p className="quick-label">Quick rent ranges</p>
              <div className="quick-chips" data-what="chips">
                {RENT_OPTIONS.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    className={classNames('quick-chip', form.rentAmount && r.min !== null && Number(form.rentAmount) >= r.min && (r.max == null || Number(form.rentAmount) <= r.max) && 'active')}
                    onClick={() => update('rentAmount', r.min?.toString() ?? '')}
                    data-what="chip"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="card" data-section="features" data-what="section">
            <div className="section-head" data-what="head">
              <h2 className="section-title">Features</h2>
              <span className="section-step" data-what="step">Features</span>
            </div>
            <p className="section-desc" data-what="desc">Mark any facilities or features renters might care about.</p>

            <fieldset className="field" data-what="field">
              <legend className="field-label">Facilities</legend>
              <div className="facility-grid" data-what="grid">
                {FACILITIES.map((f) => (
                  <label key={f} className="facility-chip" data-what="chip" onClick={() => toggleFacility(f)}>
                    <input type="checkbox" checked={form.facilities.includes(f)} onChange={() => toggleFacility(f)} />
                    <span>{f}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field-row" data-what="row">
              <label className="field" data-what="field">
                <input type="checkbox" checked={form.shortStay} onChange={(e) => update('shortStay', e.target.checked)} />
                <span className="field-label">Short-stay available</span>
                <span className="field-hint">Renters can book for short periods.</span>
              </label>
            </div>

            <div className="field" data-what="field">
              <label className="field-label" htmlFor="notes">Notes (optional)</label>
              <textarea
                id="notes"
                className="input"
                rows={2}
                placeholder="Anything else renters should know."
                value={form.notes ?? ''}
                onChange={(e) => update('notes', e.target.value)}
                maxLength={500}
                data-what="input"
              ></textarea>
              <span className="field-hint" data-what="hint">{500 - (form.notes?.length ?? 0)} characters left.</span>
            </div>
          </section>

          <section className="card" data-section="media" data-what="section">
            <div className="section-head" data-what="head">
              <h2 className="section-title">Photos & videos</h2>
              <span className="section-step" data-what="step">Media</span>
            </div>
            <p className="section-desc" data-what="desc">Add clear photos and, if possible, a short video. Videos help renters inspect the property remotely.</p>

            {renderMedia()}
          </section>

          <section className="card" data-section="contact" data-what="section">
            <div className="section-head" data-what="head">
              <h2 className="section-title">Contact</h2>
              <span className="section-step" data-what="step">Contact</span>
            </div>
            <p className="section-desc" data-what="desc">Choose how renters can contact you. You can keep your phone or email hidden and only reveal them after a message.</p>

            <div className="field-row" data-what="row">
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="contactPhone">Phone (optional)</label>
                <input
                  id="contactPhone"
                  className="input"
                  type="tel"
                  placeholder="e.g. +256772123456"
                  value={form.contactPhone ?? ''}
                  onChange={(e) => update('contactPhone', e.target.value)}
                  inputMode="numeric"
                  data-what="input"
                />
                <span className="field-hint" data-what="hint">Used if the renter contacts you by phone.</span>
              </div>
              <div className="field" data-what="field">
                <label className="field-label" htmlFor="contactWhatsapp">WhatsApp</label>
                <label className="toggle" data-what="toggle">
                  <input type="checkbox" checked={form.contactWhatsapp} onChange={(e) => update('contactWhatsapp', e.target.checked)} />
                  <span className="toggle-label">Use WhatsApp</span>
                </label>
                <span className="field-hint" data-what="hint">Renters can message you on WhatsApp.</span>
              </div>
            </div>

            <div className="field" data-what="field">
              <label className="field-label" htmlFor="contactEmail">Email (optional)</label>
              <input
                id="contactEmail"
                className="input"
                type="email"
                placeholder="e.g. you@example.com"
                value={form.contactEmail ?? ''}
                onChange={(e) => update('contactEmail', e.target.value)}
                data-what="input"
              />
              <span className="field-hint" data-what="hint">Used if the renter emails you.</span>
            </div>
          </section>
        </div>

        <div className="listing-status-bar" data-what="statusbar">
          <div className="status-row">
            <span className="status-label">Listing status</span>
            <span className={classNames('status-badge', form.status === 'pending' ? 'pending' : form.status === 'published' ? 'published' : 'draft')} data-status={form.status}>
              {form.status === 'pending' ? 'Pending review' : form.status === 'published' ? 'Published' : 'Draft'}
            </span>
          </div>
          <div className="status-row">
            <span className="status-label">Created</span>
            <span className="status-value">{form.createdAt}</span>
          </div>
          <div className="status-row">
            <span className="status-label">Last updated</span>
            <span className="status-value">{form.updatedAt}</span>
          </div>
          <div className="status-row">
            <span className="status-label">Views</span>
            <span className="status-value">{form.views}</span>
          </div>
          <div className="status-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowDeleteConfirm(true)}
              data-what="delete"
              disabled={form.status === 'published' || form.status === 'pending'}
            >
              <Icon name="trash" size={14} aria-hidden="true" /> Delete
            </button>
          </div>
        </div>

        {showDeleteConfirm && (
          <div className="confirm-overlay" data-what="confirm" role="alertdialog" aria-live="assertive" aria-modal="true">
            <div className="confirm-card card">
              <div className="confirm-head">
                <Icon name="warning" size={24} aria-hidden="true" />
                <div>
                  <h3 className="confirm-title">Delete this listing?</h3>
                  <p className="confirm-desc">This listing will be permanently removed. You cannot undo this. Listings in published or pending state cannot be deleted until they are archived or rejected.</p>
                </div>
              </div>
              <div className="confirm-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowDeleteConfirm(false)} data-what="cancel">Cancel</button>
                <button type="button" className="btn btn-danger" data-what="confirm">Delete listing</button>
              </div>
            </div>
          </div>
        )}
      </main>
      <style>{`
        .dashboard-shell {
          padding-top: var(--space-6);
          padding-bottom: var(--space-16);
        }
        .breadcrumb {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          font-size: 0.85rem;
          color: var(--color-muted);
          margin-bottom: var(--space-4);
        }
        .breadcrumb a {
          color: var(--color-primary-dark);
          text-decoration: none;
        }
        .breadcrumb a:hover {
          text-decoration: underline;
        }
        .editor-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: var(--space-4);
          margin-bottom: var(--space-5);
          flex-wrap: wrap;
        }
        .page-title {
          font-size: 1.6rem;
          margin-bottom: var(--space-2);
        }
        .page-sub {
          color: var(--color-muted);
        }
        .header-actions {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          flex-wrap: wrap;
        }
        .save-state {
          font-size: 0.8rem;
          color: var(--color-muted);
          padding: 4px 10px;
          border-radius: var(--radius-pill);
          background: var(--color-bg);
        }
        .save-state.saved {
          color: var(--color-primary-dark);
          background: rgba(11,110,79,0.1);
        }
        .global-error {
          background: #f7dcd9;
          color: var(--color-danger);
          padding: var(--space-3);
          border-radius: var(--radius);
          font-size: 0.85rem;
          margin-bottom: var(--space-4);
        }
        .editor-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-5);
        }
        @media (min-width: 820px) {
          .editor-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        .card {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
          box-shadow: var(--shadow-sm);
        }
        .section-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: var(--space-3);
        }
        .section-title {
          font-size: 1.1rem;
          margin: 0;
        }
        .section-step {
          font-size: 0.65rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          background: var(--color-bg);
          color: var(--color-muted);
          padding: 3px 10px;
          border-radius: var(--radius-pill);
          border: 1px solid var(--color-border);
        }
        .section-desc {
          font-size: 0.85rem;
          color: var(--color-muted);
          margin: 0 0 var(--space-4);
        }
        .field-row {
          display: grid;
          grid-template-columns: 1fr;
          gap: var(--space-4);
          margin-bottom: var(--space-4);
        }
        .field-row:last-child {
          margin-bottom: 0;
        }
        .field-row-inline {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: var(--space-4);
          margin-bottom: var(--space-4);
        }
        .field {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .field:last-child {
          margin-bottom: 0;
        }
        .field>label {
          cursor: pointer;
        }
        .field-label {
          font-weight: 600;
          font-size: 0.9rem;
          margin: 0;
        }
        .input {
          width: 100%;
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          padding: var(--space-3) var(--space-4);
          font-size: 0.9rem;
          font-family: inherit;
          background: white;
          outline: none;
        }
        .input:focus {
          border-color: var(--color-primary);
          box-shadow: 0 0 0 3px rgba(11,110,79,0.12);
        }
        .input.select {
          appearance: auto;
          cursor: pointer;
        }
        .field-hint {
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .field-error {
          color: var(--color-danger);
          font-size: 0.78rem;
          margin: 0;
        }
        .toggle {
          display: inline-flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-pill);
          background: white;
          cursor: pointer;
          min-width: 120px;
        }
        .toggle input {
          accent-color: var(--color-primary);
        }
        .toggle-label {
          font-size: 0.85rem;
          font-weight: 500;
          color: var(--color-ink);
        }
        .price-quick {
          margin-top: var(--space-4);
        }
        .quick-label {
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--color-muted);
          font-weight: 700;
          margin-bottom: var(--space-2);
        }
        .quick-chips {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
        }
        .quick-chip {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-pill);
          padding: 5px 10px;
          font-size: 0.75rem;
          font-weight: 500;
          color: var(--color-ink);
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
        }
        .quick-chip:hover {
          border-color: var(--color-primary);
          color: var(--color-primary-dark);
        }
        .quick-chip.active {
          background: var(--color-primary);
          color: white;
          border-color: var(--color-primary);
        }
        .facility-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
          gap: var(--space-2);
        }
        .facility-chip {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          padding: var(--space-2) var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          background: white;
          cursor: pointer;
          font-size: 0.85rem;
          transition: background 120ms ease, border-color 120ms ease;
        }
        .facility-chip:hover {
          border-color: var(--color-primary);
          background: rgba(11,110,79,0.04);
        }
        .facility-chip input {
          accent-color: var(--color-primary);
        }
        .facility-chip input:checked + span {
          color: var(--color-primary-dark);
          font-weight: 500;
        }
        .facility-chip span {
          color: var(--color-ink);
        }
        .media-zone {
          border: 1px dashed var(--color-border);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
          margin-top: var(--space-2);
        }
        .media-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-6);
          border: 1px dashed var(--color-border);
          border-radius: var(--radius-lg);
          background: var(--color-bg);
          color: var(--color-muted);
        }
        .empty-icon {
          color: var(--color-muted);
        }
        .empty-text {
          margin: 0;
          font-size: 0.85rem;
        }
        .empty-actions {
          display: flex;
          gap: var(--space-2);
        }
        .media-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
          gap: var(--space-3);
          margin-top: var(--space-3);
        }
        .media-thumb {
          position: relative;
          aspect-ratio: 1;
          border-radius: var(--radius);
          overflow: hidden;
          background: var(--color-bg);
        }
        .thumb-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .video-thumb .video-thumb-inner {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          background: var(--color-bg);
          color: var(--color-muted);
        }
        .video-label {
          font-size: 0.65rem;
          margin-top: var(--space-1);
        }
        .thumb-overlay {
          position: absolute;
          inset: 0;
          background: rgba(0,0,0,0.5);
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: var(--space-2);
          opacity: 0;
          transition: opacity 120ms ease;
        }
        .media-thumb:hover .thumb-overlay {
          opacity: 1;
        }
        .thumb-remove {
          background: white;
          border: none;
          border-radius: 50%;
          width: 28px;
          height: 28px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-danger);
          cursor: pointer;
          font-size: 14px;
        }
        .thumb-badge {
          position: absolute;
          top: var(--space-2);
          left: var(--space-2);
          background: var(--color-primary);
          color: white;
          font-size: 0.6rem;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: var(--radius-pill);
        }
        .media-hint {
          font-size: 0.75rem;
          color: var(--color-muted);
          margin-top: var(--space-3);
        }
        .success-card {
          max-width: 560px;
          margin: var(--space-12) auto;
          text-align: center;
          padding: var(--space-8);
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-4);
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
          margin: 0;
        }
        .success-desc {
          color: var(--color-muted);
          max-width: 400px;
          margin: 0;
        }
        .success-actions {
          display: flex;
          gap: var(--space-2);
          flex-wrap: wrap;
          justify-content: center;
        }
        .listing-status-bar {
          margin-top: var(--space-5);
          padding-top: var(--space-5);
          border-top: 1px solid var(--color-border);
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-4);
          align-items: center;
        }
        .status-row {
          display: flex;
          align-items: baseline;
          gap: var(--space-2);
          font-size: 0.85rem;
        }
        .status-label {
          color: var(--color-muted);
        }
        .status-value {
          font-weight: 500;
          color: var(--color-ink);
        }
        .status-badge {
          font-size: 0.7rem;
          padding: 3px 10px;
          border-radius: var(--radius-pill);
          font-weight: 600;
          text-transform: capitalize;
          background: var(--color-bg);
          color: var(--color-muted);
          border: 1px solid var(--color-border);
        }
        .status-badge[data-status="pending"] {
          background: rgba(205,130,0,0.15);
          color: #8f6400;
          border-color: rgba(205,130,0,0.25);
        }
        .status-badge[data-status="published"] {
          background: rgba(11,110,79,0.12);
          color: var(--color-primary-dark);
          border-color: rgba(11,110,79,0.2);
        }
        .status-badge[data-status="draft"] {
          color: var(--color-muted);
        }
        .status-actions {
          margin-left: auto;
          display: flex;
          gap: var(--space-2);
        }
        .confirm-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--space-4);
          z-index: 30;
        }
        .confirm-card {
          background: white;
          border-radius: var(--radius-lg);
          padding: var(--space-6);
          max-width: 480px;
          width: 100%;
          box-shadow: var(--shadow);
        }
        .confirm-head {
          display: flex;
          gap: var(--space-3);
          margin-bottom: var(--space-4);
          color: var(--color-danger);
        }
        .confirm-title {
          font-size: 1.1rem;
          margin: 0 0 var(--space-2);
          color: var(--color-ink);
        }
        .confirm-desc {
          font-size: 0.85rem;
          color: var(--color-muted);
          margin: 0;
          line-height: 1.5;
        }
        .confirm-actions {
          display: flex;
          gap: var(--space-2);
          justify-content: flex-end;
        }
        .btn-danger {
          background: var(--color-danger);
          color: white;
          border: 1px solid var(--color-danger);
          border-radius: var(--radius);
          padding: var(--space-2) var(--space-4);
          font-size: 0.85rem;
          font-weight: 500;
          cursor: pointer;
        }
        .btn-danger:hover {
          background: #c23a2a;
        }
        [data-what="section"] {
          grid-column: 1 / -1;
        }
      `}</style>
    </>
  );
}
