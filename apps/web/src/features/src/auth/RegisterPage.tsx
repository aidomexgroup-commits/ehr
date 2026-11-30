import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

export function RegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    displayName: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  function fieldError(field: string): string | null {
    return errors[field] ?? null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.displayName.trim()) next.displayName = 'Enter your name or business name.';
    if (form.displayName.trim().length > 80) next.displayName = 'Name must be 80 characters or fewer.';
    if (!form.phone.trim()) next.phone = 'Enter a phone number.';
    if (!form.password) next.password = 'Choose a password.';
    else if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
    if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      // In production: POST /api/v1/auth/register, then verify phone/email.
      navigate(ROUTES.LOGIN, { replace: true });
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
            <p className="auth-brand-name">Erikot House Rentals</p>
          </div>
          <h1 className="auth-title">Create an account</h1>
          <p className="auth-sub">Register as a landlord, agent or property owner to post and manage rentals.</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {errors.submit && <p className="auth-error" role="alert">{errors.submit}</p>}
            <div className="field">
              <label className="field-label" htmlFor="displayName">Name or business name</label>
              <input id="displayName" className="input" type="text" placeholder="e.g. Nsubuga Rentals" value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} maxLength={80} autocomplete="name" />
              {fieldError('displayName') && <p className="field-error">{errors.displayName}</p>}
              <p className="field-hint">This name will be shown on your listings and profile.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="phone">Phone number</label>
              <input id="phone" className="input" type="tel" placeholder="+256772123456" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} autocomplete="tel" inputMode="numeric" />
              {fieldError('phone') && <p className="field-error">{errors.phone}</p>}
              <p className="field-hint">We will use this to verify your account and publish your contact on listings you choose.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">Password</label>
              <input id="password" className="input" type="password" placeholder="At least 8 characters" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} autocomplete="new-password" />
              {fieldError('password') && <p className="field-error">{errors.password}</p>}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="confirmPassword">Confirm password</label>
              <input id="confirmPassword" className="input" type="password" placeholder="Confirm your password" value={form.confirmPassword} onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))} autocomplete="new-password" />
              {fieldError('confirmPassword') && <p className="field-error">{errors.confirmPassword}</p>}
            </div>
            <label className="field-checkbox">
              <input type="checkbox" checked={false} onChange={() => {}} />
              I understand that listings are reviewed before they become public and that I should not share someone else's property details.
            </label>
            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              {loading ? 'Creating account…' : 'Create account'}
            </button>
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
          max-width: 420px;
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
        .field-checkbox {
          display: flex;
          align-items: flex-start;
          gap: var(--space-2);
          font-size: 0.78rem;
          color: var(--color-muted);
          cursor: pointer;
        }
        .field-checkbox input {
          accent-color: var(--color-primary);
          margin-top: 2px;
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
          transition: color 120ms ease;
        }
        .auth-link:hover {
          color: var(--color-primary);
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
