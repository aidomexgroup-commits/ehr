# Testing strategy

## 1. Test layers
### Unit tests
Test validation, rent formatting, filters, state transitions, phone normalization, authorization helpers and response serializers.

### Worker/API integration tests
Use a local or isolated D1 database. Test SQL queries, ownership checks, moderation transitions, pagination, Turnstile failure paths and upload authorization.

### Frontend component tests
Test forms, filters, listing cards, galleries, empty/error/loading states, responsive navigation and accessibility basics.

### End-to-end tests
Exercise complete user journeys in a browser:
- Anonymous renter searches and opens a listing.
- Renter filters by location, rent and category.
- Renter clicks phone/WhatsApp contact.
- Advertiser registers, logs in and submits a listing.
- Pending listing is not visible publicly.
- Moderator approves the listing.
- Approved listing becomes publicly searchable.
- Advertiser changes availability to occupied.
- Report is created and processed by moderator.
- Unauthorized users cannot access admin or edit another advertiser's listing.

## 2. Critical security tests
- Missing/invalid session receives 401.
- Authenticated advertiser cannot call admin actions.
- Advertiser A cannot read or mutate advertiser B's private drafts.
- Browser cannot set its own role or moderation status.
- SQL injection payloads do not change query structure.
- Invalid Turnstile token is rejected.
- Oversized and unsupported uploads are rejected.
- CSRF attempts are rejected.
- Rate limits trigger on repeated abuse.
- Removed, rejected and pending listings never appear in public search.

## 3. Search correctness
Test combinations and edge cases:
- Empty query.
- Location only.
- Category only.
- Rent minimum/maximum boundaries.
- Invalid negative or excessively high rent.
- Different rent periods.
- Zero bedrooms and unknown bedroom count.
- No matches.
- Pagination cursor invalid/expired.
- Inactive location/category.
- Occupied/unavailable listings excluded by default.

## 4. Performance and usability
- Test mobile widths and touch controls.
- Test throttled 3G/slow connections.
- Measure listing page image payloads and layout shifts.
- Confirm lazy loading and bounded result batches.
- Check keyboard-only navigation and screen-reader labels.
- Confirm motion preferences are respected.

## 5. Release gates
A release should not proceed if:
- Typecheck, lint, required tests or production build fail.
- Any critical authorization/security test fails.
- Public search leaks unapproved/private listings.
- Advertiser ownership checks fail.
- Moderation state can be bypassed.
- Image uploads allow arbitrary content.
- Production migrations are unreviewed or untested.

Keep test fixtures synthetic; do not use real tenant or advertiser personal data in test environments.
