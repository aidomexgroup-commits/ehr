# Local development and Cloudflare deployment

## 1. Prerequisites
- Node.js LTS and npm (or the package manager selected by the project).
- Git.
- Cloudflare account.
- Wrangler CLI (normally installed as a project development dependency).
- Separate development, staging and production Cloudflare resources.

Verify versions:
```bash
node --version
npm --version
npx wrangler --version
```

## 2. Suggested setup
```bash
mkdir -p ~/erikot
cd ~/erikot
# Initialize the repository and create the React/Vite app and Worker
# using the currently supported official Vite and Cloudflare templates.
```

Choose and pin dependency versions. Commit the lockfile. Avoid relying on globally installed CLI tools for repeatable builds.

## 3. Local configuration
Copy `.env.example` to `.env.local` for Vite-exposed public configuration only. Variables prefixed `VITE_` are bundled into browser code and must never contain secrets.

Worker secrets should be configured with Wrangler secrets or Cloudflare dashboard secret settings. Do not commit `.dev.vars`, `.env.local`, API keys or private credentials.

## 4. Cloudflare resources
Create separate resources for each environment:
- Worker API.
- D1 database.
- R2 bucket.
- Turnstile site/key pair.
- Optional Queues and scheduled triggers.

Use explicit names such as `erikot-dev`, `erikot-staging` and `erikot-production`. Verify the selected account and resource IDs before applying production changes.

## 5. D1 migrations
Example commands (adapt database names and Wrangler version to the project):
```bash
npx wrangler d1 create erikot-dev
npx wrangler d1 migrations apply erikot-dev --local
npx wrangler d1 migrations apply erikot-dev --remote
```
Run local migrations first. Apply remote migrations to staging before production. Never use an unreviewed destructive SQL change in production.

## 6. R2
Create a private bucket per environment. Configure the Worker R2 binding. Test upload, retrieval, deletion, access control, content type, caching and image transformation pipeline before public launch.

## 7. Build and deploy
Typical workflow:
```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npx wrangler deploy --env staging
```
The exact scripts depend on the final repository. Run staging smoke tests before production. Deploy the frontend static assets using the chosen Cloudflare Pages or Workers static-assets setup; document the selected hosting mode and custom domain routing in the repository.

## 8. Release process
1. Create a feature branch.
2. Implement and test locally.
3. Review migrations and API contract changes.
4. Run typecheck, lint, unit tests and build.
5. Deploy to staging.
6. Test public search, advertiser workflow, moderation, uploads and mobile UX.
7. Review logs and error rates.
8. Obtain release approval.
9. Deploy production.
10. Run smoke tests and record release version.
11. Keep rollback instructions and prior deployment details available.

## 9. Rollback
- Frontend: redeploy the last known-good build.
- Worker: deploy the previous known-good Worker version or use the supported version rollback mechanism.
- Database: prefer forward-fix migrations. Restoring an old database snapshot may discard valid writes, so use only with an explicit recovery decision.
- R2: use object versioning or backup strategy if enabled; otherwise define retention and recovery expectations.

## 10. Domain and routing
Choose a production domain and configure DNS/Cloudflare routing only after confirming ownership. Keep API and web origins consistent with CORS and cookie settings. Enforce HTTPS and test redirects, cache behavior and SPA route fallback.

## 11. Deployment verification
- [ ] Correct Cloudflare account selected.
- [ ] Correct environment and database ID selected.
- [ ] Migrations applied successfully.
- [ ] Worker health endpoint responds.
- [ ] Public listing search works.
- [ ] Authenticated advertiser endpoints work.
- [ ] Admin endpoints reject non-admin users.
- [ ] Image uploads and reads work.
- [ ] Turnstile server validation works.
- [ ] Logs contain no secrets or sensitive payloads.
- [ ] Custom domain and HTTPS work.
