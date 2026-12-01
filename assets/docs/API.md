# API specification (proposed)

Base path: `/api/v1`  
Format: JSON over HTTPS, except binary image uploads.  
Authentication: secure session cookie for advertiser/admin operations. Public browse routes are anonymous.

## 1. Response conventions
Success:
```json
{ "data": {}, "meta": { "requestId": "req-id" } }
```
Error:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "fields": { "rentAmount": "Enter a valid amount." },
    "requestId": "req-id"
  }
}
```
Use appropriate HTTP status codes: 200, 201, 204, 400, 401, 403, 404, 409, 422, 429 and 500. Never return stack traces or secrets to clients.

## 2. Public endpoints
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/listings` | Search approved, available listings |
| GET | `/listings/:id` | Listing detail by public ID/reference |
| GET | `/locations` | Active Uganda location tree/search |
| GET | `/categories` | Active property categories |
| GET | `/facilities` | Facility filter vocabulary |
| POST | `/listings/:id/reports` | Report suspicious/inaccurate listing |

Example search:
`GET /api/v1/listings?locationId=...&categoryId=...&minRent=100000&maxRent=500000&rentPeriod=month&bedrooms=1&limit=20&cursor=...`

Search parameters must be validated and bounded. Only approved listings are visible publicly. Search results should not expose private owner account fields.

## 3. Authentication endpoints
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create advertiser account |
| POST | `/auth/login` | Authenticate |
| POST | `/auth/logout` | Revoke current session |
| GET | `/auth/me` | Current account/profile |
| POST | `/auth/forgot-password` | Start recovery flow |
| POST | `/auth/reset-password` | Complete token-based recovery |

Use rate limits and Turnstile on abuse-prone routes. Avoid account enumeration in password recovery responses. Email/SMS delivery requires a separately configured provider and is not assumed to exist.

## 4. Advertiser endpoints
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/advertiser/listings` | List own listings |
| POST | `/advertiser/listings` | Create draft |
| PATCH | `/advertiser/listings/:id` | Update own draft/listing |
| POST | `/advertiser/listings/:id/submit` | Submit for moderation |
| PATCH | `/advertiser/listings/:id/availability` | Change availability |
| POST | `/advertiser/listings/:id/archive` | Archive own listing |
| POST | `/advertiser/listings/:id/images/upload-url` | Obtain constrained upload authorization |
| DELETE | `/advertiser/listings/:id/images/:imageId` | Remove own image |

Every mutation must check ownership or explicit delegated permission. Do not trust advertiser ID supplied by the client.

## 5. Admin endpoints
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/admin/moderation/listings` | Moderation queue |
| POST | `/admin/listings/:id/approve` | Approve |
| POST | `/admin/listings/:id/reject` | Reject with reason |
| POST | `/admin/listings/:id/request-edits` | Request correction |
| POST | `/admin/listings/:id/remove` | Remove listing |
| GET | `/admin/reports` | Review user reports |
| PATCH | `/admin/reports/:id` | Resolve/dismiss report |
| POST | `/admin/locations` | Manage locations |
| POST | `/admin/categories` | Manage categories |

Admin routes require role checks, audit events and stronger account protection. Consider MFA before granting production administrator access.

## 6. Listing example
```json
{
  "title": "Self-contained room near town",
  "categoryId": "category-id",
  "locationId": "location-id",
  "description": "Clean room with private bathroom.",
  "rentAmount": 250000,
  "currency": "UGX",
  "rentPeriod": "month",
  "depositAmount": 100000,
  "bedrooms": 1,
  "bathrooms": 1,
  "furnished": false,
  "selfContained": true,
  "stayType": "long_term",
  "facilityIds": ["water", "electricity"]
}
```

## 7. Validation and business rules
- Validate all fields on the Worker, even if the frontend validates them too.
- Rent must be a non-negative integer and the rent period explicit.
- Listing location and category must be active.
- Reject unsupported image formats and oversized uploads.
- A draft cannot be public. A submitted listing is pending until moderator approval.
- Only approved listings can be featured or returned by public search.
- A removed or rejected listing must not appear publicly.
- Advertisers may edit only listings they own or are authorized to manage.
- All list endpoints must cap page size (e.g. 50 maximum).
- Use prepared/bound SQL parameters.
- Use idempotency protection where clients may retry sensitive writes.

## 8. Contact behavior
Return only the advertiser's explicitly public contact channels. Build phone and WhatsApp links safely on the client from normalized phone numbers. Do not expose email or private phone fields by default.

## 9. Versioning
Keep `/api/v1` stable. Introduce breaking changes under a new version or a documented compatibility window. Generate OpenAPI documentation once the first route contracts are implemented.
