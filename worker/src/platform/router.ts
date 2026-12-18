import type { Env } from '../types/env';
import type { AuthContext } from './auth';
import { loginRoute, logoutRoute, meRoute, requireAuth } from './auth';
import { jsonError, preflight } from './http';
import {
  addUnitRoute,
  createAgreementRoute,
  createApplicationRoute,
  createLeaseRoute,
  createPropertyRoute,
  createTenantFeeInvoiceRoute,
  generateScheduleRoute,
  leaseDetailRoute,
  listAgreementsRoute,
  listApplicationsRoute,
  listCommissionsRoute,
  listLeasesRoute,
  listPropertiesRoute,
  listTenantsRoute,
  ownerPropertiesRoute,
  propertyDetailRoute,
  runRentBillingRoute,
  tenantMeRoute,
  tenantProfileRoute,
  updateAgreementRoute,
  updateApplicationRoute,
  updateLeaseRoute,
  updatePropertyRoute,
  updateUnitRoute,
} from './routes/core';
import {
  availabilityRoute,
  bookingDetailRoute,
  checkinLinkRoute,
  createBlockRoute,
  createBookingRoute,
  createCalendarConnectionRoute,
  createReviewRoute,
  deleteBlockRoute,
  exportIcalRoute,
  listBookingsRoute,
  listCalendarConnectionsRoute,
  propertyReviewsRoute,
  quoteRoute,
  syncCalendarConnectionRoute,
  updateBookingRoute,
} from './routes/bookings';
import {
  adminConnectorRunRoute,
  adminConnectorRunsRoute,
  adminConnectorsRoute,
  adminDemandListRoute,
  adminDiscoveryDashboardRoute,
  adminDiscoveryItemsRoute,
  adminRunDueRoute,
  adminRunMatchingRoute,
  adminUpdateItemStatusRoute,
  adminVerifyItemRoute,
  createDemandRoute,
  createEnquiryRoute,
  createOfferRoute,
  createViewingRoute,
  discoveredPropertyDetailRoute,
  listDemandRoute,
  listEnquiriesRoute,
  listMatchesRoute,
  listViewingsRoute,
  marketplaceSearchRoute,
  rematchDemandRoute,
  savedPropertiesRoute,
  updateDemandRoute,
  updateEnquiryRoute,
  updateMatchRoute,
  updateOfferRoute,
  updateViewingRoute,
} from './routes/discovery';
import {
  adminBillingRulesRoute,
  adminDashboardRoute,
  adminPricingPlansRoute,
  adminReconciliationListRoute,
  adminReportsRoute,
  assignUserRolesRoute,
  auditLogsRoute,
  couponsRoute,
  createExpenseRoute,
  createMaintenanceRoute,
  createPayoutRoute,
  createRefundRoute,
  createSubscriptionRoute,
  createWorkOrderRoute,
  generateStatementRoute,
  initiatePaymentRoute,
  invoiceDetailRoute,
  listDepositsRoute,
  listExpensesRoute,
  listInvoicesRoute,
  listMaintenanceRoute,
  listPaymentsRoute,
  listPayoutsRoute,
  listRefundsRoute,
  listStatementsRoute,
  marzpayWebhookRoute,
  notificationsRoute,
  ownerReportsRoute,
  ownerSubscriptionRoute,
  paymentDetailRoute,
  publicPricingRoute,
  reconcilePaymentRoute,
  refundDepositRoute,
  runSubscriptionRenewalsRoute,
  suspendUserRoute,
  updateBillingRuleRoute,
  updateMaintenanceRoute,
  updatePayoutRoute,
  updatePricingPlanRoute,
  updateRefundRoute,
  updateSubscriptionRoute,
  updateWorkOrderRoute,
  verifyPaymentRoute,
  waiveInvoiceRoute,
} from './routes/finance';

type Handler = (ctx: AuthContext) => Promise<Response>;

async function withAuth(env: Env, request: Request, handler: Handler): Promise<Response | null> {
  const auth = await requireAuth(request, env);
  if ('response' in auth) return auth.response;
  return handler(auth.ctx);
}

/**
 * Routes for the ERIKOT PROPERTIES platform. Returns null when the path is not
 * handled here so the legacy public listing routes in index.ts keep working.
 */
export async function handlePlatformRoute(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method;
  if (method === 'OPTIONS') return preflight(request, env);
  if (!path.startsWith('/api/v1/')) return null;

  // --- Public pricing ---
  if (path === '/api/v1/pricing/rules' && method === 'GET') return publicPricingRoute(env, url, request);
  if (path === '/api/v1/pricing/plans' && method === 'GET') return publicPricingRoute(env, url, request);

  // --- Authentication ---
  if (path === '/api/v1/auth/login' && method === 'POST') return loginRoute(env, request);
  if (path === '/api/v1/auth/logout' && method === 'POST') return logoutRoute(env, request);
  if (path === '/api/v1/auth/me' && method === 'GET') return meRoute(env, request);

  // --- MarzPay webhook (public, signature verified in handler) ---
  if (path === '/api/v1/payments/marzpay/webhook' && method === 'POST') return marzpayWebhookRoute(env, request);

  // --- iCal export (public token) ---
  const icalMatch = path.match(/^\/api\/v1\/ical\/([^/]+?)(?:\.ics)?$/);
  if (icalMatch && method === 'GET') return exportIcalRoute(env, decodeURIComponent(icalMatch[1]), request);

  // --- Public marketplace, discovery detail and guest enquiries ---
  if (path === '/api/v1/marketplace/search' && method === 'GET') return marketplaceSearchRoute(env, url, request);
  const discoveredMatch = path.match(/^\/api\/v1\/marketplace\/discovered\/([^/]+)$/);
  if (discoveredMatch && method === 'GET') return discoveredPropertyDetailRoute(env, decodeURIComponent(discoveredMatch[1]), request);
  if (path === '/api/v1/enquiries' && method === 'POST') return createEnquiryRoute(env, request);

  // --- Demand, matching and saved properties ---
  if (path === '/api/v1/demand' && method === 'GET') {
    return withAuth(env, request, (ctx) => listDemandRoute(env, request, ctx));
  }
  if (path === '/api/v1/demand' && method === 'POST') return createDemandRoute(env, request);
  const demandMatch = path.match(/^\/api\/v1\/demand\/([^/]+)$/);
  if (demandMatch && method === 'PATCH') return updateDemandRoute(env, decodeURIComponent(demandMatch[1]), request);
  const demandRematchMatch = path.match(/^\/api\/v1\/demand\/([^/]+)\/rematch$/);
  if (demandRematchMatch && method === 'POST') return rematchDemandRoute(env, decodeURIComponent(demandRematchMatch[1]), request);
  if (path === '/api/v1/matches' && method === 'GET') {
    return withAuth(env, request, (ctx) => listMatchesRoute(env, url, request, ctx));
  }
  const matchUpdateMatch = path.match(/^\/api\/v1\/matches\/([^/]+)$/);
  if (matchUpdateMatch && method === 'PATCH') return updateMatchRoute(env, decodeURIComponent(matchUpdateMatch[1]), request);
  if (path === '/api/v1/saved-properties' && method === 'GET') {
    return withAuth(env, request, (ctx) => savedPropertiesRoute(env, null, request));
  }
  const savedPropertyMatch = path.match(/^\/api\/v1\/saved-properties\/([^/]+)$/);
  if (savedPropertyMatch && (method === 'POST' || method === 'DELETE')) {
    return withAuth(env, request, () => savedPropertiesRoute(env, decodeURIComponent(savedPropertyMatch[1]), request));
  }

  // --- Enquiries, viewings and offers ---
  if (path === '/api/v1/enquiries' && method === 'GET') {
    return withAuth(env, request, (ctx) => listEnquiriesRoute(env, url, request, ctx));
  }
  const enquiryMatch = path.match(/^\/api\/v1\/enquiries\/([^/]+)$/);
  if (enquiryMatch && method === 'PATCH') return updateEnquiryRoute(env, decodeURIComponent(enquiryMatch[1]), request);
  const viewingCreateMatch = path.match(/^\/api\/v1\/enquiries\/([^/]+)\/viewings$/);
  if (viewingCreateMatch && method === 'POST') return createViewingRoute(env, decodeURIComponent(viewingCreateMatch[1]), request);
  const offerCreateMatch = path.match(/^\/api\/v1\/enquiries\/([^/]+)\/offers$/);
  if (offerCreateMatch && method === 'POST') return createOfferRoute(env, decodeURIComponent(offerCreateMatch[1]), request);
  if (path === '/api/v1/viewings' && method === 'GET') {
    return withAuth(env, request, (ctx) => listViewingsRoute(env, request, ctx));
  }
  const viewingMatch = path.match(/^\/api\/v1\/viewings\/([^/]+)$/);
  if (viewingMatch && method === 'PATCH') return updateViewingRoute(env, decodeURIComponent(viewingMatch[1]), request);
  const offerMatch = path.match(/^\/api\/v1\/offers\/([^/]+)$/);
  if (offerMatch && method === 'PATCH') return updateOfferRoute(env, decodeURIComponent(offerMatch[1]), request);

  // --- Properties (public + owner) ---
  if (path === '/api/v1/properties' && method === 'GET') return listPropertiesRoute(env, url, request);
  if (path === '/api/v1/properties' && method === 'POST') return createPropertyRoute(env, request);
  if (path === '/api/v1/owner/properties' && method === 'GET') {
    return withAuth(env, request, (ctx) => ownerPropertiesRoute(env, request, ctx));
  }
  const propertyMatch = path.match(/^\/api\/v1\/properties\/([^/]+)$/);
  if (propertyMatch && method === 'GET') return propertyDetailRoute(env, decodeURIComponent(propertyMatch[1]), request);
  if (propertyMatch && method === 'PATCH') return updatePropertyRoute(env, decodeURIComponent(propertyMatch[1]), request);

  const unitsMatch = path.match(/^\/api\/v1\/properties\/([^/]+)\/units$/);
  if (unitsMatch && method === 'POST') return addUnitRoute(env, decodeURIComponent(unitsMatch[1]), request);
  const unitMatch = path.match(/^\/api\/v1\/units\/([^/]+)$/);
  if (unitMatch && method === 'PATCH') return updateUnitRoute(env, decodeURIComponent(unitMatch[1]), request);

  const availabilityMatch = path.match(/^\/api\/v1\/properties\/([^/]+)\/availability$/);
  if (availabilityMatch && method === 'GET') return availabilityRoute(env, decodeURIComponent(availabilityMatch[1]), url, request);
  const reviewsMatch = path.match(/^\/api\/v1\/properties\/([^/]+)\/reviews$/);
  if (reviewsMatch && method === 'GET') return propertyReviewsRoute(env, decodeURIComponent(reviewsMatch[1]), request);
  const blocksMatch = path.match(/^\/api\/v1\/properties\/([^/]+)\/blocks$/);
  if (blocksMatch && method === 'POST') return createBlockRoute(env, decodeURIComponent(blocksMatch[1]), request);
  const blockDeleteMatch = path.match(/^\/api\/v1\/blocks\/([^/]+)$/);
  if (blockDeleteMatch && method === 'DELETE') return deleteBlockRoute(env, decodeURIComponent(blockDeleteMatch[1]), request);

  // --- Tenants ---
  if (path === '/api/v1/tenants/profile' && method === 'POST') return tenantProfileRoute(env, request);
  if (path === '/api/v1/tenants/me' && method === 'GET') {
    return withAuth(env, request, (ctx) => tenantMeRoute(env, request, ctx));
  }
  if (path === '/api/v1/tenants' && method === 'GET') {
    return withAuth(env, request, (ctx) => listTenantsRoute(env, url, request, ctx));
  }

  // --- Tenant applications ---
  if (path === '/api/v1/tenant-applications' && method === 'POST') return createApplicationRoute(env, request);
  if (path === '/api/v1/tenant-applications' && method === 'GET') {
    return withAuth(env, request, (ctx) => listApplicationsRoute(env, url, request, ctx));
  }
  const appMatch = path.match(/^\/api\/v1\/tenant-applications\/([^/]+)$/);
  if (appMatch && method === 'PATCH') return updateApplicationRoute(env, decodeURIComponent(appMatch[1]), request);

  // --- Leases ---
  if (path === '/api/v1/leases' && method === 'POST') return createLeaseRoute(env, request);
  if (path === '/api/v1/leases' && method === 'GET') {
    return withAuth(env, request, (ctx) => listLeasesRoute(env, url, request, ctx));
  }
  const leaseMatch = path.match(/^\/api\/v1\/leases\/([^/]+)$/);
  if (leaseMatch && method === 'GET') {
    return withAuth(env, request, (ctx) => leaseDetailRoute(env, decodeURIComponent(leaseMatch[1]), request, ctx));
  }
  if (leaseMatch && method === 'PATCH') return updateLeaseRoute(env, decodeURIComponent(leaseMatch[1]), request);
  const scheduleMatch = path.match(/^\/api\/v1\/leases\/([^/]+)\/schedule$/);
  if (scheduleMatch && method === 'POST') return generateScheduleRoute(env, decodeURIComponent(scheduleMatch[1]), request);
  if (path === '/api/v1/rent/run-billing' && method === 'POST') return runRentBillingRoute(env, request);
  if (path === '/api/v1/tenant-fees' && method === 'POST') return createTenantFeeInvoiceRoute(env, request);

  // --- Short-stay bookings ---
  if (path === '/api/v1/bookings/quote' && method === 'POST') return quoteRoute(env, request);
  if (path === '/api/v1/bookings' && method === 'POST') return createBookingRoute(env, request);
  if (path === '/api/v1/bookings' && method === 'GET') {
    return withAuth(env, request, (ctx) => listBookingsRoute(env, url, request, ctx));
  }
  const bookingMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)$/);
  if (bookingMatch && method === 'GET') {
    return withAuth(env, request, (ctx) => bookingDetailRoute(env, decodeURIComponent(bookingMatch[1]), request, ctx));
  }
  if (bookingMatch && method === 'PATCH') return updateBookingRoute(env, decodeURIComponent(bookingMatch[1]), request);
  const bookingReviewMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)\/review$/);
  if (bookingReviewMatch && method === 'POST') return createReviewRoute(env, decodeURIComponent(bookingReviewMatch[1]), request);
  const checkinMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)\/checkin-link$/);
  if (checkinMatch && method === 'GET') return checkinLinkRoute(env, decodeURIComponent(checkinMatch[1]), request);

  // --- Calendar connections ---
  if (path === '/api/v1/calendar/connections' && method === 'POST') return createCalendarConnectionRoute(env, request);
  if (path === '/api/v1/calendar/connections' && method === 'GET') {
    return withAuth(env, request, (ctx) => listCalendarConnectionsRoute(env, url, request, ctx));
  }
  const calendarSyncMatch = path.match(/^\/api\/v1\/calendar\/connections\/([^/]+)\/sync$/);
  if (calendarSyncMatch && method === 'POST') return syncCalendarConnectionRoute(env, decodeURIComponent(calendarSyncMatch[1]), request);

  // --- Management agreements and commissions ---
  if (path === '/api/v1/management-agreements' && method === 'POST') return createAgreementRoute(env, request);
  if (path === '/api/v1/management-agreements' && method === 'GET') {
    return withAuth(env, request, (ctx) => listAgreementsRoute(env, url, request, ctx));
  }
  const agreementMatch = path.match(/^\/api\/v1\/management-agreements\/([^/]+)$/);
  if (agreementMatch && method === 'PATCH') return updateAgreementRoute(env, decodeURIComponent(agreementMatch[1]), request);
  if (path === '/api/v1/commissions' && method === 'GET') {
    return withAuth(env, request, (ctx) => listCommissionsRoute(env, url, request, ctx));
  }

  // --- Invoices and payments ---
  if (path === '/api/v1/invoices' && method === 'GET') {
    return withAuth(env, request, (ctx) => listInvoicesRoute(env, url, request, ctx));
  }
  const invoiceMatch = path.match(/^\/api\/v1\/invoices\/([^/]+)$/);
  if (invoiceMatch && method === 'GET') {
    return withAuth(env, request, (ctx) => invoiceDetailRoute(env, decodeURIComponent(invoiceMatch[1]), request, ctx));
  }
  if (path === '/api/v1/payments/initiate' && method === 'POST') return initiatePaymentRoute(env, request);
  if (path === '/api/v1/payments' && method === 'GET') {
    return withAuth(env, request, (ctx) => listPaymentsRoute(env, url, request, ctx));
  }
  const paymentVerifyMatch = path.match(/^\/api\/v1\/payments\/([^/]+)\/verify$/);
  if (paymentVerifyMatch && method === 'POST') return verifyPaymentRoute(env, decodeURIComponent(paymentVerifyMatch[1]), request);
  const paymentMatch = path.match(/^\/api\/v1\/payments\/([^/]+)$/);
  if (paymentMatch && method === 'GET') {
    return withAuth(env, request, (ctx) => paymentDetailRoute(env, decodeURIComponent(paymentMatch[1]), request, ctx));
  }

  // --- Deposits and refunds ---
  if (path === '/api/v1/deposits' && method === 'GET') {
    return withAuth(env, request, (ctx) => listDepositsRoute(env, url, request, ctx));
  }
  const depositRefundMatch = path.match(/^\/api\/v1\/deposits\/([^/]+)\/refund$/);
  if (depositRefundMatch && method === 'POST') return refundDepositRoute(env, decodeURIComponent(depositRefundMatch[1]), request);
  if (path === '/api/v1/refunds' && method === 'GET') return listRefundsRoute(env, url, request);
  if (path === '/api/v1/refunds' && method === 'POST') return createRefundRoute(env, request);
  const refundMatch = path.match(/^\/api\/v1\/refunds\/([^/]+)$/);
  if (refundMatch && method === 'PATCH') return updateRefundRoute(env, decodeURIComponent(refundMatch[1]), request);

  // --- Subscriptions ---
  if (path === '/api/v1/owner/subscription' && method === 'GET') {
    return withAuth(env, request, (ctx) => ownerSubscriptionRoute(env, request, ctx));
  }
  if (path === '/api/v1/owner/subscriptions' && method === 'POST') return createSubscriptionRoute(env, request);
  const subscriptionMatch = path.match(/^\/api\/v1\/owner\/subscriptions\/([^/]+)$/);
  if (subscriptionMatch && method === 'PATCH') return updateSubscriptionRoute(env, decodeURIComponent(subscriptionMatch[1]), request);
  if (path === '/api/v1/admin/subscriptions/run-renewals' && method === 'POST') return runSubscriptionRenewalsRoute(env, request);

  // --- Expenses, statements and payouts ---
  if (path === '/api/v1/expenses' && method === 'POST') return createExpenseRoute(env, request);
  if (path === '/api/v1/expenses' && method === 'GET') {
    return withAuth(env, request, (ctx) => listExpensesRoute(env, url, request, ctx));
  }
  if (path === '/api/v1/statements/generate' && method === 'POST') return generateStatementRoute(env, request);
  if (path === '/api/v1/owner-statements' && method === 'GET') {
    return withAuth(env, request, (ctx) => listStatementsRoute(env, url, request, ctx));
  }
  if (path === '/api/v1/payouts' && method === 'POST') return createPayoutRoute(env, request);
  if (path === '/api/v1/payouts' && method === 'GET') {
    return withAuth(env, request, (ctx) => listPayoutsRoute(env, url, request, ctx));
  }
  const payoutMatch = path.match(/^\/api\/v1\/payouts\/([^/]+)$/);
  if (payoutMatch && method === 'PATCH') return updatePayoutRoute(env, decodeURIComponent(payoutMatch[1]), request);

  // --- Maintenance ---
  if (path === '/api/v1/maintenance' && method === 'POST') return createMaintenanceRoute(env, request);
  if (path === '/api/v1/maintenance' && method === 'GET') {
    return withAuth(env, request, (ctx) => listMaintenanceRoute(env, url, request, ctx));
  }
  const maintMatch = path.match(/^\/api\/v1\/maintenance\/([^/]+)$/);
  if (maintMatch && method === 'PATCH') return updateMaintenanceRoute(env, decodeURIComponent(maintMatch[1]), request);
  const workOrderCreateMatch = path.match(/^\/api\/v1\/maintenance\/([^/]+)\/work-orders$/);
  if (workOrderCreateMatch && method === 'POST') return createWorkOrderRoute(env, decodeURIComponent(workOrderCreateMatch[1]), request);
  const workOrderMatch = path.match(/^\/api\/v1\/work-orders\/([^/]+)$/);
  if (workOrderMatch && method === 'PATCH') return updateWorkOrderRoute(env, decodeURIComponent(workOrderMatch[1]), request);

  // --- Admin: discovery, connectors, demand and matching ---
  if (path === '/api/v1/admin/discovery/dashboard' && method === 'GET') return adminDiscoveryDashboardRoute(env, request);
  if (path === '/api/v1/admin/discovery/connectors' && (method === 'GET' || method === 'POST')) {
    return adminConnectorsRoute(env, null, request);
  }
  const connectorMatch = path.match(/^\/api\/v1\/admin\/discovery\/connectors\/([^/]+)$/);
  if (connectorMatch && (method === 'GET' || method === 'PATCH')) {
    return adminConnectorsRoute(env, decodeURIComponent(connectorMatch[1]), request);
  }
  const connectorRunMatch = path.match(/^\/api\/v1\/admin\/discovery\/connectors\/([^/]+)\/run$/);
  if (connectorRunMatch && method === 'POST') {
    return adminConnectorRunRoute(env, decodeURIComponent(connectorRunMatch[1]), request);
  }
  const connectorRunsMatch = path.match(/^\/api\/v1\/admin\/discovery\/connectors\/([^/]+)\/runs$/);
  if (connectorRunsMatch && method === 'GET') {
    return adminConnectorRunsRoute(env, decodeURIComponent(connectorRunsMatch[1]), url, request);
  }
  if (path === '/api/v1/admin/discovery/run-due' && method === 'POST') return adminRunDueRoute(env, request);
  if (path === '/api/v1/admin/discovery/items' && method === 'GET') return adminDiscoveryItemsRoute(env, url, request);
  const itemMatch = path.match(/^\/api\/v1\/admin\/discovery\/items\/([^/]+)$/);
  if (itemMatch && method === 'PATCH') return adminUpdateItemStatusRoute(env, decodeURIComponent(itemMatch[1]), request);
  const itemVerifyMatch = path.match(/^\/api\/v1\/admin\/discovery\/items\/([^/]+)\/verify$/);
  if (itemVerifyMatch && method === 'POST') return adminVerifyItemRoute(env, decodeURIComponent(itemVerifyMatch[1]), request);
  if (path === '/api/v1/admin/demand' && method === 'GET') return adminDemandListRoute(env, url, request);
  if (path === '/api/v1/admin/matching/run' && method === 'POST') return adminRunMatchingRoute(env, request);
  if (path === '/api/v1/admin/dashboard' && method === 'GET') return adminDashboardRoute(env, request);
  if (path === '/api/v1/admin/billing-rules' && method === 'GET') {
    return withAuth(env, request, (ctx) => adminBillingRulesRoute(env, request, ctx));
  }
  const ruleMatch = path.match(/^\/api\/v1\/admin\/billing-rules\/([^/]+)$/);
  if (ruleMatch && method === 'PATCH') return updateBillingRuleRoute(env, decodeURIComponent(ruleMatch[1]), request);
  if (path === '/api/v1/admin/pricing-plans' && method === 'GET') return adminPricingPlansRoute(env, request);
  if (path === '/api/v1/admin/pricing-plans' && method === 'POST') return adminPricingPlansRoute(env, request);
  const planMatch = path.match(/^\/api\/v1\/admin\/pricing-plans\/([^/]+)$/);
  if (planMatch && method === 'PATCH') return updatePricingPlanRoute(env, decodeURIComponent(planMatch[1]), request);
  if (path === '/api/v1/admin/coupons' && (method === 'GET' || method === 'POST')) return couponsRoute(env, request);
  const waiveMatch = path.match(/^\/api\/v1\/admin\/invoices\/([^/]+)\/waive$/);
  if (waiveMatch && method === 'POST') return waiveInvoiceRoute(env, decodeURIComponent(waiveMatch[1]), request);
  const suspendMatch = path.match(/^\/api\/v1\/admin\/users\/([^/]+)\/suspend$/);
  if (suspendMatch && method === 'POST') return suspendUserRoute(env, decodeURIComponent(suspendMatch[1]), request);
  const rolesMatch = path.match(/^\/api\/v1\/admin\/users\/([^/]+)\/roles$/);
  if (rolesMatch && method === 'POST') return assignUserRolesRoute(env, decodeURIComponent(rolesMatch[1]), request);
  if (path === '/api/v1/admin/payments/reconciliation' && method === 'GET') return adminReconciliationListRoute(env, url, request);
  const reconcileMatch = path.match(/^\/api\/v1\/admin\/payments\/([^/]+)\/reconcile$/);
  if (reconcileMatch && method === 'POST') return reconcilePaymentRoute(env, decodeURIComponent(reconcileMatch[1]), request);
  if (path === '/api/v1/admin/audit-logs' && method === 'GET') return auditLogsRoute(env, url, request);
  if (path === '/api/v1/admin/reports' && method === 'GET') return adminReportsRoute(env, url, request);
  if (path === '/api/v1/owner/reports' && method === 'GET') {
    return withAuth(env, request, (ctx) => ownerReportsRoute(env, url, request, ctx));
  }

  // --- Notifications ---
  if (path === '/api/v1/notifications' && (method === 'GET' || method === 'POST')) {
    return withAuth(env, request, (ctx) => notificationsRoute(env, request, ctx));
  }

  // Unmatched platform paths still fall through to the legacy 404 handler, except
  // known prefixes where a method mismatch should not silently hit a legacy route.
  if (
    path.startsWith('/api/v1/pricing/') ||
    path.startsWith('/api/v1/properties') ||
    path.startsWith('/api/v1/tenants') ||
    path.startsWith('/api/v1/tenant-') ||
    path.startsWith('/api/v1/leases') ||
    path.startsWith('/api/v1/bookings') ||
    path.startsWith('/api/v1/calendar/') ||
    path.startsWith('/api/v1/payments') ||
    path.startsWith('/api/v1/invoices') ||
    path.startsWith('/api/v1/deposits') ||
    path.startsWith('/api/v1/refunds') ||
    path.startsWith('/api/v1/payouts') ||
    path.startsWith('/api/v1/expenses') ||
    path.startsWith('/api/v1/maintenance') ||
    path.startsWith('/api/v1/work-orders') ||
    path.startsWith('/api/v1/admin/') ||
    path.startsWith('/api/v1/owner/') ||
    path.startsWith('/api/v1/management-agreements') ||
    path.startsWith('/api/v1/commissions') ||
    path.startsWith('/api/v1/marketplace') ||
    path.startsWith('/api/v1/demand') ||
    path.startsWith('/api/v1/matches') ||
    path.startsWith('/api/v1/enquiries') ||
    path.startsWith('/api/v1/viewings') ||
    path.startsWith('/api/v1/offers') ||
    path.startsWith('/api/v1/saved-properties') ||
    path.startsWith('/api/v1/notifications') ||
    path.startsWith('/api/v1/owner-statements') ||
    path.startsWith('/api/v1/owner-subscriptions')
  ) {
    return jsonError('NOT_FOUND', 'Route not found', 404, request, env);
  }

  return null;
}
