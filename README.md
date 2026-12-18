# Erikot Properties 

Erikot Properties is a product of **Aidomex Group Ltd**. ERIKOT PROPERTIES is a Uganda-focused
rental marketplace that prioritises affordable housing: rooms, bedsitters, self-contained
units, family homes, short stays and commercial premises.

- Telephone / WhatsApp: **0709 998 327** (`tel:+256709998327`, `https://wa.me/256709998327`)
- Email: **inquiries@erikot.site**

## Repository layout

| Path | Purpose |
| --- | --- |
| `apps/web` | React 19 + Vite frontend (public pages, search, map, listing, auth flows) |
| `worker` | Cloudflare Worker API (`/api/v1/*`) using D1 + R2 |
| `db/migrations` | D1 schema and seed migrations (additive, non-destructive) |
| `packages/shared` | Shared types (reserved) |
| `assets` | Approved brand/property images and delivery documentation |
| `wrangler.toml` | Worker, D1 and R2 configuration |

## Local development

```bash
npm install                 # root convenience scripts
npm run dev                 # starts apps/web on http://localhost:5173
```

The public site runs without the API or a login. When `VITE_API_BASE_URL` is not
reachable, public pages fall back to clearly-labelled sample content so the UX can be
reviewed; listings then show a "sample listing" notice.

Worker API:

```bash
cd worker && npm install
npx wrangler dev            # or use the deployed API via VITE_API_BASE_URL
```

## Verification

```bash
cd apps/web
npx tsc -b                  # typecheck (solution-style project; --noEmit is a no-op)
npx oxlint src              # lint
npm run build               # tsc -b && vite build
```

Worker typecheck:

```bash
apps/web/node_modules/.bin/tsc -p worker/tsconfig.json --noEmit
```

## Configuration

Frontend variables are documented in `assets/docs/.env.example`. Map tiles and
geocoding default to public OpenStreetMap/Nominatim endpoints for development only;
production must configure a licensed provider. See `assets/docs/MAPS_AND_LEGAL.md`.

## Legal documents

Terms, Privacy, Cookies, Advertiser Policy, Seeker Guidelines, Acceptable Use,
Complaints and Legal Notices are implemented as **drafts** with a visible
"Draft — pending legal review and company approval" banner. They must not be
presented as approved until reviewed by a qualified Ugandan legal professional and
the missing company details listed on each legal page are supplied.

## Deployment

Do not deploy to production without explicit authorisation. See
`assets/docs/DEPLOYMENT.md` and `assets/docs/MAPS_AND_LEGAL.md`.
