import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { Icon } from '@/components/Icon';
import { ROUTES } from '@/lib/config';
import { formatPrice } from '@/lib/format';
import { getToken, platformApi } from '@/lib/platformApi';
import './marketplace.css';

interface MarketplaceItem {
  inventoryType: 'erikot' | 'discovered';
  id: string;
  title: string;
  description?: string | null;
  transactionType: string;
  propertyType: string;
  listingCategory?: string;
  priceAmount: number | null;
  pricePeriod?: string | null;
  currency?: string;
  bedrooms?: number | null;
  bathrooms?: number | null;
  city?: string | null;
  district?: string | null;
  neighbourhood?: string | null;
  amenities?: string[];
  images?: string[];
  verified: boolean;
  verificationStatus?: string;
  source?: { name: string; url: string | null; listingUrl: string | null; licenseNote?: string | null };
  lastSeenAt?: string | null;
}

function money(value: unknown): string {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) && amount > 0 ? formatPrice(amount) : 'Price on request';
}

function periodLabel(period?: string | null): string {
  if (!period) return '';
  if (period === 'day') return ' / night';
  if (period === 'week') return ' / week';
  if (period === 'month') return ' / month';
  if (period === 'year') return ' / year';
  return '';
}

function transactionLabel(value: string): string {
  return value === 'short_stay' ? 'Short stay' : value === 'sale' ? 'For sale' : value === 'lease' ? 'Lease' : 'For rent';
}

const EMPTY_FILTERS = {
  q: '',
  transactionType: '',
  propertyType: '',
  location: '',
  maxPrice: '',
  bedrooms: '',
  verifiedOnly: false,
  source: 'all',
};

const EMPTY_REQUIREMENT = {
  title: '',
  transactionType: 'rent',
  propertyType: '',
  location: '',
  minBudget: '',
  maxBudget: '',
  minBedrooms: '',
  amenities: '',
};

export function MarketplacePage() {
  const loggedIn = Boolean(getToken());
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [results, setResults] = useState<MarketplaceItem[]>([]);
  const [counts, setCounts] = useState({ erikot: 0, external: 0 });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [requirements, setRequirements] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [reqForm, setReqForm] = useState({ ...EMPTY_REQUIREMENT });
  const [busy, setBusy] = useState<string | null>(null);
  const [matchedFor, setMatchedFor] = useState<any>(null);

  const say = (kind: 'ok' | 'error', text: string) => setNotice({ kind, text });

  const search = useCallback(async (active = filters) => {
    setLoading(true);
    setNotice(null);
    const params = new URLSearchParams();
    if (active.q.trim()) params.set('q', active.q.trim());
    if (active.transactionType) params.set('transactionType', active.transactionType);
    if (active.propertyType) params.set('propertyType', active.propertyType);
    if (active.location.trim()) params.set('location', active.location.trim());
    if (active.maxPrice) params.set('maxPrice', active.maxPrice);
    if (active.bedrooms) params.set('bedrooms', active.bedrooms);
    if (active.verifiedOnly) params.set('verifiedOnly', 'true');
    if (active.source !== 'all') params.set('source', active.source);
    params.set('pageSize', '50');
    const res = await platformApi.get<any>(`/marketplace/search?${params.toString()}`);
    setLoading(false);
    if (!res.ok) {
      say('error', res.error);
      return;
    }
    setResults(res.data.items ?? []);
    setCounts(res.data.counts ?? { erikot: 0, external: 0 });
  }, [filters]);

  const loadPersonal = useCallback(async () => {
    if (!getToken()) return;
    const [demand, matchRes, saved] = await Promise.all([
      platformApi.get('/demand'),
      platformApi.get('/matches'),
      platformApi.get('/saved-properties'),
    ]);
    if (demand.ok) setRequirements(demand.data.requirements ?? []);
    if (matchRes.ok) setMatches(matchRes.data.matches ?? []);
    if (saved.ok) setSavedIds((saved.data.properties ?? []).map((p: any) => String(p.id)));
  }, []);

  useEffect(() => {
    search(EMPTY_FILTERS);
    loadPersonal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(label: string, task: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(label);
    setNotice(null);
    try {
      const res = await task();
      if (!res.ok) say('error', res.error ?? 'The action failed.');
      await loadPersonal();
    } finally {
      setBusy(null);
    }
  }

  async function openDetail(item: MarketplaceItem) {
    setSelected(item);
    setMatchedFor(null);
    if (item.inventoryType !== 'discovered') return;
    setDetailLoading(true);
    const res = await platformApi.get<any>(`/marketplace/discovered/${item.id}`);
    setDetailLoading(false);
    if (res.ok) setSelected({ ...item, ...res.data });
  }

  async function enquire(item: { id: string; inventoryType: string; title?: string }, scoreInfo?: any) {
    if (!getToken()) {
      say('error', 'Sign in or create a free account to send an enquiry.');
      return;
    }
    const message = window.prompt('Write a short message for the owner or agent:', 'Hello, I am interested in this property. Is it still available?');
    if (!message) return;
    await run('enquire', async () => {
      const res = await platformApi.post('/enquiries', item.inventoryType === 'erikot'
        ? { propertyId: item.id, message }
        : { discoveredPropertyId: item.id, message });
      if (res.ok) say('ok', 'Enquiry sent. Track replies and viewings in your portal.');
      if (res.ok && scoreInfo) setMatchedFor(scoreInfo);
      return res;
    });
  }

  async function toggleSave(item: MarketplaceItem) {
    if (!getToken()) {
      say('error', 'Sign in to save properties.');
      return;
    }
    const isSaved = savedIds.includes(item.id);
    await run('save', async () => {
      const res = isSaved
        ? await platformApi.delete(`/saved-properties/${item.id}`)
        : await platformApi.post(`/saved-properties/${item.id}`, {});
      if (res.ok) {
        setSavedIds((prev) => (isSaved ? prev.filter((id) => id !== item.id) : prev.includes(item.id) ? prev : [...prev, item.id]));
      }
      return res;
    });
  }

  async function submitRequirement(e: React.FormEvent) {
    e.preventDefault();
    if (!getToken()) {
      say('error', 'Sign in to submit a property requirement and get matches.');
      return;
    }
    await run('requirement', async () => {
      const res = await platformApi.post('/demand', {
        title: reqForm.title || undefined,
        transactionType: reqForm.transactionType,
        propertyType: reqForm.propertyType || undefined,
        location: reqForm.location || undefined,
        minBudget: reqForm.minBudget ? Number(reqForm.minBudget) : undefined,
        maxBudget: reqForm.maxBudget ? Number(reqForm.maxBudget) : undefined,
        minBedrooms: reqForm.minBedrooms ? Number(reqForm.minBedrooms) : undefined,
        amenities: reqForm.amenities ? reqForm.amenities.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      });
      if (res.ok) {
        const count = res.data?.matching?.matchesCreated ?? 0;
        const sent = res.data?.matching?.notificationsSent ?? 0;
        say('ok', `Requirement saved. ${count} match(es) found now${sent ? `, ${sent} alert(s) sent` : ''}. We will keep searching and alert you when new matches appear.`);
        setReqForm({ ...EMPTY_REQUIREMENT });
      }
      return res;
    });
  }

  const hasImage = (item: MarketplaceItem) => Array.isArray(item.images) && item.images.length > 0;

  return (
    <>
      <NavBar showPostButton={false} />
      <main className="mk-shell">
        <section className="mk-hero">
          <div className="container">
            <p className="mk-eyebrow">ERIKOT PROPERTIES · UNIFIED MARKETPLACE</p>
            <h1>Discover. Match. Rent. Buy. Manage.</h1>
            <p className="mk-hero-sub">Search verified Erikot listings and authorised partner feeds together. Tell us what you need and we will alert you when a matching property appears.</p>
            <form
              className="mk-search"
              onSubmit={(e) => {
                e.preventDefault();
                search(filters);
              }}
            >
              <div className="mk-search-row">
                <select className="mk-input" aria-label="Purpose" value={filters.transactionType} onChange={(e) => setFilters((f) => ({ ...f, transactionType: e.target.value }))}>
                  <option value="">All purposes</option>
                  <option value="rent">For rent</option>
                  <option value="short_stay">Short stay</option>
                  <option value="lease">Lease</option>
                  <option value="sale">For sale</option>
                </select>
                <select className="mk-input" aria-label="Property type" value={filters.propertyType} onChange={(e) => setFilters((f) => ({ ...f, propertyType: e.target.value }))}>
                  <option value="">All property types</option>
                  <option value="apartment">Apartment</option>
                  <option value="house">House</option>
                  <option value="studio">Studio / bedsitter</option>
                  <option value="villa">Villa</option>
                  <option value="shop">Shop</option>
                  <option value="office">Office</option>
                  <option value="warehouse">Warehouse</option>
                  <option value="land">Land</option>
                </select>
                <input className="mk-input mk-grow" placeholder="Location or area (for example Ntinda)" value={filters.location} onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))} />
                <input className="mk-input" type="number" min={0} placeholder="Max budget (UGX)" value={filters.maxPrice} onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))} />
                <button type="submit" className="mk-btn primary" disabled={loading}>
                  <Icon name="search" size={16} aria-hidden="true" /> {loading ? 'Searching...' : 'Search'}
                </button>
              </div>
              <div className="mk-search-row secondary">
                <input className="mk-input mk-grow" placeholder="Keyword (for example garden, parking, furnished)" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} />
                <select className="mk-input" aria-label="Bedrooms" value={filters.bedrooms} onChange={(e) => setFilters((f) => ({ ...f, bedrooms: e.target.value }))}>
                  <option value="">Any bedrooms</option>
                  <option value="1">1+</option>
                  <option value="2">2+</option>
                  <option value="3">3+</option>
                  <option value="4">4+</option>
                </select>
                <select className="mk-input" aria-label="Source" value={filters.source} onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}>
                  <option value="all">All sources</option>
                  <option value="erikot">Erikot managed</option>
                  <option value="external">Partner listings</option>
                </select>
                <label className="mk-check">
                  <input type="checkbox" checked={filters.verifiedOnly} onChange={(e) => setFilters((f) => ({ ...f, verifiedOnly: e.target.checked }))} /> Verified only
                </label>
              </div>
            </form>
          </div>
        </section>

        <div className="container mk-body">
          {notice && <div className={`mk-notice ${notice.kind}`}>{notice.text}</div>}

          <section className="mk-results-head">
            <div>
              <h2>Properties</h2>
              <p>{results.length} shown · Erikot managed {counts.erikot} · partner listings {counts.external}</p>
            </div>
            <div className="mk-actions">
              {loggedIn ? (
                <Link to={ROUTES.PORTAL} className="mk-btn ghost">My portal</Link>
              ) : (
                <>
                  <Link to={ROUTES.LOGIN} className="mk-btn ghost">Sign in</Link>
                  <Link to={ROUTES.REGISTER} className="mk-btn primary">Create free account</Link>
                </>
              )}
            </div>
          </section>

          {loading && <p className="mk-muted">Loading properties...</p>}
          {!loading && results.length === 0 && (
            <div className="mk-empty">
              <h3>No matching properties right now</h3>
              <p>Submit a requirement below. We keep searching our sources and alert you when a suitable property appears.</p>
            </div>
          )}

          <div className="mk-grid">
            {results.map((item) => (
              <article key={`${item.inventoryType}-${item.id}`} className="mk-card">
                <div className="mk-card-media">
                  {hasImage(item) ? (
                    <img src={item.images![0]} alt={item.title} loading="lazy" />
                  ) : (
                    <div className="mk-placeholder"><Icon name="home" size={34} aria-hidden="true" /></div>
                  )}
                  <div className="mk-badges">
                    <span className="mk-badge purpose">{transactionLabel(item.transactionType)}</span>
                    <span className={`mk-badge ${item.verified ? 'verified' : 'unverified'}`}>
                      {item.verified ? 'Erikot verified' : 'Unverified external'}
                    </span>
                  </div>
                </div>
                <div className="mk-card-body">
                  <div className="mk-price">{money(item.priceAmount)}<span>{periodLabel(item.pricePeriod)}</span></div>
                  <h3>{item.title}</h3>
                  <p className="mk-loc">{[item.neighbourhood, item.city, item.district].filter(Boolean).join(', ') || 'Location not listed'} · {item.propertyType}</p>
                  <p className="mk-features">
                    {item.bedrooms !== null && item.bedrooms !== undefined && <span>{item.bedrooms} bed</span>}
                    {item.bathrooms !== null && item.bathrooms !== undefined && <span>{item.bathrooms} bath</span>}
                    {(item.amenities ?? []).slice(0, 3).map((a) => <span key={a}>{a}</span>)}
                  </p>
                  <p className="mk-source">
                    {item.inventoryType === 'erikot' ? 'Listed and managed by ERIKOT PROPERTIES' : `Source: ${item.source?.name ?? 'External source'}`}
                  </p>
                  <div className="mk-card-actions">
                    <button type="button" className="mk-btn primary" onClick={() => openDetail(item)}>View details</button>
                    <button type="button" className="mk-btn ghost" onClick={() => enquire(item)}>Enquire</button>
                    {item.inventoryType === 'discovered' && (
                      <button type="button" className="mk-btn ghost" onClick={() => toggleSave(item)}>
                        {savedIds.includes(item.id) ? 'Saved' : 'Save'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <section className="mk-two-col">
            <div className="mk-panel">
              <h2>Tell us what you need</h2>
              <p className="mk-muted">Free for property seekers. We store your requirement, match it against current listings and notify you when a new suitable property is discovered.</p>
              {!loggedIn && (
                <p className="mk-inline-note"><Link to={ROUTES.LOGIN}>Sign in</Link> or <Link to={ROUTES.REGISTER}>create a free account</Link> to save a requirement and receive matches.</p>
              )}
              <form className="mk-form" onSubmit={submitRequirement}>
                <input className="mk-input" placeholder="Short title (for example 2 bedroom in Ntinda)" value={reqForm.title} onChange={(e) => setReqForm((f) => ({ ...f, title: e.target.value }))} />
                <div className="mk-form-row">
                  <select className="mk-input" value={reqForm.transactionType} onChange={(e) => setReqForm((f) => ({ ...f, transactionType: e.target.value }))}>
                    <option value="rent">For rent</option>
                    <option value="short_stay">Short stay</option>
                    <option value="lease">Lease</option>
                    <option value="sale">For sale</option>
                  </select>
                  <select className="mk-input" value={reqForm.propertyType} onChange={(e) => setReqForm((f) => ({ ...f, propertyType: e.target.value }))}>
                    <option value="">Any property type</option>
                    <option value="apartment">Apartment</option>
                    <option value="house">House</option>
                    <option value="studio">Studio / bedsitter</option>
                    <option value="shop">Shop</option>
                    <option value="office">Office</option>
                    <option value="land">Land</option>
                  </select>
                </div>
                <div className="mk-form-row">
                  <input className="mk-input" placeholder="Location (district, town or area)" value={reqForm.location} onChange={(e) => setReqForm((f) => ({ ...f, location: e.target.value }))} />
                  <input className="mk-input" type="number" min={0} placeholder="Min budget (UGX)" value={reqForm.minBudget} onChange={(e) => setReqForm((f) => ({ ...f, minBudget: e.target.value }))} />
                  <input className="mk-input" type="number" min={0} placeholder="Max budget (UGX)" value={reqForm.maxBudget} onChange={(e) => setReqForm((f) => ({ ...f, maxBudget: e.target.value }))} />
                </div>
                <div className="mk-form-row">
                  <input className="mk-input" type="number" min={0} placeholder="Minimum bedrooms" value={reqForm.minBedrooms} onChange={(e) => setReqForm((f) => ({ ...f, minBedrooms: e.target.value }))} />
                  <input className="mk-input mk-grow" placeholder="Amenities (wifi, parking, garden)" value={reqForm.amenities} onChange={(e) => setReqForm((f) => ({ ...f, amenities: e.target.value }))} />
                </div>
                <button type="submit" className="mk-btn primary" disabled={busy === 'requirement' || !loggedIn}>
                  {busy === 'requirement' ? 'Finding matches...' : 'Save requirement & find matches'}
                </button>
              </form>

              {requirements.length > 0 && (
                <div className="mk-req-list">
                  <h3>My requirements</h3>
                  {requirements.map((req) => (
                    <div key={req.id} className="mk-req-item">
                      <div>
                        <strong>{req.title || transactionLabel(req.transaction_type)}</strong>
                        <p className="mk-muted">{[req.location, req.property_type, req.transaction_type].filter(Boolean).join(' · ')} · {req.status}</p>
                      </div>
                      <div className="mk-card-actions">
                        <span className="mk-count">{req.matchCount ?? 0} matches</span>
                        {req.status === 'active' ? (
                          <button type="button" className="mk-btn ghost" disabled={busy === `pause-${req.id}`} onClick={() => run(`pause-${req.id}`, () => platformApi.patch(`/demand/${req.id}`, { status: 'paused' }))}>Pause</button>
                        ) : (
                          <button type="button" className="mk-btn ghost" disabled={busy === `resume-${req.id}`} onClick={() => run(`resume-${req.id}`, () => platformApi.patch(`/demand/${req.id}`, { status: 'active' }))}>Activate</button>
                        )}
                        <button type="button" className="mk-btn ghost" disabled={busy === `rematch-${req.id}` || req.status !== 'active'} onClick={() => run(`rematch-${req.id}`, () => platformApi.post(`/demand/${req.id}/rematch`, {}))}>Find matches</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mk-panel">
              <h2>Recommended for you</h2>
              <p className="mk-muted">Ranked matches with a plain explanation. Unverified partner listings stay clearly labelled until verified.</p>
              {!loggedIn && <p className="mk-inline-note">Sign in to see your matches and alerts.</p>}
              {loggedIn && matches.length === 0 && (
                <div className="mk-empty small">
                  <p>No matches yet. Save a requirement and we will keep searching.</p>
                </div>
              )}
              <div className="mk-match-list">
                {matches.slice(0, 20).map((m) => (
                  <div key={m.matchId} className="mk-match-item">
                    <div className="mk-match-head">
                      <span className="mk-score">{m.score}% match</span>
                      <span className={`mk-badge ${m.property?.verified ? 'verified' : 'unverified'}`}>
                        {m.property?.verified ? 'Erikot verified' : 'Unverified external'}
                      </span>
                    </div>
                    <h3>{m.property?.title}</h3>
                    <p className="mk-muted">{money(m.property?.priceAmount)}{periodLabel(m.property?.pricePeriod)} · {[m.property?.neighbourhood, m.property?.city].filter(Boolean).join(', ')}</p>
                    <ul className="mk-explain">
                      {(m.explanation ?? []).slice(0, 4).map((factor: any, index: number) => (
                        <li key={index}>{factor.detail}</li>
                      ))}
                    </ul>
                    <p className="mk-source">For: {m.requirementTitle || 'your requirement'} · Source: {m.property?.source?.name ?? 'External'}</p>
                    <div className="mk-card-actions">
                      <button type="button" className="mk-btn primary" onClick={() => openDetail(m.property)}>View details</button>
                      <button type="button" className="mk-btn ghost" onClick={() => enquire(m.property)}>Enquire</button>
                      <button type="button" className="mk-btn ghost" disabled={busy === `match-${m.matchId}`} onClick={() => run(`match-${m.matchId}`, () => platformApi.patch(`/matches/${m.matchId}`, { status: 'dismissed' }))}>Dismiss</button>
                    </div>
                    {matchedFor === m.matchId && <p className="mk-inline-note">Enquiry sent.</p>}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      {selected && (
        <div className="mk-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelected(null)}>
          <div className="mk-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="mk-modal-close" onClick={() => setSelected(null)} aria-label="Close details">×</button>
            <div className="mk-modal-media">
              {hasImage(selected) ? <img src={selected.images![0]} alt={selected.title} /> : <div className="mk-placeholder"><Icon name="home" size={48} aria-hidden="true" /></div>}
            </div>
            <div className="mk-modal-body">
              <div className="mk-badges inline">
                <span className="mk-badge purpose">{transactionLabel(selected.transactionType)}</span>
                <span className={`mk-badge ${selected.verified ? 'verified' : 'unverified'}`}>{selected.verified ? 'Erikot verified' : 'Unverified external listing'}</span>
              </div>
              <h2>{selected.title}</h2>
              <p className="mk-price">{money(selected.priceAmount)}<span>{periodLabel(selected.pricePeriod)}</span></p>
              <p className="mk-loc">{[selected.neighbourhood, selected.city, selected.district].filter(Boolean).join(', ') || 'Location not listed'} · {selected.propertyType}{selected.listingCategory ? ` · ${selected.listingCategory}` : ''}</p>
              {selected.description && <p className="mk-desc">{selected.description}</p>}
              <dl className="mk-facts">
                <div><dt>Bedrooms</dt><dd>{selected.bedrooms ?? '—'}</dd></div>
                <div><dt>Bathrooms</dt><dd>{selected.bathrooms ?? '—'}</dd></div>
                <div><dt>Purpose</dt><dd>{transactionLabel(selected.transactionType)}</dd></div>
                <div><dt>Status</dt><dd>{selected.verified ? 'Erikot verified' : 'Not yet verified by Erikot'}</dd></div>
              </dl>
              {(selected.amenities ?? []).length > 0 && (
                <>
                  <h3>Amenities</h3>
                  <p className="mk-features">{(selected.amenities ?? []).map((a: string) => <span key={a}>{a}</span>)}</p>
                </>
              )}
              {selected.source && (
                <div className="mk-attribution">
                  <strong>Source attribution:</strong> {selected.source.name}
                  {selected.source.url && <> · <a href={selected.source.url} target="_blank" rel="noopener noreferrer nofollow">Source website</a></>}
                  {selected.source.listingUrl && <> · <a href={selected.source.listingUrl} target="_blank" rel="noopener noreferrer nofollow">Original listing</a></>}
                  {selected.source.licenseNote && <p className="mk-muted">{selected.source.licenseNote}</p>}
                  {!selected.verified && <p className="mk-muted">This listing comes from an external source. Erikot has not verified it. Confirm details directly with the source before paying money.</p>}
                </div>
              )}
              {detailLoading && <p className="mk-muted">Loading full details...</p>}
              {(selected.verificationHistory ?? []).length > 0 && (
                <>
                  <h3>Verification history</h3>
                  <ul className="mk-explain">
                    {(selected.verificationHistory ?? []).map((v: any) => (
                      <li key={v.id}>{v.method.replace(/_/g, ' ')}: {v.result} · {String(v.created_at).slice(0, 10)}{v.notes ? ` · ${v.notes}` : ''}</li>
                    ))}
                  </ul>
                </>
              )}
              <div className="mk-card-actions">
                <button type="button" className="mk-btn primary" onClick={() => enquire(selected)}>Send enquiry</button>
                {!loggedIn && <Link to={ROUTES.LOGIN} className="mk-btn ghost">Sign in to enquire</Link>}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
