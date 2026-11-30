import { useState } from 'react';
import { Outlet, Link, useLocation, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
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
import { PageNotFound } from '@/features/src/landing/PageNotFound';

import { DashboardPage as _DashboardPage } from '@/features/src/auth/DashboardPage';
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

import { useState as _unused, useEffect as _unused2, useCallback as _unused3 } from 'react';
import { useRef as _unused4 } from 'react';

const routeTree = [
  { path: ROUTES.HOME, element: <HomePage />, sidebar: { label: 'Home', exact: true } },
  { path: ROUTES.EXPLORE, element: <HomePage />, sidebar: { label: 'Explore' } },
  { path: ROUTES.SEARCH, element: <SearchPage />, sidebar: { label: 'Search' } },
  { path: ROUTES.VIDEOS, element: <SearchPage />, sidebar: { label: 'Videos' } },
  { path: ROUTES.HOUSING_REQUESTS, element: <HousingRequestsPage />, sidebar: { label: 'Requests' } },
  { path: ROUTES.LISTING, element: <ListingPage />, sidebar: null },
  { path: ROUTES.POST, element: <PostPage />, sidebar: { label: 'Post' } },
  { path: ROUTES.POST_PROPERTY, element: <PostPropertyPage />, sidebar: { label: 'Post a property' } },
  { path: ROUTES.POST_REQUEST, element: <PostRequestPage />, sidebar: { label: 'Post a request' } },
  { path: ROUTES.ABOUT, element: <AboutPage />, sidebar: { label: 'About' } },
  { path: ROUTES.SAFETY, element: <SafetyPage />, sidebar: { label: 'Safety' } },
  { path: ROUTES.TERMS, element: <TermsPage />, sidebar: { label: 'Terms' } },
  { path: ROUTES.PRIVACY, element: <PrivacyPage />, sidebar: { label: 'Privacy' } },
  { path: ROUTES.CONTACT, element: <ContactPage />, sidebar: { label: 'Contact' } },
  { path: ROUTES.LOGIN, element: <LoginPage />, sidebar: null },
  { path: ROUTES.REGISTER, element: <RegisterPage />, sidebar: null },
  { path: ROUTES.FORGOT_PASSWORD, element: <ForgotPasswordPage />, sidebar: null },
  { path: ROUTES.ACCOUNT, element: <AccountPage />, sidebar: { label: 'Account', icon: 'user' } },
  { path: ROUTES.PROFILE, element: <ProfilePage />, sidebar: { label: 'Profile', icon: 'user' } },
  { path: ROUTES.SAVED, element: <SavedPage />, sidebar: { label: 'Saved', icon: 'bookmark' } },
  { path: ROUTES.MESSAGES, element: <MessagesPage />, sidebar: { label: 'Messages', icon: 'message' } },
  { path: ROUTES.DASHBOARD, element: <_DashboardPage />, sidebar: { label: 'Dashboard', icon: 'dashboard' } },
  { path: ROUTES.DASHBOARD_LISTINGS, element: <DashboardListingsPage />, sidebar: { label: 'My listings', icon: 'home' } },
  { path: ROUTES.DASHBOARD_LISTING_NEW, element: <DashboardListingNewPage />, sidebar: { label: 'New listing', icon: 'plus' } },
  { path: ROUTES.DASHBOARD_LISTING_EDIT, element: <DashboardListingEditPage />, sidebar: { label: 'Edit listing', icon: 'pencil' } },
  { path: ROUTES.ADMIN, element: <AdminPage />, sidebar: { label: 'Admin', icon: 'settings' } },
  { path: ROUTES.ADMIN_LISTINGS, element: <AdminListingsPage />, sidebar: { label: 'All listings', icon: 'home' } },
  { path: ROUTES.ADMIN_REPORTS, element: <AdminReportsPage />, sidebar: { label: 'Reports', icon: 'shield' } },
  { path: '*', element: <PageNotFound />, sidebar: null },
];

export default function Layout() {
  return (
    <nav className="layout-nav">
      <Outlet />
    </nav>
  );
}
