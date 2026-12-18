# Product requirements document

## 1. Overview
Erikot Properties  is a Uganda-focused rental discovery marketplace. It connects renters with landlords, property owners and agents through searchable listings and direct contact.

## 2. Problem and opportunity
Renters often rely on scattered social posts, brokers and informal referrals. Listings may lack rent, location, photographs, availability or trustworthy contact details. ERIKOT PROPERTIES aims to make discovery clearer and reduce wasted visits and misleading listings.

## 3. Goals
- Make rental discovery accessible across Uganda's cities and towns.
- Make affordable rooms and homes easy to discover.
- Include a broad range of accommodation, including higher-priced options.
- Give landlords and agents a simple way to publish and maintain listings.
- Reduce spam, duplicate, misleading and unavailable listings through moderation.
- Keep the experience fast on mobile devices and constrained networks.

## 4. Non-goals for the initial release
- Property sales, land sales or purchase listings.
- Collecting rent, deposits or booking payments.
- Tenant subscriptions or paid tenant access.
- Complex booking, calendar inventory or channel-manager integrations.
- Automated identity, title-deed or ownership verification claims.
- A native Android/iOS app; the initial product is a responsive web application/PWA candidate.

## 5. User groups
### Visitor / renter
Can search and view approved listings without signing in, filter results, inspect photos and details, and contact the advertiser using published phone or WhatsApp links.

### Landlord / property owner
Can create an account, submit listings, edit own listings, update availability and review enquiries/contact activity where implemented.

### Agent / property manager
Can manage listings they are authorized to represent. The platform should capture whether the advertiser is an owner or agent and should not imply ownership verification unless actually performed.

### Administrator / moderator
Reviews submissions, approves or rejects listings, requests corrections, handles reports, manages location data, investigates duplicates and may feature eligible listings under a transparent policy.

## 6. Property categories
Support configurable categories, including:
- Single room
- Double room / multiple room unit
- Self-contained room
- Bedsitter
- Studio
- Apartment / flat
- Family house
- Shared accommodation
- Guest house
- Airbnb / short-stay accommodation
- Lodge
- Premium / luxury accommodation

Categories should be data-driven so administrators can add or retire categories without a frontend release.

## 7. Core user journeys
### Renter discovery
1. Open home page.
2. Search by district, city, town or neighbourhood.
3. Narrow results by rent range, category, bedrooms, bathrooms and facilities.
4. Open a listing and review price, location, description, photos and availability.
5. Contact advertiser by phone or WhatsApp.
6. Optionally save a favourite (local/device storage for anonymous users initially, account sync later) and report a suspicious listing.

### Advertiser listing
1. Register and verify account contact details.
2. Select owner or agent profile.
3. Create listing with property type, location, rent, terms, facilities, description and photos.
4. Preview and submit.
5. Listing enters pending review.
6. Moderator approves, rejects with reason or requests edits.
7. Advertiser updates availability and listing details.
8. Advertiser archives a listing when no longer offered.

### Moderation
1. Moderator views pending queue.
2. Checks required fields, image quality, location, pricing plausibility, duplicate signals and policy compliance.
3. Approves, rejects or requests edits.
4. Records action and reason in an audit trail.
5. Responds to user reports and removes fraudulent or stale content.

## 8. Functional requirements
- Public home page with search and category entry points.
- Uganda location hierarchy: region (optional), district, city/town, neighbourhood.
- Listing cards with rent, category, location, primary image and availability label.
- Listing detail page with gallery, description, facilities, rental terms and contact actions.
- Search and filters: location, min/max rent, property type, bedrooms, bathrooms, furnished, self-contained, short-stay/long-stay and availability.
- Sort options: newest, rent low-to-high, rent high-to-low. Do not imply relevance ranking until implemented.
- Advertiser sign-up, sign-in, sign-out and password recovery.
- Advertiser dashboard: create, edit, submit, view status, update availability and archive own listings.
- Image upload with type/size limits and safe storage.
- Admin dashboard: pending, approved, rejected, reported and stale listings.
- Moderation actions with reason and timestamp.
- User reporting for scam, duplicate, inaccurate details, unavailable property or inappropriate content.
- Contact links that work on mobile: `tel:` and `https://wa.me/`.
- Pagination or cursor-based loading; never load the entire catalogue at once.
- Accessible loading, empty, error and offline/connection states.

## 9. Listing data requirements
Required before submission: title, category, rent amount, currency (UGX initially), rental period, district, town/city or locality, description, advertiser contact, advertiser type and at least one photo (policy may allow no-photo exception for low-bandwidth/verified special cases, but this requires an explicit moderation rule).

Recommended: bedrooms, bathrooms, property size, facilities, furnishing, deposit, advance rent, service charges, lease duration, exact pin/location (optional), viewing instructions, short-stay nightly rate and check-in/out details where relevant.

Never expose a precise residential address publicly by default. Show neighbourhood/locality and let the advertiser arrange viewing.

## 10. Quality attributes
- Mobile-first layouts and touch-friendly controls.
- Fast first render; optimize images and defer non-critical assets.
- Support low bandwidth: responsive images, lazy loading, compressed thumbnails, limited initial result batches.
- Accessibility: semantic HTML, keyboard navigation, visible focus, labels, sufficient contrast and meaningful image alt text.
- Reliability: graceful errors, server-side validation, safe retries for idempotent operations.
- Maintainability: TypeScript, migrations, documented API contracts and automated tests.
- Privacy: collect only necessary data and explain how contact details are used.

## 11. MVP acceptance criteria
- A visitor can search approved rentals by location and category.
- Filters for rent range and bedrooms work correctly.
- A listing detail shows price, rental period, locality, description, photos, availability and contact actions.
- An advertiser can register, sign in and submit a listing.
- A submitted listing is not public until approved.
- An advertiser can edit own listings and change availability.
- An administrator can approve, reject and remove listings and record reasons.
- A visitor can report a listing.
- Public pages are responsive and remain usable on a slow mobile connection.
- D1 migrations, deployment instructions and rollback/recovery procedures are documented.
