export const APP_NAME = 'Erikot House Rentals';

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
  { href: ROUTES.EXPLORE, label: 'Explore' },
  { href: ROUTES.SEARCH, label: 'Search' },
  { href: ROUTES.VIDEOS, label: 'Videos' },
  { href: ROUTES.HOUSING_REQUESTS, label: 'Requests' },
  // { href: ROUTES.POST, label: 'Post' }, // Post button is rendered separately on mobile/desktop
] as const;

export const FOOTER_LINKS = [
  { href: ROUTES.ABOUT, label: 'About' },
  { href: ROUTES.SAFETY, label: 'Safety guide' },
  { href: ROUTES.TERMS, label: 'Terms' },
  { href: ROUTES.PRIVACY, label: 'Privacy' },
  { href: ROUTES.CONTACT, label: 'Contact' },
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
