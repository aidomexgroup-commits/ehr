import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';
import { platformApi, setToken } from '@/lib/platformApi';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const registered = searchParams.get('registered') === '1';
  const verified = searchParams.get('verified');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ phone: '', password: '' });

  function fieldError(field: string): string | null {
    return errors[field] ?? null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.phone.trim()) next.phone = 'Enter your phone or email.';
    if (!form.password) next.password = 'Enter your password.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    try {
      const result = await platformApi.login(form.phone.trim(), form.password);
      if (!result.ok) {
        setErrors((prev) => ({ ...prev, submit: result.error || 'Sign in failed. Please check your details and try again.' }));
        return;
      }
      setToken(result.data.token);
      navigate(ROUTES.PORTAL, { replace: true });
    } catch {
      setErrors((prev) => ({ ...prev, submit: 'Sign in failed. Please check your details and try again.' }));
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
          <h1 className="auth-title">Sign in</h1>
          <p className="auth-sub">Use your phone or email and password to continue.</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {registered && (
              <p className="auth-notice" role="status">
                Account created. Check your email for the verification link before signing in.
              </p>
            )}
            {verified === '1' && (
              <p className="auth-notice" role="status">Your email address is verified. You can sign in now.</p>
            )}
            {verified === '0' && (
              <p className="auth-error" role="alert">That verification link is invalid or has expired. Request a new account or contact support.</p>
            )}
            {errors.submit && <p className="auth-error" role="alert">{errors.submit}</p>}
            <div className="field">
              <label className="field-label" htmlFor="phone">Phone or email</label>
              <input id="phone" className="input" type="text" placeholder="+256772123456 or email" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} autoComplete="username" />
              {fieldError('phone') && <p className="field-error">{errors.phone}</p>}
              <p className="field-hint">Enter the phone or email you used when registering.</p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">Password</label>
              <input id="password" className="input" type="password" placeholder="Password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} autoComplete="current-password" />
              {fieldError('password') && <p className="field-error">{errors.password}</p>}
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="auth-links">
            <Link to={ROUTES.FORGOT_PASSWORD} className="auth-link">Forgot password?</Link>
            <span className="auth-sep">or</span>
            <Link to={ROUTES.REGISTER} className="auth-link">Create an account</Link>
          </div>
        </div>

        <div className="auth-help container">
          <h2 className="help-title">Browsing does not require an account</h2>
          <p className="help-desc">You can search rentals, view photos and videos, and contact landlords without signing in. Sign in is only needed to post properties, publish housing requests and save listings.</p>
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
          gap: var(--space-4);
        }
        .auth-error {
          background: #f7dcd9;
          color: var(--color-danger);
          padding: var(--space-3);
          border-radius: var(--radius);
          font-size: 0.875rem;
          text-align: center;
        }
        .auth-notice {
          background: #e8f4ef;
          color: var(--color-primary-dark);
          padding: var(--space-3);
          border-radius: var(--radius);
          font-size: 0.875rem;
          line-height: 1.5;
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
