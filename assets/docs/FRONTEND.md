# Frontend engineering guide

## 1. Stack
- React
- Vite
- TypeScript
- React Router (or an equivalent router)
- A schema validator such as Zod for form and API payload consistency
- A small server-state library (optional) if caching/invalidation becomes complex
- CSS modules, Tailwind or another consistent styling system; choose one and document it

Do not add libraries without a clear need. Keep the public browsing bundle small.

## 2. Suggested route map
| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Landing/search |
| `/rentals` | Public | Search results |
| `/rentals/:id` | Public | Listing details |
| `/locations/:slug` | Public | Location landing/search |
| `/login` | Public | Advertiser sign-in |
| `/register` | Public | Advertiser registration |
| `/forgot-password` | Public | Account recovery |
| `/dashboard` | Advertiser | Overview |
| `/dashboard/listings` | Advertiser | Manage listings |
| `/dashboard/listings/new` | Advertiser | Create listing |
| `/dashboard/listings/:id/edit` | Advertiser | Edit listing |
| `/admin` | Admin/moderator | Moderation overview |
| `/admin/listings` | Admin/moderator | Listing queue |
| `/admin/reports` | Admin/moderator | Reports |

Protect routes for usability, but remember that route guards are not security. The API must enforce authorization.

## 3. Component areas
- `layout`: header, footer, navigation, responsive shell.
- `search`: location selector, rent range, category and filters.
- `listings`: card, grid, gallery, detail, availability badge.
- `forms`: login, registration, listing editor, report form.
- `dashboard`: listing table, status panel, profile.
- `admin`: review queue, moderation actions, report workflow.
- `shared`: buttons, inputs, dialogs, alerts, skeletons, pagination.

## 4. UX principles
- Put location and rent search near the top of the home page.
- Make affordable room categories easy to reach without hiding premium listings.
- Display rent period clearly (e.g. UGX 250,000 per month).
- Use plain language and familiar terms.
- Make phone and WhatsApp contact actions obvious but not misleading.
- Do not imply a listing is verified unless the platform has completed a defined verification process.
- Show “Last updated” or availability freshness where possible.
- Preserve filters when navigating back from a listing.
- Provide clear no-results guidance without silently broadening the search.
- Use skeletons or progressive loading rather than blocking the whole page.
- Use lazy-loaded images, responsive variants and explicit dimensions to reduce layout shift.

## 5. State and API access
Centralize API calls in a typed client. Handle session credentials with `credentials: 'include'`. Do not put authentication tokens in localStorage. Keep filter state in URL query parameters so results can be shared and refreshed.

Use abortable requests for changing search filters. Debounce free-text search. Handle 401, 403, 404, 422, 429 and network failures distinctly.

## 6. Asset guidance
Use the supplied Erikot House Rentals logo as the brand mark. Use the supplied property images as visual assets after checking their dimensions, image quality and rights. Store optimized public assets in the web app's static asset folder or R2 as appropriate. Do not place large original images in the initial JavaScript bundle.

Suggested visual direction: bright, welcoming, trustworthy and practical; property photography should feel recognizably Ugandan and represent varied budgets. Ensure text remains legible over full-bleed photography with an overlay/gradient.

## 7. Accessibility
- Use semantic landmarks and headings.
- Every input has a visible or programmatic label.
- All interactions work with keyboard.
- Focus is visible and not obscured.
- Dialogs trap and restore focus appropriately.
- Images have useful alt text; decorative images use empty alt.
- Do not communicate status through colour alone.
- Respect reduced-motion preferences for image transitions and animations.

## 8. Performance
- Route-level code splitting.
- Use WebP/AVIF where supported, with safe fallbacks.
- Load listing thumbnails at appropriate dimensions.
- Avoid large autoplay video and heavy animation on mobile.
- Cache public static assets with versioned filenames.
- Keep API responses small and paginate.
- Test with throttled network and low-end mobile viewport profiles.
