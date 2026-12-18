import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { api } from '@/lib/api';
import { recordAcceptance } from '@/lib/legalConsent';

export function RegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [accountType, setAccountType] = useState<'owner' | 'tenant' | 'guest'>('owner');

  // Mandatory acceptance of the Terms and acknowledgement of the Privacy
  // Policy. Both start unchecked and are never bundled with marketing.
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acknowledgePrivacy, setAcknowledgePrivacy] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  function fieldError(field: string): string | null {
    return errors[field] ?? null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.displayName.trim()) next.displayName = 'Enter your name or business name.';
    if (form.displayName.trim().length > 80) next.displayName = 'Name must be 80 characters or fewer.';
    if (!form.email.trim()) next.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!form.phone.trim()) next.phone = 'Enter a phone number.';
    else if (!/^\+?[0-9\s-]{9,15}$/.test(form.phone.trim())) next.phone = 'Enter a valid phone number.';
    if (!form.password) next.password = 'Choose a password.';
    else if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
    if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
    if (!acceptTerms) next.acceptTerms = 'You must accept the Terms and Conditions to create an account.';
    if (!acknowledgePrivacy) next.privacy = 'Please acknowledge that you have read the Privacy Policy.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const email = form.email.trim().toLowerCase();
      const phone = form.phone.trim();

      // Create the account first. The Worker sends a verification email via
      // Resend; legal acceptance is then linked to the new account.
      const result = await api.register({
        displayName: form.displayName.trim(),
        email,
        phone,
        password: form.password,
        marketingOptIn,
        accountType,
      });

      if (!result.ok) {
        setErrors((prev) => ({ ...prev, submit: result.error || 'Registration failed. Please try again.' }));
        return;
      }

      const subjectRef = result.data.userId ?? email;
      await recordAcceptance({ documentType: 'terms', consentType: 'account_terms', subjectRef, accountOrListingRef: result.data.userId ?? null });
      await recordAcceptance({ documentType: 'privacy', consentType: 'privacy_acknowledgement', subjectRef, accountOrListingRef: result.data.userId ?? null });
      if (marketingOptIn) {
        await recordAcceptance({ documentType: 'privacy', consentType: 'marketing', subjectRef, accountOrListingRef: result.data.userId ?? null });
      }

      navigate(`${ROUTES.LOGIN}?registered=1`, { replace: true });
    } catch {
      setErrors((prev) => ({ ...prev, submit: 'Registration failed. Please try again.' }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <NavBar showPostButton={true} />
      <main className="auth-page container">
        <div className="auth-card card">
          <div className="auth-brand">
            <Icon name="home" size={32} aria-hidden="true" />
            <p className="auth-brand-name">Erikot Properties</p>
          </div>
          <h1 className="auth-title">Create an account</h1>
          <p className="auth-sub">Create a tenant, owner or guest account for ERIKOT PROPERTIES.</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {errors.submit && <p className="auth-error" role="alert">{errors.submit}</p>}
            <div className="field">
              <label className="field-label" htmlFor="accountType">I am registering as</label>
              <select id="accountType" className="input" value={accountType} onChange={(e) => setAccountType(e.target.value as 'owner' | 'tenant' | 'guest')}>
                <option value="owner">Property owner / landlord</option>
                <option value="tenant">Tenant / long-term renter</option>
                <option value="guest">Short-stay guest</option>
              </select>
              <p className="field-hint">Registration and property browsing are free.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="displayName">Name or business name</label>
              <input id="displayName" className="input" type="text" placeholder="e.g. Nsubuga Rentals" value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} maxLength={80} autoComplete="name" />
              {fieldError('displayName') && <p className="field-error">{errors.displayName}</p>}
              <p className="field-hint">This name will be shown on your listings and profile.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="email">Email address</label>
              <input id="email" className="input" type="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} autoComplete="email" inputMode="email" />
              {fieldError('email') && <p className="field-error">{errors.email}</p>}
              <p className="field-hint">We will send a verification link to this address.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="phone">Phone number</label>
              <input id="phone" className="input" type="tel" placeholder="+256709998327" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} autoComplete="tel" inputMode="tel" />
              {fieldError('phone') && <p className="field-error">{errors.phone}</p>}
              <p className="field-hint">We will use this to verify your account and publish your contact on listings you choose.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">Password</label>
              <input id="password" className="input" type="password" placeholder="At least 8 characters" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} autoComplete="new-password" />
              {fieldError('password') && <p className="field-error">{errors.password}</p>}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="confirmPassword">Confirm password</label>
              <input id="confirmPassword" className="input" type="password" placeholder="Confirm your password" value={form.confirmPassword} onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))} autoComplete="new-password" />
              {fieldError('confirmPassword') && <p className="field-error">{errors.confirmPassword}</p>}
            </div>

            <div className="legal-acceptance">
              <label className="field-checkbox">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => { setAcceptTerms(e.target.checked); if (e.target.checked && errors.acceptTerms) setErrors((prev) => ({ ...prev, acceptTerms: '' })); }}
                  aria-describedby="terms-error"
                />
                <span>
                  I have read and accept the{' '}
                  <a href={ROUTES.TERMS} target="_blank" rel="noopener noreferrer">Terms and Conditions</a>{' '}
                  and I confirm that I am authorised to advertise any property I post.
                </span>
              </label>
              {errors.acceptTerms && <p className="field-error" id="terms-error" role="alert">{errors.acceptTerms}</p>}

              <label className="field-checkbox">
                <input
                  type="checkbox"
                  checked={acknowledgePrivacy}
                  onChange={(e) => { setAcknowledgePrivacy(e.target.checked); if (e.target.checked && errors.privacy) setErrors((prev) => ({ ...prev, privacy: '' })); }}
                />
                <span>
                  I have read the{' '}
                  <a href={ROUTES.PRIVACY} target="_blank" rel="noopener noreferrer">Privacy Policy</a>{' '}
                  and understand how my personal data is used.
                </span>
              </label>
              {errors.privacy && <p className="field-error" role="alert">{errors.privacy}</p>}

              <label className="field-checkbox field-checkbox-optional">
                <input type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />
                <span>
                  (Optional) Send me occasional emails about new rentals and ERIKOT PROPERTIES updates. I can
                  unsubscribe at any time. This does not affect my account.
                </span>
              </label>
            </div>

            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              {loading ? 'Creating account…' : 'Create account'}
            </button>
            <p className="field-hint">
              These legal documents are drafts pending legal review and company approval. Your
              acceptance is recorded with the document version and timestamp.
            </p>
          </form>

          <div className="auth-links">
            <Link to={ROUTES.LOGIN} className="auth-link">Already have an account? Sign in</Link>
            <span className="auth-sep">or</span>
            <Link to={ROUTES.EXPLORE} className="auth-link">Browse rentals first</Link>
          </div>
        </div>

        <div className="auth-help container">
          <h2 className="help-title">Registration is quick and simple</h2>
          <p className="help-desc">You can start browsing rentals without an account. Registration lets you post properties, publish housing requests and save listings you like.</p>
          <Link to={ROUTES.EXPLORE} className="btn btn-secondary"><Icon name="search" size={16} aria-hidden="true" /> Browse rentals</Link>
        </div>
      </main>
      <style>{`
        .auth-page {
          padding-top: var(--space-12);
          padding-bottom: var(--space-16);
        }
        .auth-card {
          max-width: 460px;
          margin: 0 auto;
          padding: var(--space-6);
          box-shadow: var(--shadow);
        }
        .auth-brand {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: var(--space-2);
          color: var(--color-primary-dark);
          margin-bottom: var(--space-4);
        }
        .auth-brand-name {
          font-weight: 700;
          font-size: 1.05rem;
        }
        .auth-title {
          font-size: 1.4rem;
          text-align: center;
          margin-bottom: var(--space-2);
        }
        .auth-sub {
          text-align: center;
          color: var(--color-muted);
          margin-bottom: var(--space-5);
        }
        .auth-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .auth-error {
          background: #f7dcd9;
          color: var(--color-danger);
          padding: var(--space-3);
          border-radius: var(--radius);
          font-size: 0.875rem;
          text-align: center;
        }
        .field {
          display: flex;
          flex-direction: column;
        }
        .field-label {
          font-weight: 600;
          font-size: 0.9rem;
          margin-bottom: var(--space-2);
        }
        .field-hint {
          font-size: 0.75rem;
          color: var(--color-muted);
          margin-top: var(--space-2);
        }
        .legal-acceptance {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
          padding: var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          background: var(--color-bg);
        }
        .field-checkbox {
          display: flex;
          align-items: flex-start;
          gap: var(--space-2);
          font-size: 0.8rem;
          line-height: 1.5;
          color: var(--color-ink);
          cursor: pointer;
        }
        .field-checkbox input {
          accent-color: var(--color-primary);
          margin-top: 2px;
          flex: 0 0 auto;
        }
        .field-checkbox a {
          color: var(--color-primary-dark);
          font-weight: 600;
          text-decoration: underline;
        }
        .field-checkbox-optional {
          color: var(--color-muted);
          border-top: 1px dashed var(--color-border);
          padding-top: var(--space-2);
        }
        .auth-links {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: var(--space-2);
          margin-top: var(--space-5);
          font-size: 0.85rem;
          color: var(--color-muted);
        }
        .auth-link {
          color: var(--color-primary-dark);
          font-weight: 600;
        }
        .auth-link:hover {
          text-decoration: underline;
        }
        .auth-sep {
          color: var(--color-border);
        }
        .auth-help {
          margin-top: var(--space-10);
          text-align: center;
        }
        .help-title {
          font-size: 1.1rem;
          margin-bottom: var(--space-2);
        }
        .help-desc {
          color: var(--color-muted);
          max-width: 480px;
          margin: 0 auto var(--space-4);
        }
      `}</style>
    </>
  );
}
