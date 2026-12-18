import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { clearToken, getToken, platformApi } from '@/lib/platformApi';
import { formatPrice } from '@/lib/format';
import './portal.css';

type TabKey = 'tenant' | 'owner' | 'admin';

interface Notice {
  kind: 'ok' | 'error';
  text: string;
}

function money(value: unknown): string {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? formatPrice(amount) : 'UGX 0';
}

function badgeClass(status: unknown): string {
  const value = String(status ?? '');
  if (['paid', 'successful', 'confirmed', 'active', 'approved', 'completed', 'held', 'matched'].includes(value)) return 'portal-badge ok';
  if (['pending', 'awaiting_approval', 'under_review', 'processing', 'past_due', 'submitted', 'due', 'partially_paid', 'requested', 'draft'].includes(value)) return 'portal-badge warn';
  if (['failed', 'cancelled', 'rejected', 'declined', 'overdue', 'void', 'mismatch'].includes(value)) return 'portal-badge bad';
  return 'portal-badge';
}

export function PortalPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<any>(null);
  const [tab, setTab] = useState<TabKey>('tenant');
  const [loading, setLoading] = useState<boolean>(() => Boolean(getToken()));
  const [notice, setNotice] = useState<Notice | null>(null);
  const [data, setData] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [propForm, setPropForm] = useState({
    name: '',
    propertyType: 'apartment',
    town: '',
    rentalModel: 'both',
    nightlyRate: '',
    monthlyRate: '',
    cleaningFee: '',
    securityDeposit: '',
    maxGuests: '',
  });
  const [maintForm, setMaintForm] = useState({ propertyId: '', category: 'general', description: '', priority: 'normal' });
  const [agreementForm, setAgreementForm] = useState({ agreementType: 'rent_collection', propertyId: '', rateBp: '' });
  const [ruleDrafts, setRuleDrafts] = useState<Record<string, string>>({});

  const say = (kind: Notice['kind'], text: string) => setNotice({ kind, text });

  const applyMe = useCallback((payload: any) => {
    setMe(payload);
    const roles: string[] = payload?.user?.roles ?? [];
    const staff = roles.some((role) => ['super_admin', 'operations_admin', 'finance_admin', 'property_manager'].includes(role));
    const owner = roles.some((role) => ['owner', 'host'].includes(role));
    const initial: TabKey = staff ? 'admin' : owner ? 'owner' : 'tenant';
    setTab((current) => (staff && current === 'admin') || (owner && current === 'owner') ? current : initial);
  }, []);

  const loadTab = useCallback(async (key: TabKey) => {
    setLoading(true);
    try {
      if (key === 'tenant') {
        const [meRes, apps, bookings, invoices, maintenance, deposits, leases] = await Promise.all([
          platformApi.me(),
          platformApi.get('/tenant-applications'),
          platformApi.get('/bookings'),
          platformApi.get('/invoices'),
          platformApi.get('/maintenance'),
          platformApi.get('/deposits'),
          platformApi.get('/leases'),
        ]);
        if (meRes.ok) applyMe(meRes.data);
        setData({
          apps: apps.ok ? apps.data.results ?? [] : [],
          bookings: bookings.ok ? bookings.data.results ?? [] : [],
          invoices: invoices.ok ? invoices.data.results ?? [] : [],
          maintenance: maintenance.ok ? maintenance.data.results ?? [] : [],
          deposits: deposits.ok ? deposits.data.results ?? [] : [],
          leases: leases.ok ? leases.data.results ?? [] : [],
        });
      } else if (key === 'owner') {
        const [properties, bookings, apps, invoices, commissions, agreements, subscription, statements, payouts, maintenance] = await Promise.all([
          platformApi.get('/owner/properties'),
          platformApi.get('/bookings'),
          platformApi.get('/tenant-applications'),
          platformApi.get('/invoices'),
          platformApi.get('/commissions'),
          platformApi.get('/management-agreements'),
          platformApi.get('/owner/subscription'),
          platformApi.get('/owner-statements'),
          platformApi.get('/payouts'),
          platformApi.get('/maintenance'),
        ]);
        setData({
          properties: properties.ok ? properties.data ?? [] : [],
          bookings: bookings.ok ? bookings.data.results ?? [] : [],
          apps: apps.ok ? apps.data.results ?? [] : [],
          invoices: invoices.ok ? invoices.data.results ?? [] : [],
          commissions: commissions.ok ? commissions.data.results ?? [] : [],
          agreements: agreements.ok ? agreements.data ?? [] : [],
          subscription: subscription.ok ? subscription.data : null,
          statements: statements.ok ? statements.data ?? [] : [],
          payouts: payouts.ok ? payouts.data ?? [] : [],
          maintenance: maintenance.ok ? maintenance.data ?? [] : [],
        });
      } else {
        const [dashboard, rules, payments, payouts, refunds, audit, discoveryDash, connectors, discoveryItems, adminDemand] = await Promise.all([
          platformApi.get('/admin/dashboard'),
          platformApi.get('/admin/billing-rules'),
          platformApi.get('/payments?status=pending&pageSize=50'),
          platformApi.get('/payouts'),
          platformApi.get('/refunds'),
          platformApi.get('/admin/audit-logs?pageSize=20'),
          platformApi.get('/admin/discovery/dashboard'),
          platformApi.get('/admin/discovery/connectors'),
          platformApi.get('/admin/discovery/items?pageSize=50'),
          platformApi.get('/admin/demand?status=active'),
        ]);
        const ruleList = rules.ok ? rules.data ?? [] : [];
        setRuleDrafts(Object.fromEntries(ruleList.map((rule: any) => [rule.id, String(rule.value)])));
        setData({
          dashboard: dashboard.ok ? dashboard.data : null,
          rules: ruleList,
          payments: payments.ok ? payments.data.results ?? [] : [],
          payouts: payouts.ok ? payouts.data ?? [] : [],
          refunds: refunds.ok ? refunds.data ?? [] : [],
          audit: audit.ok ? audit.data : { logs: [], pricingChanges: [] },
          discoveryDash: discoveryDash.ok ? discoveryDash.data : null,
          connectors: connectors.ok ? connectors.data.connectors ?? [] : [],
          discoveryItems: discoveryItems.ok ? discoveryItems.data.items ?? [] : [],
          adminDemand: adminDemand.ok ? adminDemand.data.requirements ?? [] : [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, [applyMe]);

  const refresh = useCallback(() => loadTab(tab), [loadTab, tab]);

  useEffect(() => {
    if (!getToken()) return;
    platformApi.me().then((res) => {
      if (!res.ok) {
        if (res.status === 401) return;
        say('error', res.error);
        return;
      }
      applyMe(res.data);
      const roles: string[] = res.data?.user?.roles ?? [];
      const staff = roles.some((role) => ['super_admin', 'operations_admin', 'finance_admin', 'property_manager'].includes(role));
      const owner = roles.some((role) => ['owner', 'host'].includes(role));
      loadTab(staff ? 'admin' : owner ? 'owner' : 'tenant');
    });
  }, [applyMe, loadTab]);

  const switchTab = (key: TabKey) => {
    setTab(key);
    setNotice(null);
    loadTab(key);
  };

  async function run(label: string, task: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(label);
    setNotice(null);
    try {
      const result = await task();
      if (!result.ok) say('error', result.error ?? 'The action failed.');
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    await platformApi.logout();
    clearToken();
    navigate(ROUTES.HOME, { replace: true });
  }

  async function payInvoice(invoice: any) {
    const phone = window.prompt('Enter the mobile money phone number (for example +256700000000):', me?.user?.phone ?? '');
    if (!phone) return;
    await run('pay', async () => {
      const res = await platformApi.post('/payments/initiate', { invoiceId: invoice.id, phoneNumber: phone });
      if (!res.ok) return res;
      const b = res.data.breakdown;
      const provider = res.data.provider;
      say(
        'ok',
        `Payment ${res.data.paymentReference} started (${String(res.data.status)}). Invoice ${money(b.invoiceAmount)}, fee ${money(b.convenienceFee)}, deposit ${money(b.depositPortion)}, total ${money(b.total)}. ${provider?.message ?? ''}`,
      );
      return { ok: true };
    });
  }

  async function verifyPayment(paymentId: string) {
    await run('verify', async () => {
      const res = await platformApi.post(`/payments/${paymentId}/verify`, {});
      if (!res.ok) return res;
      say(res.data.status === 'successful' ? 'ok' : 'error', res.data.status === 'successful' ? 'Payment confirmed by verification.' : `Payment status: ${res.data.status}`);
      return { ok: true };
    });
  }

  if (!getToken()) {
    return (
      <>
        <NavBar showPostButton={false} />
        <main className="portal-shell container">
          <div className="portal-card portal-login-box">
            <h1>Sign in to your portal</h1>
            <p className="portal-sub">Tenants, owners and administrators sign in with one account.</p>
            <div className="portal-row">
              <Link className="portal-btn primary" to={ROUTES.LOGIN}>Sign in</Link>
              <Link className="portal-btn ghost" to={ROUTES.REGISTER}>Create account</Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const roles: string[] = me?.user?.roles ?? [];
  const canOwner = roles.some((role) => ['owner', 'host', 'super_admin', 'operations_admin', 'property_manager'].includes(role));
  const canAdmin = roles.some((role) => ['super_admin', 'operations_admin', 'finance_admin', 'property_manager'].includes(role));

  return (
    <>
      <NavBar showPostButton={false} />
      <main className="portal-shell container">
        <div className="portal-head">
          <div>
            <h1>ERIKOT PROPERTIES</h1>
            <p className="portal-sub">
              {me?.user?.displayName ?? me?.user?.email ?? 'Portal'} · {roles.join(', ') || 'member'}
            </p>
          </div>
          <div className="portal-actions">
            <Link className="portal-btn ghost" to={ROUTES.EXPLORE}>Find property</Link>
            <button type="button" className="portal-btn ghost" onClick={logout}>Sign out</button>
          </div>
        </div>

        <div className="portal-tabs" role="tablist">
          <button type="button" className={`portal-tab ${tab === 'tenant' ? 'active' : ''}`} onClick={() => switchTab('tenant')}>Tenant & Guest</button>
          {canOwner && <button type="button" className={`portal-tab ${tab === 'owner' ? 'active' : ''}`} onClick={() => switchTab('owner')}>Owner</button>}
          {canAdmin && <button type="button" className={`portal-tab ${tab === 'admin' ? 'active' : ''}`} onClick={() => switchTab('admin')}>Administration</button>}
        </div>

        {notice && <div className={`portal-message ${notice.kind === 'error' ? 'error' : ''}`}>{notice.text}</div>}

        {loading && <div className="portal-card">Loading…</div>}

        {!loading && tab === 'tenant' && (
          <div className="portal-grid two">
            <section className="portal-card">
              <h2>My bookings</h2>
              <ul className="portal-list">
                {(data.bookings ?? []).map((b: any) => (
                  <li key={b.id} className="portal-item">
                    <div className="portal-item-head">
                      <span>{b.property_name} · {b.booking_reference}</span>
                      <span className={badgeClass(b.status)}>{String(b.status).replace(/_/g, ' ')}</span>
                    </div>
                    <div className="portal-meta">{b.check_in} to {b.check_out} · {money(b.total_guest_charge)} · payment {b.payment_status}</div>
                    <div className="portal-row">
                      {b.invoice_id && b.payment_status !== 'paid' && (
                        <button type="button" className="portal-btn primary" disabled={busy === 'pay'} onClick={() => payInvoice({ id: b.invoice_id })}>Pay with MarzPay</button>
                      )}
                      {b.status === 'confirmed' && (
                        <button type="button" className="portal-btn ghost" disabled={busy === 'cancel'} onClick={() => run('cancel', () => platformApi.patch(`/bookings/${b.id}`, { action: 'cancel', reason: 'Guest cancelled' }))}>Cancel booking</button>
                      )}
                    </div>
                  </li>
                ))}
                {(data.bookings ?? []).length === 0 && <li className="portal-meta">No bookings yet. <Link to={ROUTES.EXPLORE}>Find a short stay</Link>.</li>}
              </ul>
            </section>

            <section className="portal-card">
              <h2>My invoices & receipts</h2>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead><tr><th>Invoice</th><th>Type</th><th>Total</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {(data.invoices ?? []).map((inv: any) => (
                      <tr key={inv.id}>
                        <td><span className="portal-code">{inv.invoice_number}</span></td>
                        <td>{inv.invoice_type}</td>
                        <td>{money(inv.total)}</td>
                        <td><span className={badgeClass(inv.status)}>{inv.status}</span></td>
                        <td>
                          {Number(inv.total) > Number(inv.amount_paid) && ['issued', 'partially_paid', 'overdue'].includes(String(inv.status)) && (
                            <button type="button" className="portal-btn primary" disabled={busy === 'pay'} onClick={() => payInvoice(inv)}>Pay</button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(data.invoices ?? []).length === 0 && <tr><td colSpan={5} className="portal-meta">No invoices yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="portal-card">
              <h2>My tenancy</h2>
              <ul className="portal-list">
                {(data.leases ?? []).map((lease: any) => (
                  <li key={lease.id} className="portal-item">
                    <div className="portal-item-head">
                      <span>{lease.property_name} {lease.unit_number ? `· Unit ${lease.unit_number}` : ''}</span>
                      <span className={badgeClass(lease.status)}>{lease.status}</span>
                    </div>
                    <div className="portal-meta">
                      {money(lease.rent_amount)} {lease.billing_frequency} · {lease.start_date} to {lease.end_date} · agreement {lease.agreement_number}
                    </div>
                  </li>
                ))}
                {(data.leases ?? []).length === 0 && <li className="portal-meta">No active tenancy yet.</li>}
              </ul>
              <h3>My applications</h3>
              <ul className="portal-list">
                {(data.apps ?? []).map((app: any) => (
                  <li key={app.id} className="portal-item">
                    <div className="portal-item-head"><span>{app.property_name}</span><span className={badgeClass(app.status)}>{String(app.status).replace(/_/g, ' ')}</span></div>
                    <div className="portal-meta">Move-in {app.desired_move_in ?? '—'} · {app.occupants} occupant(s)</div>
                  </li>
                ))}
                {(data.apps ?? []).length === 0 && <li className="portal-meta">No applications yet.</li>}
              </ul>
            </section>

            <section className="portal-card">
              <h2>Maintenance requests</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run('maintenance', () => platformApi.post('/maintenance', maintForm));
                }}
              >
                <div className="portal-field">
                  <label htmlFor="maint-property">Property</label>
                  <select id="maint-property" className="portal-select" value={maintForm.propertyId} onChange={(e) => setMaintForm((f) => ({ ...f, propertyId: e.target.value }))} required>
                    <option value="">Select your leased property</option>
                    {Array.from(new Map((data.leases ?? []).map((l: any) => [l.property_id, l.property_name])).entries()).map(([id, name]) => (
                      <option key={String(id)} value={String(id)}>{String(name)}</option>
                    ))}
                  </select>
                </div>
                <div className="portal-form-grid">
                  <div className="portal-field">
                    <label htmlFor="maint-category">Category</label>
                    <select id="maint-category" className="portal-select" value={maintForm.category} onChange={(e) => setMaintForm((f) => ({ ...f, category: e.target.value }))}>
                      {['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'internet', 'appliances', 'general'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="portal-field">
                    <label htmlFor="maint-priority">Priority</label>
                    <select id="maint-priority" className="portal-select" value={maintForm.priority} onChange={(e) => setMaintForm((f) => ({ ...f, priority: e.target.value }))}>
                      {['low', 'normal', 'high', 'urgent'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div className="portal-field">
                  <label htmlFor="maint-desc">Problem description</label>
                  <textarea id="maint-desc" className="portal-textarea" value={maintForm.description} onChange={(e) => setMaintForm((f) => ({ ...f, description: e.target.value }))} required />
                </div>
                <button type="submit" className="portal-btn primary" disabled={busy === 'maintenance'}>Submit request (free)</button>
              </form>
              <ul className="portal-list">
                {(data.maintenance ?? []).map((m: any) => (
                  <li key={m.id} className="portal-item">
                    <div className="portal-item-head"><span>{m.request_number} · {m.category}</span><span className={badgeClass(m.status)}>{String(m.status).replace(/_/g, ' ')}</span></div>
                    <div className="portal-meta">{m.description}</div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {!loading && tab === 'owner' && (
          <>
            <div className="portal-card" style={{ marginBottom: 16 }}>
              <h2>Subscription</h2>
              <p className="portal-meta">
                Current plan: <strong>{data.subscription?.current?.plan_name ?? 'Basic Owner (free)'}</strong>
                {data.subscription?.current ? ` · renews ${String(data.subscription.current.ends_at).slice(0, 10)}` : ''}
              </p>
              <div className="portal-row">
                {(data.subscription?.plans ?? []).map((plan: any) => (
                  <button
                    key={plan.id}
                    type="button"
                    className="portal-btn ghost"
                    disabled={busy === 'subscribe'}
                    onClick={() => run('subscribe', () => platformApi.post('/owner/subscriptions', { planCode: plan.code, billingCycle: 'monthly' }))}
                  >
                    {plan.name} · {money(plan.monthlyPrice)}/month
                  </button>
                ))}
              </div>
            </div>
            <div className="portal-grid two">
              <section className="portal-card">
                <h2>My properties</h2>
                <ul className="portal-list">
                  {(data.properties ?? []).map((p: any) => (
                    <li key={p.id} className="portal-item">
                      <div className="portal-item-head">
                        <span>{p.name}</span>
                        <span className={badgeClass(p.status)}>{p.status}</span>
                      </div>
                      <div className="portal-meta">
                        <span className="portal-code">{p.reference}</span> · {p.property_type} · {p.rental_model.replace('_', ' ')}
                        {p.nightly_rate ? ` · ${money(p.nightly_rate)}/night` : ''}{p.monthly_rate ? ` · ${money(p.monthly_rate)}/month` : ''}
                        {' '}· {p.town_name ?? p.district ?? 'Uganda'} · units {p.unit_count ?? 0} · active bookings {p.active_bookings ?? 0}
                      </div>
                      <div className="portal-row">
                        {p.status !== 'active' && (
                          <button type="button" className="portal-btn primary" disabled={busy === 'publish'} onClick={() => run('publish', () => platformApi.patch(`/properties/${p.id}`, { status: 'active' }))}>Publish</button>
                        )}
                        {p.status === 'active' && (
                          <button type="button" className="portal-btn ghost" disabled={busy === 'unpublish'} onClick={() => run('unpublish', () => platformApi.patch(`/properties/${p.id}`, { status: 'inactive' }))}>Unpublish</button>
                        )}
                        <button
                          type="button"
                          className="portal-btn ghost"
                          disabled={busy === 'unit'}
                          onClick={() => {
                            const unitNumber = window.prompt('Unit number or name:');
                            if (!unitNumber) return;
                            const rent = window.prompt('Monthly rent (UGX):', '500000');
                            run('unit', () => platformApi.post(`/properties/${p.id}/units`, { unitNumber, rentAmount: Number(rent ?? 0) }));
                          }}
                        >
                          Add unit
                        </button>
                        <button
                          type="button"
                          className="portal-btn ghost"
                          disabled={busy === 'ical'}
                          onClick={() => {
                            const icalUrl = window.prompt('Airbnb / Booking.com / VRBO iCal URL:');
                            if (!icalUrl) return;
                            run('ical', async () => {
                              const created = await platformApi.post('/calendar/connections', { propertyId: p.id, channel: 'airbnb', icalUrl });
                              if (!created.ok) return created;
                              return platformApi.post(`/calendar/connections/${created.data.id}/sync`, {});
                            });
                          }}
                        >
                          Sync iCal
                        </button>
                      </div>
                    </li>
                  ))}
                  {(data.properties ?? []).length === 0 && <li className="portal-meta">No properties yet. Add one below.</li>}
                </ul>

                <h3>Add a property</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run('property', async () => {
                      const created = await platformApi.post('/properties', {
                        ...propForm,
                        nightlyRate: propForm.nightlyRate ? Number(propForm.nightlyRate) : undefined,
                        monthlyRate: propForm.monthlyRate ? Number(propForm.monthlyRate) : undefined,
                        cleaningFee: propForm.cleaningFee ? Number(propForm.cleaningFee) : 0,
                        securityDeposit: propForm.securityDeposit ? Number(propForm.securityDeposit) : 0,
                        maxGuests: propForm.maxGuests ? Number(propForm.maxGuests) : undefined,
                      });
                      if (!created.ok) return created;
                      say('ok', `Property ${created.data.reference} created as a draft. Publish it when ready.`);
                      return { ok: true };
                    });
                  }}
                >
                  <div className="portal-form-grid">
                    <div className="portal-field">
                      <label htmlFor="prop-name">Property name</label>
                      <input id="prop-name" className="portal-input" value={propForm.name} onChange={(e) => setPropForm((f) => ({ ...f, name: e.target.value }))} required />
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-type">Property type</label>
                      <select id="prop-type" className="portal-select" value={propForm.propertyType} onChange={(e) => setPropForm((f) => ({ ...f, propertyType: e.target.value }))}>
                        {['apartment', 'residential-house', 'bedsitter', 'single-room', 'furnished-apartment', 'holiday-home', 'guest-house', 'hostel', 'office', 'shop', 'warehouse', 'commercial-building', 'hotel-lodge'].map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-town">Town / district</label>
                      <input id="prop-town" className="portal-input" value={propForm.town} onChange={(e) => setPropForm((f) => ({ ...f, town: e.target.value }))} required />
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-model">Rental model</label>
                      <select id="prop-model" className="portal-select" value={propForm.rentalModel} onChange={(e) => setPropForm((f) => ({ ...f, rentalModel: e.target.value }))}>
                        <option value="long_term">Long-term only</option>
                        <option value="short_term">Short-stay only</option>
                        <option value="both">Long-term and short-stay</option>
                      </select>
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-nightly">Nightly rate (UGX)</label>
                      <input id="prop-nightly" className="portal-input" inputMode="numeric" value={propForm.nightlyRate} onChange={(e) => setPropForm((f) => ({ ...f, nightlyRate: e.target.value }))} />
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-monthly">Monthly rate (UGX)</label>
                      <input id="prop-monthly" className="portal-input" inputMode="numeric" value={propForm.monthlyRate} onChange={(e) => setPropForm((f) => ({ ...f, monthlyRate: e.target.value }))} />
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-clean">Cleaning fee (UGX)</label>
                      <input id="prop-clean" className="portal-input" inputMode="numeric" value={propForm.cleaningFee} onChange={(e) => setPropForm((f) => ({ ...f, cleaningFee: e.target.value }))} />
                    </div>
                    <div className="portal-field">
                      <label htmlFor="prop-deposit">Security deposit (UGX)</label>
                      <input id="prop-deposit" className="portal-input" inputMode="numeric" value={propForm.securityDeposit} onChange={(e) => setPropForm((f) => ({ ...f, securityDeposit: e.target.value }))} />
                    </div>
                  </div>
                  <button type="submit" className="portal-btn primary" disabled={busy === 'property'}>Create property</button>
                </form>
              </section>

              <section className="portal-card">
                <h2>Bookings & applications</h2>
                <ul className="portal-list">
                  {(data.bookings ?? []).map((b: any) => (
                    <li key={b.id} className="portal-item">
                      <div className="portal-item-head">
                        <span>{b.property_name} · {b.booking_reference}</span>
                        <span className={badgeClass(b.status)}>{String(b.status).replace(/_/g, ' ')}</span>
                      </div>
                      <div className="portal-meta">{b.guest_name} · {b.check_in} to {b.check_out} · {money(b.total_guest_charge)} · payment {b.payment_status}</div>
                      <div className="portal-row">
                        {b.status === 'awaiting_approval' && (
                          <>
                            <button type="button" className="portal-btn primary" disabled={busy === 'approve'} onClick={() => run('approve', () => platformApi.patch(`/bookings/${b.id}`, { action: 'approve' }))}>Approve</button>
                            <button type="button" className="portal-btn ghost" disabled={busy === 'decline'} onClick={() => run('decline', () => platformApi.patch(`/bookings/${b.id}`, { action: 'decline', reason: 'Not available' }))}>Decline</button>
                          </>
                        )}
                        {b.status === 'confirmed' && (
                          <button type="button" className="portal-btn ghost" disabled={busy === 'checkin'} onClick={() => run('checkin', () => platformApi.patch(`/bookings/${b.id}`, { action: 'check_in' }))}>Check in</button>
                        )}
                        {b.status === 'checked_in' && (
                          <button type="button" className="portal-btn ghost" disabled={busy === 'checkout'} onClick={() => run('checkout', () => platformApi.patch(`/bookings/${b.id}`, { action: 'check_out' }))}>Check out</button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <h3>Tenant applications</h3>
                <ul className="portal-list">
                  {(data.apps ?? []).map((app: any) => (
                    <li key={app.id} className="portal-item">
                      <div className="portal-item-head"><span>{app.tenant_name} · {app.property_name}</span><span className={badgeClass(app.status)}>{String(app.status).replace(/_/g, ' ')}</span></div>
                      <div className="portal-meta">Move-in {app.desired_move_in ?? '—'} · {app.occupants} occupant(s) · income {money(app.income_declared)}</div>
                      {['submitted', 'under_review', 'awaiting_information'].includes(String(app.status)) && (
                        <div className="portal-row">
                          <button type="button" className="portal-btn primary" disabled={busy === 'app-ok'} onClick={() => run('app-ok', () => platformApi.patch(`/tenant-applications/${app.id}`, { status: 'approved' }))}>Approve</button>
                          <button type="button" className="portal-btn ghost" disabled={busy === 'app-no'} onClick={() => run('app-no', () => platformApi.patch(`/tenant-applications/${app.id}`, { status: 'rejected', rejectionReason: 'Documents not sufficient' }))}>Reject</button>
                        </div>
                      )}
                    </li>
                  ))}
                  {(data.apps ?? []).length === 0 && <li className="portal-meta">No applications.</li>}
                </ul>
              </section>

              <section className="portal-card">
                <h2>Invoices & rent collection</h2>
                <div className="portal-table-wrap">
                  <table className="portal-table">
                    <thead><tr><th>Invoice</th><th>Type</th><th>Total</th><th>Paid</th><th>Status</th></tr></thead>
                    <tbody>
                      {(data.invoices ?? []).map((inv: any) => (
                        <tr key={inv.id}>
                          <td><span className="portal-code">{inv.invoice_number}</span></td>
                          <td>{inv.invoice_type}</td>
                          <td>{money(inv.total)}</td>
                          <td>{money(inv.amount_paid)}</td>
                          <td><span className={badgeClass(inv.status)}>{inv.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="portal-card">
                <h2>Agreements, commissions & payouts</h2>
                <ul className="portal-list">
                  {(data.agreements ?? []).map((a: any) => (
                    <li key={a.id} className="portal-item">
                      <div className="portal-item-head"><span>{a.agreement_type.replace(/_/g, ' ')}</span><span className={badgeClass(a.status)}>{a.status}</span></div>
                      <div className="portal-meta">{a.property_name ?? 'All properties'} · rate {(Number(a.rate_bp) / 100).toFixed(2)}% · fixed {money(a.fixed_fee)} · from {a.effective_from}</div>
                    </li>
                  ))}
                </ul>
                <form
                  className="portal-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run('agreement', () => platformApi.post('/management-agreements', {
                      agreementType: agreementForm.agreementType,
                      propertyId: agreementForm.propertyId || undefined,
                      rateBp: agreementForm.rateBp ? Number(agreementForm.rateBp) : undefined,
                    }));
                  }}
                >
                  <select className="portal-select" style={{ maxWidth: 200 }} value={agreementForm.agreementType} onChange={(e) => setAgreementForm((f) => ({ ...f, agreementType: e.target.value }))}>
                    <option value="rent_collection">Rent collection</option>
                    <option value="full_management">Full management</option>
                    <option value="tenant_placement">Tenant placement</option>
                    <option value="featured_listing">Featured listing</option>
                    <option value="inspection">Inspection</option>
                  </select>
                  <select className="portal-select" style={{ maxWidth: 200 }} value={agreementForm.propertyId} onChange={(e) => setAgreementForm((f) => ({ ...f, propertyId: e.target.value }))}>
                    <option value="">All my properties</option>
                    {(data.properties ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <input className="portal-input" style={{ maxWidth: 150 }} placeholder="Rate in % (e.g. 4)" value={agreementForm.rateBp} onChange={(e) => setAgreementForm((f) => ({ ...f, rateBp: e.target.value }))} />
                  <button type="submit" className="portal-btn primary" disabled={busy === 'agreement'}>Agree to service</button>
                </form>
                <p className="portal-meta">Rates are stored in basis points. Enter 4 for 4%, or 400 for 400 basis points if you use the API directly.</p>
                <h3>Commissions</h3>
                <ul className="portal-list">
                  {(data.commissions ?? []).slice(0, 20).map((c: any) => (
                    <li key={c.id} className="portal-item">
                      <div className="portal-item-head"><span>{c.commission_type.replace(/_/g, ' ')}</span><span>{money(c.amount)}</span></div>
                      <div className="portal-meta">Basis {money(c.basis_amount)} · rate {(Number(c.rate_bp) / 100).toFixed(2)}% · period {c.period ?? '—'} · {c.status}</div>
                    </li>
                  ))}
                  {(data.commissions ?? []).length === 0 && <li className="portal-meta">No commissions yet.</li>}
                </ul>
                <h3>Statements</h3>
                <ul className="portal-list">
                  {(data.statements ?? []).map((s: any) => (
                    <li key={s.id} className="portal-item">
                      <div className="portal-item-head"><span>{s.statement_number}</span><span>{money(s.net_payout)}</span></div>
                      <div className="portal-meta">{s.period_start} to {s.period_end} · gross rent {money(s.gross_rent)} · short-stay {money(s.gross_short_stay)} · fees {money(s.commissions_total)} · expenses {money(s.expenses_total)}</div>
                    </li>
                  ))}
                  {(data.statements ?? []).length === 0 && <li className="portal-meta">No statements yet.</li>}
                </ul>
                <h3>Payouts</h3>
                <ul className="portal-list">
                  {(data.payouts ?? []).map((p: any) => (
                    <li key={p.id} className="portal-item">
                      <div className="portal-item-head"><span>{p.payout_reference}</span><span className={badgeClass(p.status)}>{p.status}</span></div>
                      <div className="portal-meta">{money(p.amount)} · {p.payout_method} · created {String(p.created_at).slice(0, 10)}</div>
                    </li>
                  ))}
                  {(data.payouts ?? []).length === 0 && <li className="portal-meta">No payouts yet.</li>}
                </ul>
              </section>
            </div>
          </>
        )}

        {!loading && tab === 'admin' && data.dashboard && (
          <div className="portal-grid">
            <section className="portal-card">
              <h2>Revenue overview</h2>
              <div className="portal-stats">
                <div className="portal-stat"><strong>{money(data.dashboard.revenueTotal)}</strong><span>Confirmed collections</span></div>
                <div className="portal-stat"><strong>{money(data.dashboard.commissions)}</strong><span>Platform commissions</span></div>
                <div className="portal-stat"><strong>{money(data.dashboard.subscriptionsRevenue)}</strong><span>Subscription revenue</span></div>
                <div className="portal-stat"><strong>{money(data.dashboard.outstandingInvoices)}</strong><span>Outstanding invoices</span></div>
                <div className="portal-stat"><strong>{data.dashboard.properties.active} / {data.dashboard.properties.total}</strong><span>Active / total properties</span></div>
                <div className="portal-stat"><strong>{data.dashboard.tenants.active}</strong><span>Active tenants</span></div>
                <div className="portal-stat"><strong>{data.dashboard.owners.total}</strong><span>Owners</span></div>
                <div className="portal-stat"><strong>{data.dashboard.occupancy.rate}%</strong><span>Occupancy ({data.dashboard.occupancy.unitsOccupied}/{data.dashboard.occupancy.unitsTotal} units)</span></div>
                <div className="portal-stat"><strong>{data.dashboard.bookings.active}</strong><span>Short-stay bookings</span></div>
                <div className="portal-stat"><strong>{data.dashboard.failedPayments.count}</strong><span>Failed payments</span></div>
                <div className="portal-stat"><strong>{money(data.dashboard.payouts.pendingTotal)}</strong><span>Pending payouts</span></div>
                <div className="portal-stat"><strong>{data.dashboard.marzpay.configured ? 'Configured' : data.dashboard.marzpay.testMode ? 'Test mode' : 'Not configured'}</strong><span>MarzPay</span></div>
              </div>
              <h3>Revenue by type</h3>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead><tr><th>Type</th><th>Count</th><th>Total</th></tr></thead>
                  <tbody>
                    {Object.entries(data.dashboard.revenueByType ?? {}).map(([type, row]: [string, any]) => (
                      <tr key={type}><td>{type}</td><td>{row.count}</td><td>{money(row.total)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3>Trial balance</h3>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead><tr><th>Code</th><th>Account</th><th>Debits</th><th>Credits</th></tr></thead>
                  <tbody>
                    {(data.dashboard.ledgerTrialBalance ?? []).map((row: any) => (
                      <tr key={row.code}><td>{row.code}</td><td>{row.name}</td><td>{money(row.debits)}</td><td>{money(row.credits)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="portal-card">
              <h2>Billing rules</h2>
              <p className="portal-meta">Every change needs a reason and is logged. Existing invoices keep the rates saved when they were created.</p>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead><tr><th>Code</th><th>Label</th><th>Type</th><th>Value</th><th>Active</th><th /></tr></thead>
                  <tbody>
                    {(data.rules ?? []).map((rule: any) => (
                      <tr key={rule.id}>
                        <td><span className="portal-code">{rule.code}</span></td>
                        <td>{rule.label}</td>
                        <td>{rule.charge_type}</td>
                        <td>
                          <input
                            className="portal-input"
                            style={{ maxWidth: 110, minHeight: 30 }}
                            value={ruleDrafts[rule.id] ?? String(rule.value)}
                            onChange={(e) => setRuleDrafts((prev) => ({ ...prev, [rule.id]: e.target.value }))}
                          />
                        </td>
                        <td>{rule.is_active ? 'yes' : 'no'}</td>
                        <td>
                          <button
                            type="button"
                            className="portal-btn primary"
                            disabled={busy === `rule-${rule.id}`}
                            onClick={() => {
                              const reason = window.prompt(`Reason for changing ${rule.label}:`);
                              if (!reason) return;
                              run(`rule-${rule.id}`, () => platformApi.patch(`/admin/billing-rules/${rule.id}`, { value: Number(ruleDrafts[rule.id]), reason }));
                            }}
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="portal-meta">Percentages use basis points: 100 = 1%, 500 = 5%, 1000 = 10%.</p>
            </section>

            <section className="portal-card">
              <h2>Pending payments & payouts</h2>
              <ul className="portal-list">
                {(data.payments ?? []).map((p: any) => (
                  <li key={p.id} className="portal-item">
                    <div className="portal-item-head"><span>{p.payment_reference} · {p.payment_type}</span><span>{money(p.amount)}</span></div>
                    <div className="portal-meta">{p.phone_number} · status {p.status} · fee {money(p.convenience_fee)}</div>
                    <div className="portal-row">
                      <button type="button" className="portal-btn ghost" disabled={busy === 'verify'} onClick={() => verifyPayment(p.id)}>Verify & reconcile</button>
                    </div>
                  </li>
                ))}
                {(data.payments ?? []).length === 0 && <li className="portal-meta">No pending payments.</li>}
              </ul>
              <h3>Payouts</h3>
              <ul className="portal-list">
                {(data.payouts ?? []).filter((p: any) => ['pending', 'processing'].includes(String(p.status))).map((p: any) => (
                  <li key={p.id} className="portal-item">
                    <div className="portal-item-head"><span>{p.payout_reference}</span><span>{money(p.amount)}</span></div>
                    <div className="portal-meta">Owner {p.owner_id} · {p.payout_method} · {p.status}</div>
                    <div className="portal-row">
                      <button
                        type="button"
                        className="portal-btn primary"
                        disabled={busy === 'payout'}
                        onClick={() => {
                          const reference = window.prompt('Confirmation reference or note (required before completion):');
                          if (!reference) return;
                          run('payout', () => platformApi.patch(`/payouts/${p.id}`, { action: 'complete', confirmationReference: reference }));
                        }}
                      >
                        Mark completed
                      </button>
                      <button type="button" className="portal-btn ghost" disabled={busy === 'payout-fail'} onClick={() => run('payout-fail', () => platformApi.patch(`/payouts/${p.id}`, { action: 'fail', reason: 'Failed confirmation' }))}>Mark failed</button>
                    </div>
                  </li>
                ))}
                {(data.payouts ?? []).filter((p: any) => ['pending', 'processing'].includes(String(p.status))).length === 0 && <li className="portal-meta">No pending payouts.</li>}
              </ul>
            </section>

            <section className="portal-card portal-wide">
              <h2>Property discovery &amp; demand</h2>
              <p className="portal-meta">Discover, verify and match external listings. Unverified listings are always labelled unverified until an administrator verifies them.</p>
              <div className="portal-stats">
                <div className="portal-stat"><strong>{data.discoveryDash?.connectors?.enabled ?? 0} / {data.discoveryDash?.connectors?.total ?? 0}</strong><span>Enabled sources</span></div>
                <div className="portal-stat"><strong>{(data.connectors ?? []).length}</strong><span>Source connectors</span></div>
                <div className="portal-stat"><strong>{(data.discoveryItems ?? []).length}</strong><span>Matched listings shown</span></div>
                <div className="portal-stat"><strong>{(data.adminDemand ?? []).length}</strong><span>Active requirements</span></div>
              </div>
              <h3>Sources</h3>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead><tr><th>Source</th><th>Type</th><th>Enabled</th><th>Permission</th><th>Last run</th><th /></tr></thead>
                  <tbody>
                    {(data.connectors ?? []).map((c: any) => (
                      <tr key={c.id}>
                        <td>{c.name}<div className="portal-meta">{c.attributionName ?? ''}</div></td>
                        <td>{c.connectorType}</td>
                        <td>{c.enabled ? 'yes' : 'no'}</td>
                        <td><span className={badgeClass(c.permissionConfirmed ? 'active' : 'pending')}>{c.permissionStatus}</span></td>
                        <td>{c.lastStatus ?? 'never'} {c.lastRunAt ? String(c.lastRunAt).slice(0, 10) : ''}</td>
                        <td>
                          <button
                            type="button"
                            className="portal-btn ghost"
                            disabled={busy === `connector-${c.id}`}
                            onClick={() => run(`connector-${c.id}`, () => platformApi.post(`/admin/discovery/connectors/${c.id}/run`, {}))}
                          >
                            Run sync
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3>Listings awaiting verification / inventory</h3>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead><tr><th>Listing</th><th>Source</th><th>Price</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {(data.discoveryItems ?? []).slice(0, 30).map((item: any) => (
                      <tr key={item.id}>
                        <td>{item.title}<div className="portal-meta">{[item.neighbourhood, item.city, item.district].filter(Boolean).join(', ')}</div></td>
                        <td>{item.source?.name}</td>
                        <td>{money(item.priceAmount)}</td>
                        <td><span className={badgeClass(item.verified ? 'verified' : item.verificationStatus)}>{item.verificationStatus}</span></td>
                        <td>
                          <div className="portal-row">
                            {!item.verified && ['imported', 'verification_pending'].includes(String(item.verificationStatus)) && (
                              <button
                                type="button"
                                className="portal-btn primary"
                                disabled={busy === `verify-${item.id}`}
                                onClick={() => run(`verify-${item.id}`, () => platformApi.post(`/admin/discovery/items/${item.id}/verify`, { result: 'verified', method: 'source_check', notes: 'Verified from admin portal' }))}
                              >
                                Verify
                              </button>
                            )}
                            {item.verified && item.verificationStatus === 'verified' && (
                              <button
                                type="button"
                                className="portal-btn ghost"
                                disabled={busy === `avail-${item.id}`}
                                onClick={() => run(`avail-${item.id}`, () => platformApi.patch(`/admin/discovery/items/${item.id}`, { verificationStatus: 'available' }))}
                              >
                                Mark available
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {(data.discoveryItems ?? []).length === 0 && <tr><td colSpan={5}>No discovered listings yet.</td></tr>}
                  </tbody>
                </table>
              </div>
              <h3>Active requirements</h3>
              <ul className="portal-list">
                {(data.adminDemand ?? []).slice(0, 15).map((r: any) => (
                  <li key={r.id} className="portal-item">
                    <div className="portal-item-head"><span>{r.title ?? r.transaction_type} · {r.location ?? 'any location'}</span><span>{r.matchCount ?? 0} matches</span></div>
                    <div className="portal-meta">{r.transaction_type} · budget {r.min_budget ? money(r.min_budget) : 'any'} – {r.max_budget ? money(r.max_budget) : 'any'} · {r.status}</div>
                  </li>
                ))}
                {(data.adminDemand ?? []).length === 0 && <li className="portal-meta">No active requirements.</li>}
              </ul>
            </section>

            <section className="portal-card">
              <h2>Recent activity</h2>
              <ul className="portal-list">
                {((data.audit?.logs ?? []) as any[]).map((log: any) => (
                  <li key={log.id} className="portal-item">
                    <div className="portal-item-head"><span>{log.action}</span><span className="portal-meta">{String(log.created_at).slice(0, 16).replace('T', ' ')}</span></div>
                    <div className="portal-meta">actor {log.actor_user_id ?? 'system'} · {log.entity_type ?? ''} {log.entity_id ?? ''}</div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
