export const APP_NAME = 'Erikot Properties';

export const ROUTES = {
  HOME: '/',
  EXPLORE: '/explore',
  SEARCH: '/search',
  LISTING: '/listing/:slug',
  POST: '/post',
  POST_PROPERTY: '/post/property',
  POST_REQUEST: '/post/request',
  ABOUT: '/about',
  SAFETY: '/safety',
  TERMS: '/terms',
  PRIVACY: '/privacy',
  COOKIES: '/cookie-policy',
  ADVERTISER_POLICY: '/advertiser-policy',
  SEEKER_GUIDELINES: '/housing-seeker-guidelines',
  ACCEPTABLE_USE: '/acceptable-use-policy',
  COMPLAINTS: '/complaints-and-reports',
  LEGAL_NOTICES: '/legal-notices',
  MAP: '/map',
  CATEGORIES: '/categories',
  CONTACT: '/contact',
  NOT_FOUND: '/not-found',
  VIDEOS: '/videos',
  HOUSING_REQUESTS: '/housing-requests',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  ACCOUNT: '/account',
  PROFILE: '/profile',
  SAVED: '/saved',
  MESSAGES: '/messages',
  PORTAL: '/portal',
  MARKETPLACE: '/discover',
  DASHBOARD: '/dashboard',
  DASHBOARD_LISTINGS: '/dashboard/listings',
  DASHBOARD_LISTING_NEW: '/dashboard/listings/new',
  DASHBOARD_LISTING_EDIT: '/dashboard/listings/:id',
  ADMIN: '/admin',
  ADMIN_LISTINGS: '/admin/listings',
  ADMIN_REPORTS: '/admin/reports',
} as const;

export type RouteName = keyof typeof ROUTES;

export const ROUTE_PATHS: Record<string, string> = ROUTES;

export const IS_PRODUCTION = import.meta.env?.PROD ?? false;
export const IS_DEVELOPMENT = !IS_PRODUCTION;

export const API_BASE_URL = (import.meta.env as any).VITE_API_BASE_URL ?? '';
export const TURNSTILE_SITE_KEY = (import.meta.env as any).VITE_TURNSTILE_SITE_KEY ?? '';

export const COMPANY_NAME = 'Aidomex Group Ltd';
export const PRODUCT_TAGLINE = 'A product of Aidomex Group Ltd.';

export const APP_META = {
  title: APP_NAME,
  description: 'Find and rent affordable houses, rooms and apartments across Uganda. Browse properties, post listings and connect with landlords and agents — all in Ugandan shillings.',
  defaultLocale: 'en-UG',
};

export const ANNOUNCEMENT = {
  text: 'Mobile-first marketplace for affordable rentals across Uganda.',
  link: '/explore',
};

export const NAV_LINKS = [
  { href: ROUTES.HOME, label: 'Home' },
  { href: ROUTES.EXPLORE, label: 'Explore Rentals' },
  { href: ROUTES.MAP, label: 'Map' },
  { href: ROUTES.CATEGORIES, label: 'Categories' },
  { href: ROUTES.ABOUT, label: 'About' },
  { href: ROUTES.CONTACT, label: 'Contact' },
  { href: ROUTES.PORTAL, label: 'Portal' },
  { href: ROUTES.POST_PROPERTY, label: 'Post Property' },
] as const;

/** Primary footer navigation, kept deliberately short. */
export const FOOTER_LINKS = [
  { href: ROUTES.ABOUT, label: 'About' },
  { href: ROUTES.CONTACT, label: 'Contact' },
  { href: ROUTES.TERMS, label: 'Terms and Conditions' },
  { href: ROUTES.PRIVACY, label: 'Privacy Policy' },
  { href: ROUTES.COOKIES, label: 'Cookie Policy' },
  { href: ROUTES.ADVERTISER_POLICY, label: 'Advertiser Policy' },
  { href: ROUTES.SEEKER_GUIDELINES, label: 'Housing Seeker Guidelines' },
  { href: ROUTES.COMPLAINTS, label: 'Complaints and Reports' },
] as const;

export const BRAND_THEME = {
  primary: '#0b6e4f',
  primaryDark: '#095a41',
  primaryLight: '#e8f4ef',
  ink: '#1a2321',
  muted: '#5c6b65',
  border: '#dfe6e0',
  danger: '#c4452d',
  warning: '#cd8200',
  success: '#17a34a',
  bg: '#f7f9f6',
  card: '#ffffff',
  radius: '14px',
  shadow: '0 1px 3px rgba(20,45,35,0.06)',
};

export function resolveRoute(route: keyof typeof ROUTES, params?: Record<string, string>): string {
  let path = ROUTES[route] as string;
  if (!path) return ROUTES.HOME as string;
  if (params) {
    path = path.replace(/:(\w+)/g, (_, key) => {
      const value = params?.[key];
      if (value == null) return `:${key}`;
      return encodeURIComponent(value);
    });
  }
  return path;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}
