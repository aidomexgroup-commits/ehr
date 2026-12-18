import { Routes, Route } from 'react-router-dom';
import { ROUTES } from '@/lib/config';

import { HomePage } from '@/features/src/landing/HomePage';
import { SearchPage } from '@/features/src/search/SearchPage';
import { ListingPage } from '@/features/src/listing/ListingPage';
import { VideosPage } from '@/features/src/landing/VideosPage';
import { HousingRequestsPage } from '@/features/src/landing/HousingRequestsPage';
import { AboutPage } from '@/features/src/landing/AboutPage';
import { SafetyPage } from '@/features/src/landing/SafetyPage';
import { TermsPage } from '@/features/src/landing/TermsPage';
import { PrivacyPage } from '@/features/src/landing/PrivacyPage';
import { ContactPage } from '@/features/src/landing/ContactPage';
import { CategoriesPage } from '@/features/src/landing/CategoriesPage';
import { MapPage } from '@/features/src/landing/MapPage';
import { CookiePolicyPage } from '@/features/src/landing/CookiePolicyPage';
import { AdvertiserPolicyPage } from '@/features/src/landing/AdvertiserPolicyPage';
import { SeekerGuidelinesPage } from '@/features/src/landing/SeekerGuidelinesPage';
import { AcceptableUsePage } from '@/features/src/landing/AcceptableUsePage';
import { ComplaintsPage } from '@/features/src/landing/ComplaintsPage';
import { LegalNoticesPage } from '@/features/src/landing/LegalNoticesPage';
import { PageNotFound } from '@/features/src/landing/PageNotFound';
import { PortalPage } from '@/features/src/portal/PortalPage';
import { MarketplacePage } from '@/features/src/marketplace/MarketplacePage';

import { DashboardPage } from '@/features/src/auth/DashboardPage';
import { DashboardListingsPage } from '@/features/src/auth/DashboardListingsPage';
import { DashboardListingNewPage } from '@/features/src/auth/DashboardListingNewPage';
import { DashboardListingEditPage } from '@/features/src/auth/DashboardListingEditPage';
import { AdminPage } from '@/features/src/auth/AdminPage';
import { AdminListingsPage } from '@/features/src/auth/AdminListingsPage';
import { AdminReportsPage } from '@/features/src/auth/AdminReportsPage';
import { PostPage } from '@/features/src/auth/PostPage';
import { PostPropertyPage } from '@/features/src/auth/PostPropertyPage';
import { PostRequestPage } from '@/features/src/auth/PostRequestPage';
import { LoginPage } from '@/features/src/auth/LoginPage';
import { RegisterPage } from '@/features/src/auth/RegisterPage';
import { ForgotPasswordPage } from '@/features/src/auth/ForgotPasswordPage';
import { AccountPage } from '@/features/src/auth/AccountPage';
import { ProfilePage } from '@/features/src/auth/ProfilePage';
import { SavedPage } from '@/features/src/auth/SavedPage';
import { MessagesPage } from '@/features/src/auth/MessagesPage';

const routeTree = [
  { path: ROUTES.HOME, element: <HomePage /> },
  { path: ROUTES.EXPLORE, element: <SearchPage /> },
  { path: ROUTES.SEARCH, element: <SearchPage /> },
  { path: ROUTES.MAP, element: <MapPage /> },
  { path: ROUTES.CATEGORIES, element: <CategoriesPage /> },
  { path: ROUTES.VIDEOS, element: <VideosPage /> },
  { path: ROUTES.HOUSING_REQUESTS, element: <HousingRequestsPage /> },
  { path: ROUTES.LISTING, element: <ListingPage /> },
  { path: ROUTES.POST, element: <PostPage /> },
  { path: ROUTES.POST_PROPERTY, element: <PostPropertyPage /> },
  { path: ROUTES.POST_REQUEST, element: <PostRequestPage /> },
  { path: ROUTES.ABOUT, element: <AboutPage /> },
  { path: ROUTES.SAFETY, element: <SafetyPage /> },
  { path: ROUTES.TERMS, element: <TermsPage /> },
  { path: ROUTES.PRIVACY, element: <PrivacyPage /> },
  { path: ROUTES.COOKIES, element: <CookiePolicyPage /> },
  { path: ROUTES.ADVERTISER_POLICY, element: <AdvertiserPolicyPage /> },
  { path: ROUTES.SEEKER_GUIDELINES, element: <SeekerGuidelinesPage /> },
  { path: ROUTES.ACCEPTABLE_USE, element: <AcceptableUsePage /> },
  { path: ROUTES.COMPLAINTS, element: <ComplaintsPage /> },
  { path: ROUTES.LEGAL_NOTICES, element: <LegalNoticesPage /> },
  { path: ROUTES.CONTACT, element: <ContactPage /> },
  { path: ROUTES.LOGIN, element: <LoginPage /> },
  { path: ROUTES.REGISTER, element: <RegisterPage /> },
  { path: ROUTES.FORGOT_PASSWORD, element: <ForgotPasswordPage /> },
  { path: ROUTES.ACCOUNT, element: <AccountPage /> },
  { path: ROUTES.PROFILE, element: <ProfilePage /> },
  { path: ROUTES.SAVED, element: <SavedPage /> },
  { path: ROUTES.MESSAGES, element: <MessagesPage /> },
  { path: ROUTES.DASHBOARD, element: <DashboardPage /> },
  { path: ROUTES.DASHBOARD_LISTINGS, element: <DashboardListingsPage /> },
  { path: ROUTES.DASHBOARD_LISTING_NEW, element: <DashboardListingNewPage /> },
  { path: ROUTES.DASHBOARD_LISTING_EDIT, element: <DashboardListingEditPage /> },
  { path: ROUTES.MARKETPLACE, element: <MarketplacePage /> },
  { path: ROUTES.PORTAL, element: <PortalPage /> },
  { path: ROUTES.ADMIN, element: <AdminPage /> },
  { path: ROUTES.ADMIN_LISTINGS, element: <AdminListingsPage /> },
  { path: ROUTES.ADMIN_REPORTS, element: <AdminReportsPage /> },
  { path: '*', element: <PageNotFound /> },
];

export default function Layout() {
  return (
    <Routes>
      {routeTree.map((route) => (
        <Route key={route.path} path={route.path} element={route.element} />
      ))}
    </Routes>
  );
}
