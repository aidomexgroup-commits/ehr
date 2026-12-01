# Security and privacy baseline

This document is a minimum implementation checklist, not a certification or legal opinion.

## 1. Authentication
- Hash passwords using a modern password hashing algorithm supported in the Worker runtime or a vetted authentication provider. Never store plaintext or reversible passwords.
- Use secure, HttpOnly, SameSite cookies for browser sessions.
- Set appropriate session expiry, rotation and revocation.
- Protect login, registration and recovery against brute force and credential stuffing.
- Use generic password-recovery responses to avoid account enumeration.
- Require MFA for administrators before production launch.
- Verify advertiser email or phone before allowing public listing submission, according to the chosen verification process.

## 2. Authorization
- Enforce role-based access on every protected API route.
- Enforce resource ownership for listing edits, image changes and archive actions.
- Do not trust user IDs, roles, prices or moderation state supplied by the browser.
- Separate moderator and administrator permissions where practical.
- Record sensitive actions in an audit log.

## 3. Application security
- Validate and normalize all inputs server-side.
- Use bound SQL parameters; never concatenate untrusted values into SQL.
- Apply CSRF protection for cookie-authenticated state-changing requests (SameSite cookies alone may not be sufficient).
- Restrict CORS to known application origins.
- Apply security headers and a suitable Content Security Policy.
- Enforce request body, upload size and pagination limits.
- Rate-limit authentication, upload, listing submission and report endpoints.
- Verify Turnstile tokens on the server.
- Avoid leaking stack traces, secrets or internal IDs in public errors.

## 4. File and image security
- Allowlist image formats and inspect file signatures.
- Reject HTML, SVG, scripts and arbitrary document uploads unless a separate reviewed feature is introduced.
- Generate object keys on the server.
- Store R2 objects privately by default.
- Strip EXIF GPS metadata where feasible.
- Limit images per listing and enforce byte/dimension limits.
- Prevent one advertiser from attaching another advertiser's uploaded object.
- Use safe content types and cache headers.

## 5. Privacy
- Collect only information needed to operate the marketplace.
- Explain why phone numbers and advertiser details are collected and what becomes public.
- Keep private account email, password hash, verification tokens and session identifiers out of public listing responses.
- Do not expose exact home addresses or coordinates by default.
- Establish retention and deletion procedures for closed accounts, reports and audit records.
- Do not log passwords, cookies, authorization headers, reset tokens or full sensitive form bodies.
- Provide a clear privacy notice and terms before public launch.
- Review applicable Ugandan privacy and data-protection obligations with qualified counsel.

## 6. Abuse and trust
- Provide a report listing flow.
- Make it easy to flag scams, duplicate posts, inaccurate prices and unavailable properties.
- Show transparent status labels: pending review, approved, rejected, occupied or unavailable.
- Do not use “verified landlord” or “verified property” unless criteria and evidence are defined.
- Keep moderation decisions and reasons auditable.
- Create a process for urgent reports and suspected fraud.

## 7. Production readiness checklist
- [ ] HTTPS enforced.
- [ ] Admin MFA enabled.
- [ ] Secrets stored as Worker secrets, not committed.
- [ ] D1 and R2 permissions follow least privilege.
- [ ] CORS allowlist configured.
- [ ] CSRF and rate limiting tested.
- [ ] Turnstile verified server-side.
- [ ] Upload validation and limits tested.
- [ ] Audit logging enabled.
- [ ] Privacy notice and terms published.
- [ ] Backup/export and restore process tested.
- [ ] Incident response contact and process documented.
