import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { ROUTES } from '@/lib/config';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ contact: '' });

  function fieldError(field: string): string | null {
    return errors[field] ?? null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.contact.trim()) next.contact = 'Enter your phone number or email.';
    if (!/^\+?[\d\s\-\.\(\)]{7,100}$/.test(form.contact) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact)) {
      next.contact = 'Enter a valid phone or email.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      setSent(true);
    } catch {
      setErrors((prev) => ({ ...prev, submit: 'Reset request failed. Please try again.' }));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <>
        <NavBar showPostButton={true} />
        <main className="auth-page container">
          <div className="auth-card card">
            <div className="success-icon-lg"><Icon name="check" size={32} aria-hidden="true" /></div>
            <h1 className="auth-title">Reset link sent</h1>
            <p className="auth-sub">If the contact you entered belongs to an account, we sent a password reset link to it. Check your messages or inbox and follow the link to choose a new password.</p>
            <div className="auth-actions">
              <Link to={ROUTES.LOGIN} className="btn btn-primary">Back to sign in</Link>
              <button className="btn btn-secondary" onClick={() => setSent(false)}>Try another contact</button>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <NavBar showPostButton={true} />
      <main className="auth-page container">
        <div className="auth-card card">
          <div className="auth-brand">
            <Icon name="home" size={28} aria-hidden="true" />
            <p className="auth-brand-name">Erikot House Rentals</p>
          </div>
          <h1 className="auth-title">Reset your password</h1>
          <p className="auth-sub">Enter the phone or email you used when registering. We will send a reset link if we can find it.</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {errors.submit && <p className="auth-error" role="alert">{errors.submit}</p>}
            <div className="field">
              <label className="field-label" htmlFor="contact">Phone or email</label>
              <input id="contact" className="input" type="text" placeholder="+256772123456 or email" value={form.contact} onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))} autocomplete="username" />
              {fieldError('contact') && <p className="field-error">{errors.contact}</p>}
              <p className="field-hint">Use the same contact you used when you registered.</p>
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              {loading ? 'Sending…' : 'Send reset link'}
            </button>
          </form>

          <div className="auth-links">
            <Link to={ROUTES.LOGIN} className="auth-link">Back to sign in</Link>
            <span className="auth-sep">or</span>
            <Link to={ROUTES.REGISTER} className="auth-link">Create an account</Link>
          </div>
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
        .auth-actions {
          display: flex;
          gap: var(--space-2);
          flex-wrap: wrap;
          margin-top: var(--space-5);
          justify-content: center;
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
        .success-icon-lg {
          width: 56px;
          height: 56px;
          background: rgba(11,110,79,0.12);
          color: var(--color-primary-dark);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto var(--space-4);
        }
      `}</style>
    </>
  );
}
