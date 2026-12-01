# System architecture

## 1. Logical overview

```text
Browser / mobile web
  └── React + Vite application (static assets)
        ├── Public rental search and listing pages
        ├── Advertiser dashboard
        └── Admin moderation interface
                 │ HTTPS / JSON
                 ▼
        Cloudflare Worker API (TypeScript)
          ├── Authentication and authorization
          ├── Input validation and business rules
          ├── Search, listing and moderation services
          ├── Turnstile verification
          ├── D1 binding (relational data)
          ├── R2 binding (images)
          └── Optional Queues / scheduled tasks
```

## 2. Responsibilities
### React + Vite
Owns presentation, navigation, forms, accessible interactions and client-side state. It must not contain database credentials, signing secrets or privileged admin logic.

### Cloudflare Workers
Provides the API boundary. All authorization, validation, moderation rules, contact visibility rules and database writes are enforced server-side. The Worker should return predictable JSON and appropriate HTTP status codes.

### Cloudflare D1
Stores accounts, advertiser profiles, locations, property listings, media metadata, saved items (if account-based), reports, moderation events and audit records.

### Cloudflare R2
Stores uploaded originals and generated variants. D1 stores object keys and metadata, not binary image contents. Keep the bucket private and serve images through a controlled public delivery route or a carefully configured public custom domain.

### Turnstile
Protects high-abuse actions such as account creation, login recovery, listing submission and reports. Verify tokens server-side with Cloudflare's Siteverify endpoint. A client-side widget alone is not protection.

### Optional background processing
Workers Queues or scheduled Workers may later process image variants, stale listing reminders, cleanup, and notification delivery. These are not required for the first working MVP.

## 3. Suggested repository layout

```text
erikot/
├── apps/
│   └── web/                 # React + Vite frontend
├── worker/
│   ├── src/
│   │   ├── index.ts         # Worker entry point
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── validators/
│   │   └── types/
│   └── wrangler.toml
├── db/
│   └── migrations/          # Ordered D1 SQL migrations
├── packages/
│   └── shared/              # Shared schemas/types if needed
├── assets/                  # Local source assets; optimize before publishing
├── docs/
├── scripts/
├── .env.example
├── package.json
└── README.md
```

A monorepo is recommended for shared TypeScript types, but a single Vite app and a separate Worker folder are also acceptable. Keep deployment boundaries explicit.

## 4. Request lifecycle
1. Browser sends HTTPS request to API.
2. Worker applies security headers, CORS policy and request-size limits.
3. Authentication middleware resolves the session for protected routes.
4. Authorization checks role and resource ownership.
5. Validation parses and validates untrusted input.
6. Service layer applies business rules and queries D1.
7. For uploads, Worker validates file metadata and writes to R2 using a controlled object key.
8. Worker returns a stable response envelope.
9. Client updates UI and handles loading/error states.

## 5. Search strategy
Start with indexed D1 filters and bounded pagination. Normalize location IDs and category IDs. Use parameterized SQL only. Do not interpolate user search text into SQL. Add full-text search (SQLite FTS) only when basic indexed search is insufficient and after testing query behavior.

## 6. Images
- Accept only required image formats (e.g. JPEG, PNG, WebP); reject SVG and executable formats.
- Enforce file size and image dimension limits.
- Generate unpredictable object keys; never use a user-supplied path as an R2 key.
- Strip EXIF metadata where practical, especially GPS coordinates.
- Generate thumbnail and display variants; serve responsive sizes.
- Limit number of images per listing.
- Do not trust extension or browser-provided MIME type alone; inspect file signatures where feasible.

## 7. Environments
Maintain separate development, staging and production resources. Each environment should have its own D1 database, R2 bucket, Turnstile keys, Worker and secrets. Never run destructive migrations against production as a test.

## 8. Design principles
- Server is authoritative.
- Public browse does not require registration.
- Default to least privilege.
- Keep the MVP small and avoid premature microservices.
- Treat property listings and advertiser-submitted content as untrusted.
- Log administrative actions without logging passwords, session tokens or sensitive contact payloads.
