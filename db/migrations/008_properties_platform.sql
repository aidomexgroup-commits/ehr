-- 008_properties_platform.sql
-- ERIKOT PROPERTIES unified platform foundation.
--
-- Additive, non-destructive migration. Existing tables (users, listings,
-- advertiser_profiles, locations, categories, legal records) are preserved.
-- New tables implement property management, tenants, landlords, leases,
-- short-stay bookings, configurable pricing, invoices, payments, MarzPay
-- transaction records, deposits, ledger, maintenance and owner payouts.
--
-- Uses D1/SQLite. All money is stored as integer UGX unless a currency column
-- is present. Percentages are stored in basis points (100 = 1%).
--
-- ROLLBACK PLAN (manual, backup first; never run against production blindly):
--   Drop the new triggers, then tables in reverse dependency order:
--   trg_bookings_no_overlap_insert, trg_bookings_no_overlap_update,
--   trg_ledger_entries_no_update, trg_ledger_entries_no_delete,
--   trg_audit_logs_no_delete.
--   Drop tables added below. Existing tables are unchanged except for the
--   nullable/defaulted columns added to listings and audit_logs.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Small additions to existing tables
-- ---------------------------------------------------------------------------

ALTER TABLE listings ADD COLUMN property_id TEXT;
ALTER TABLE listings ADD COLUMN billing_rule_snapshot TEXT;

ALTER TABLE audit_logs ADD COLUMN actor_role TEXT;
ALTER TABLE audit_logs ADD COLUMN metadata_json TEXT;
ALTER TABLE audit_logs ADD COLUMN before_json TEXT;
ALTER TABLE audit_logs ADD COLUMN after_json TEXT;

-- ---------------------------------------------------------------------------
-- Authentication sessions and RBAC
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  user_agent_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_by TEXT REFERENCES users(id),
  assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, role_id)
);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role_id);

INSERT OR IGNORE INTO roles (id, code, name, description, is_system) VALUES
  ('role-super-admin', 'super_admin', 'Super Administrator', 'Full platform access', 1),
  ('role-operations-admin', 'operations_admin', 'Operations Administrator', 'Day-to-day operations', 1),
  ('role-finance-admin', 'finance_admin', 'Finance Administrator', 'Billing, payments, payouts', 1),
  ('role-property-manager', 'property_manager', 'Property Manager', 'Manages assigned properties', 1),
  ('role-owner', 'owner', 'Property Owner', 'Landlord or property owner', 1),
  ('role-tenant', 'tenant', 'Tenant', 'Long-term tenant', 1),
  ('role-host', 'host', 'Short-Stay Host', 'Hosts short-stay listings', 1),
  ('role-guest', 'guest', 'Guest', 'Short-stay guest', 1),
  ('role-maintenance', 'maintenance', 'Maintenance Staff', 'Handles work orders', 1);

INSERT OR IGNORE INTO permissions (id, code, description) VALUES
  ('perm-properties-manage', 'properties.manage', 'Create and edit properties and units'),
  ('perm-tenants-manage', 'tenants.manage', 'Manage tenants and applications'),
  ('perm-leases-manage', 'leases.manage', 'Manage tenancies and leases'),
  ('perm-bookings-manage', 'bookings.manage', 'Manage short-stay bookings and calendars'),
  ('perm-billing-configure', 'billing.configure', 'Configure pricing rules, plans and commissions'),
  ('perm-payments-view', 'payments.view', 'View payments and reconciliation'),
  ('perm-payments-refund', 'payments.refund', 'Issue refunds'),
  ('perm-payouts-approve', 'payouts.approve', 'Approve owner payouts'),
  ('perm-maintenance-manage', 'maintenance.manage', 'Manage maintenance and work orders'),
  ('perm-reports-view', 'reports.view', 'View financial reports'),
  ('perm-admin-manage', 'admin.manage', 'Manage users, roles and platform settings');

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role-super-admin', id FROM permissions;

INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES
  ('role-operations-admin', 'perm-properties-manage'),
  ('role-operations-admin', 'perm-tenants-manage'),
  ('role-operations-admin', 'perm-leases-manage'),
  ('role-operations-admin', 'perm-bookings-manage'),
  ('role-operations-admin', 'perm-maintenance-manage'),
  ('role-operations-admin', 'perm-reports-view'),
  ('role-finance-admin', 'perm-billing-configure'),
  ('role-finance-admin', 'perm-payments-view'),
  ('role-finance-admin', 'perm-payments-refund'),
  ('role-finance-admin', 'perm-payouts-approve'),
  ('role-finance-admin', 'perm-reports-view'),
  ('role-property-manager', 'perm-properties-manage'),
  ('role-property-manager', 'perm-tenants-manage'),
  ('role-property-manager', 'perm-leases-manage'),
  ('role-property-manager', 'perm-bookings-manage'),
  ('role-property-manager', 'perm-maintenance-manage'),
  ('role-maintenance', 'perm-maintenance-manage');

-- ---------------------------------------------------------------------------
-- Configurable pricing engine (no rates hardcoded in application code)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS billing_rules (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL CHECK (scope IN ('tenant','owner','short_stay','commission','payment','penalty')),
  label TEXT NOT NULL,
  description TEXT,
  charge_type TEXT NOT NULL CHECK (charge_type IN ('fixed','percent','free')),
  -- UGX for fixed, basis points for percent (100 = 1%), 0 for free.
  value INTEGER NOT NULL DEFAULT 0 CHECK (value >= 0),
  applies_to TEXT,
  currency TEXT NOT NULL DEFAULT 'UGX',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  is_optional INTEGER NOT NULL DEFAULT 0 CHECK (is_optional IN (0,1)),
  owner_configurable INTEGER NOT NULL DEFAULT 1 CHECK (owner_configurable IN (0,1)),
  effective_from TEXT,
  updated_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_billing_rules_scope ON billing_rules(scope, is_active);

CREATE TABLE IF NOT EXISTS pricing_change_log (
  id TEXT PRIMARY KEY,
  rule_table TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_code TEXT,
  previous_value_json TEXT,
  new_value_json TEXT,
  changed_by TEXT REFERENCES users(id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_pricing_change_log_rule ON pricing_change_log(rule_table, rule_id, created_at);

CREATE TABLE IF NOT EXISTS pricing_plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  monthly_price INTEGER NOT NULL DEFAULT 0 CHECK (monthly_price >= 0),
  annual_price INTEGER NOT NULL DEFAULT 0 CHECK (annual_price >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  features_json TEXT NOT NULL DEFAULT '[]',
  max_properties INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS owner_subscriptions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  plan_id TEXT NOT NULL REFERENCES pricing_plans(id),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly','annual')),
  amount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'UGX',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','past_due','cancelled','expired')),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  auto_renew INTEGER NOT NULL DEFAULT 1 CHECK (auto_renew IN (0,1)),
  invoice_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_owner_subscriptions_owner ON owner_subscriptions(owner_id, status);

CREATE TABLE IF NOT EXISTS management_agreements (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  property_id TEXT,
  agreement_type TEXT NOT NULL CHECK (agreement_type IN
    ('tenant_placement','rent_collection','full_management','featured_listing','inspection','photography')),
  rate_bp INTEGER NOT NULL DEFAULT 0 CHECK (rate_bp >= 0 AND rate_bp <= 10000),
  fixed_fee INTEGER NOT NULL DEFAULT 0 CHECK (fixed_fee >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','terminated')),
  agreed_by_owner_at TEXT,
  document_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_management_agreements_owner ON management_agreements(owner_id, status);

-- Seed editable default charges (administrators can change every value).
INSERT OR IGNORE INTO billing_rules
  (id, code, scope, label, description, charge_type, value, applies_to, is_active, is_optional)
VALUES
  ('rule-tenant-registration', 'tenant_registration', 'tenant', 'Account registration', 'Always free', 'free', 0, NULL, 1, 0),
  ('rule-tenant-browsing', 'tenant_browsing', 'tenant', 'Property browsing', 'Always free', 'free', 0, NULL, 1, 0),
  ('rule-tenant-enquiry', 'tenant_enquiry', 'tenant', 'Property enquiry', 'Always free', 'free', 0, NULL, 1, 0),
  ('rule-tenant-viewing', 'tenant_viewing', 'tenant', 'Property viewing', 'Optional viewing fee, configurable by property or service', 'fixed', 10000, NULL, 0, 1),
  ('rule-tenant-booking', 'tenant_booking_reservation', 'tenant', 'Booking reservation fee', 'Charged once per confirmed booking request', 'fixed', 20000, NULL, 1, 0),
  ('rule-tenant-agreement', 'tenant_tenancy_agreement', 'tenant', 'Tenancy agreement processing', 'Charged once per agreement', 'fixed', 30000, NULL, 1, 0),
  ('rule-tenant-convenience', 'tenant_payment_convenience_fee', 'payment', 'Payment convenience fee', 'Percent of payment amount (basis points)', 'percent', 150, 'payment_amount', 1, 0),
  ('rule-tenant-maintenance', 'tenant_maintenance_request', 'tenant', 'Maintenance request', 'Always free', 'free', 0, NULL, 1, 0),
  ('rule-ss-guest-fee', 'short_stay_guest_service_fee', 'short_stay', 'Guest service fee', 'Percent of eligible accommodation subtotal', 'percent', 500, 'accommodation_subtotal', 1, 0),
  ('rule-ss-commission', 'short_stay_platform_commission', 'short_stay', 'Platform commission (short stay)', 'Percent of eligible accommodation subtotal', 'percent', 1000, 'accommodation_subtotal', 1, 0),
  ('rule-ss-cancellation', 'short_stay_cancellation_fee', 'short_stay', 'Cancellation fee', 'Percent of accommodation subtotal', 'percent', 2000, 'accommodation_subtotal', 1, 0),
  ('rule-ss-tax', 'short_stay_tax', 'short_stay', 'Applicable taxes', 'Percent of accommodation subtotal', 'percent', 0, 'accommodation_subtotal', 1, 0),
  ('rule-comm-placement', 'commission_tenant_placement', 'commission', 'Tenant placement commission', 'Default percent of one month rent', 'percent', 750, 'monthly_rent', 1, 0),
  ('rule-comm-collection', 'commission_rent_collection', 'commission', 'Rent collection commission', 'Default percent of rent collected', 'percent', 400, 'rent_collected', 1, 0),
  ('rule-comm-full', 'commission_full_management', 'commission', 'Full property management commission', 'Default percent of monthly rent', 'percent', 1000, 'monthly_rent', 1, 0),
  ('rule-owner-featured', 'owner_featured_listing', 'owner', 'Featured listing', 'Per month', 'fixed', 20000, 'per_month', 1, 1),
  ('rule-owner-inspection', 'owner_property_inspection', 'owner', 'Property inspection', 'Per inspection', 'fixed', 40000, 'per_inspection', 1, 1),
  ('rule-late-rent', 'rent_late_penalty', 'penalty', 'Late rent penalty', 'Percent of overdue rent after grace period', 'percent', 500, 'overdue_rent', 1, 0);

INSERT OR IGNORE INTO pricing_plans
  (id, code, name, description, monthly_price, annual_price, features_json, max_properties, sort_order)
VALUES
  ('plan-basic', 'basic', 'Basic Owner', 'Free listing and enquiry tools', 0, 0,
   '["Register an owner account","Register properties","Upload property photographs","Publish standard listings","Receive tenant enquiries","Manage availability","View booking requests","Basic property information"]', 3, 10),
  ('plan-professional', 'professional', 'Professional Owner', 'Priority visibility and rent tracking', 30000, 300000,
   '["All Basic features","Priority property visibility","Tenant application management","Rent payment tracking","Automated rent reminders","Financial statements","Maintenance tracking","Booking and occupancy reports"]', 10, 20),
  ('plan-premium', 'premium', 'Premium Property Manager', 'Full portfolio management', 75000, 750000,
   '["All Professional features","Multiple property management","Advanced tenant management","Automated invoices and receipts","Expense tracking","Owner financial statements","Maintenance coordination","Occupancy analytics","Revenue performance reports","Advanced portfolio management"]', NULL, 30);

-- ---------------------------------------------------------------------------
-- Owners, properties and units
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS owners (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  owner_type TEXT NOT NULL DEFAULT 'individual' CHECK (owner_type IN ('individual','corporate','management_company')),
  company_name TEXT,
  phone TEXT,
  payout_phone TEXT,
  address TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending','verified','rejected')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  listing_id TEXT,
  reference TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  property_type TEXT NOT NULL,
  description TEXT,
  country TEXT NOT NULL DEFAULT 'Uganda',
  district TEXT,
  town_name TEXT,
  address TEXT,
  latitude REAL,
  longitude REAL,
  image_url TEXT,
  amenities_json TEXT NOT NULL DEFAULT '[]',
  house_rules TEXT,
  checkin_instructions TEXT,
  checkout_instructions TEXT,
  rental_model TEXT NOT NULL DEFAULT 'long_term' CHECK (rental_model IN ('long_term','short_term','both')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive','archived')),
  max_guests INTEGER,
  bedrooms INTEGER,
  bathrooms INTEGER,
  nightly_rate INTEGER CHECK (nightly_rate IS NULL OR nightly_rate >= 0),
  weekly_rate INTEGER CHECK (weekly_rate IS NULL OR weekly_rate >= 0),
  monthly_rate INTEGER CHECK (monthly_rate IS NULL OR monthly_rate >= 0),
  cleaning_fee INTEGER NOT NULL DEFAULT 0 CHECK (cleaning_fee >= 0),
  security_deposit INTEGER NOT NULL DEFAULT 0 CHECK (security_deposit >= 0),
  extra_guest_fee INTEGER NOT NULL DEFAULT 0 CHECK (extra_guest_fee >= 0),
  extra_guest_threshold INTEGER NOT NULL DEFAULT 0 CHECK (extra_guest_threshold >= 0),
  late_checkout_fee INTEGER NOT NULL DEFAULT 0 CHECK (late_checkout_fee >= 0),
  instant_booking INTEGER NOT NULL DEFAULT 0 CHECK (instant_booking IN (0,1)),
  currency TEXT NOT NULL DEFAULT 'UGX',
  ical_export_token TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_properties_owner ON properties(owner_id, status);
CREATE INDEX IF NOT EXISTS idx_properties_type ON properties(property_type, rental_model, status);

CREATE TABLE IF NOT EXISTS property_units (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_number TEXT NOT NULL,
  unit_type TEXT,
  floor TEXT,
  bedrooms INTEGER,
  bathrooms INTEGER,
  rent_amount INTEGER CHECK (rent_amount IS NULL OR rent_amount >= 0),
  nightly_rate INTEGER CHECK (nightly_rate IS NULL OR nightly_rate >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','occupied','reserved','maintenance','inactive')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (property_id, unit_number)
);
CREATE INDEX IF NOT EXISTS idx_property_units_property ON property_units(property_id, status);

-- ---------------------------------------------------------------------------
-- Tenants, applications and leases
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  tenant_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  photo_url TEXT,
  date_of_birth TEXT,
  nationality TEXT,
  -- Sensitive identity numbers are stored encrypted; only last 4 digits clear.
  national_id_enc TEXT,
  national_id_last4 TEXT,
  phone TEXT,
  email TEXT,
  residential_address TEXT,
  emergency_contact_json TEXT,
  next_of_kin_json TEXT,
  occupation TEXT,
  employer TEXT,
  monthly_income INTEGER,
  status TEXT NOT NULL DEFAULT 'applicant'
    CHECK (status IN ('applicant','screening','approved','active','notice','moved_out','archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tenants_user ON tenants(user_id);
CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);

CREATE TABLE IF NOT EXISTS tenant_documents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded','verified','rejected')),
  uploaded_by TEXT REFERENCES users(id),
  uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tenant_documents_tenant ON tenant_documents(tenant_id);

CREATE TABLE IF NOT EXISTS tenant_applications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id),
  unit_id TEXT REFERENCES property_units(id),
  desired_move_in TEXT,
  occupants INTEGER NOT NULL DEFAULT 1 CHECK (occupants >= 1),
  employment_info TEXT,
  income_declared INTEGER,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','under_review','awaiting_information','approved','rejected','withdrawn')),
  rejection_reason TEXT,
  notes TEXT,
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tenant_applications_tenant ON tenant_applications(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_tenant_applications_property ON tenant_applications(property_id, status);

CREATE TABLE IF NOT EXISTS application_references (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES tenant_applications(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  phone TEXT,
  email TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leases (
  id TEXT PRIMARY KEY,
  agreement_number TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  property_id TEXT NOT NULL REFERENCES properties(id),
  unit_id TEXT REFERENCES property_units(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  rent_amount INTEGER NOT NULL CHECK (rent_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  billing_frequency TEXT NOT NULL DEFAULT 'monthly'
    CHECK (billing_frequency IN ('monthly','quarterly','semi_annual','annual')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  due_day INTEGER NOT NULL DEFAULT 1 CHECK (due_day BETWEEN 1 AND 28),
  grace_period_days INTEGER NOT NULL DEFAULT 5 CHECK (grace_period_days >= 0),
  deposit_amount INTEGER NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
  penalty_rate_bp INTEGER NOT NULL DEFAULT 0 CHECK (penalty_rate_bp >= 0),
  utilities_json TEXT NOT NULL DEFAULT '[]',
  terms_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_signature','active','expired','terminated','cancelled')),
  signed_at TEXT,
  terminated_at TEXT,
  termination_reason TEXT,
  document_url TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_leases_tenant ON leases(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_leases_owner ON leases(owner_id, status);
CREATE INDEX IF NOT EXISTS idx_leases_property ON leases(property_id, status);
-- A unit cannot have two active long-term tenancies at the same time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_leases_active_unit
  ON leases(unit_id) WHERE status = 'active' AND unit_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS lease_versions (
  id TEXT PRIMARY KEY,
  lease_id TEXT NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  changes_json TEXT,
  snapshot_json TEXT NOT NULL,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (lease_id, version)
);

CREATE TABLE IF NOT EXISTS lease_events (
  id TEXT PRIMARY KEY,
  lease_id TEXT NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  description TEXT,
  actor_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_lease_events_lease ON lease_events(lease_id, created_at);

CREATE TABLE IF NOT EXISTS rent_schedules (
  id TEXT PRIMARY KEY,
  lease_id TEXT NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  due_date TEXT NOT NULL,
  amount_due INTEGER NOT NULL CHECK (amount_due >= 0),
  amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status TEXT NOT NULL DEFAULT 'upcoming'
    CHECK (status IN ('upcoming','due','partially_paid','paid','overdue','cancelled')),
  invoice_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (lease_id, period_start)
);
CREATE INDEX IF NOT EXISTS idx_rent_schedules_due ON rent_schedules(due_date, status);

-- ---------------------------------------------------------------------------
-- Invoices, payments, webhooks and ledger
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_type TEXT NOT NULL
    CHECK (invoice_type IN ('rent','booking','subscription','tenant_fee','owner_service','utility','penalty','deposit')),
  tenant_id TEXT REFERENCES tenants(id),
  guest_id TEXT REFERENCES guests(id),
  owner_id TEXT REFERENCES users(id),
  lease_id TEXT REFERENCES leases(id),
  booking_id TEXT REFERENCES bookings(id),
  subscription_id TEXT REFERENCES owner_subscriptions(id),
  property_id TEXT REFERENCES properties(id),
  payer_user_id TEXT REFERENCES users(id),
  currency TEXT NOT NULL DEFAULT 'UGX',
  subtotal INTEGER NOT NULL DEFAULT 0,
  fees_total INTEGER NOT NULL DEFAULT 0,
  tax_total INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  amount_paid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'issued'
    CHECK (status IN ('draft','issued','partially_paid','paid','void','overdue')),
  due_date TEXT,
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  -- Historical pricing/rules snapshot preserved for this invoice.
  pricing_snapshot_json TEXT,
  notes TEXT,
  -- Idempotency key: prevents duplicate invoices for the same booking, lease
  -- period or service request. NULL values are allowed and not considered duplicates.
  source_key TEXT UNIQUE,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant ON invoices(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices(owner_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_type ON invoices(invoice_type, status, created_at);

CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_amount INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0,
  is_refundable INTEGER NOT NULL DEFAULT 0 CHECK (is_refundable IN (0,1)),
  metadata_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id, sort_order);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  payment_reference TEXT NOT NULL UNIQUE,
  invoice_id TEXT REFERENCES invoices(id),
  payer_user_id TEXT REFERENCES users(id),
  payment_type TEXT NOT NULL
    CHECK (payment_type IN ('rent','booking','subscription','tenant_fee','owner_service','deposit','refund','payout','other')),
  provider TEXT NOT NULL DEFAULT 'marzpay',
  provider_reference TEXT UNIQUE,
  provider_tx_uuid TEXT,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  phone_number TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','successful','failed','cancelled','refunded','partially_refunded')),
  failure_reason TEXT,
  paid_at TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_payer ON payments(payer_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_provider_ref ON payments(provider_tx_uuid);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status, created_at);

CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'marzpay',
  provider_reference TEXT,
  request_json TEXT,
  response_json TEXT,
  status TEXT NOT NULL DEFAULT 'initiated',
  error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_payment ON payment_attempts(payment_id, created_at);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'marzpay',
  event_type TEXT,
  provider_reference TEXT,
  transaction_uuid TEXT,
  signature_valid INTEGER NOT NULL DEFAULT 0 CHECK (signature_valid IN (0,1)),
  payload_hash TEXT NOT NULL UNIQUE,
  raw_payload_json TEXT NOT NULL,
  processed INTEGER NOT NULL DEFAULT 0 CHECK (processed IN (0,1)),
  processing_result TEXT,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_webhook_events_ref ON payment_webhook_events(provider_reference, received_at);

CREATE TABLE IF NOT EXISTS payment_reconciliation (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  provider_tx_uuid TEXT,
  expected_amount INTEGER NOT NULL,
  provider_amount INTEGER,
  provider_charge INTEGER,
  provider_net_amount INTEGER,
  difference INTEGER,
  status TEXT NOT NULL DEFAULT 'matched' CHECK (status IN ('matched','mismatch','resolved')),
  reconciled_by TEXT REFERENCES users(id),
  notes TEXT,
  reconciled_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reconciliation_payment ON payment_reconciliation(payment_id);

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('asset','liability','income','expense','equity')),
  currency TEXT NOT NULL DEFAULT 'UGX',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  entry_group_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES ledger_accounts(id),
  direction TEXT NOT NULL CHECK (direction IN ('debit','credit')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  reference_type TEXT,
  reference_id TEXT,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_group ON ledger_entries(entry_group_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_ref ON ledger_entries(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_account ON ledger_entries(account_id, created_at);

-- The ledger is append-only: financial history must not be edited or deleted.
CREATE TRIGGER IF NOT EXISTS trg_ledger_entries_no_update
BEFORE UPDATE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger entries are append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_ledger_entries_no_delete
BEFORE DELETE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger entries are append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit logs are append-only');
END;

INSERT OR IGNORE INTO ledger_accounts (id, code, name, type) VALUES
  ('acct-cash', '1000', 'Cash and provider wallet', 'asset'),
  ('acct-marzpay-clearing', '1100', 'MarzPay clearing', 'asset'),
  ('acct-owner-payable', '2000', 'Owner funds payable', 'liability'),
  ('acct-deposits-payable', '2100', 'Security deposits payable', 'liability'),
  ('acct-rent-income', '4000', 'Rental income', 'income'),
  ('acct-booking-income', '4100', 'Short-stay booking income', 'income'),
  ('acct-tenant-fee-income', '4200', 'Tenant service fee income', 'income'),
  ('acct-commission-income', '4300', 'Platform commission income', 'income'),
  ('acct-subscription-income', '4400', 'Owner subscription income', 'income'),
  ('acct-cleaning-income', '4500', 'Cleaning fee income (owner)', 'income'),
  ('acct-processing-expense', '5000', 'Payment processing fees', 'expense'),
  ('acct-refunds', '5100', 'Refunds and reversals', 'expense');

-- ---------------------------------------------------------------------------
-- Security deposits and refunds
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS deposits (
  id TEXT PRIMARY KEY,
  deposit_reference TEXT NOT NULL UNIQUE,
  deposit_type TEXT NOT NULL CHECK (deposit_type IN ('lease','booking','reservation')),
  tenant_id TEXT REFERENCES tenants(id),
  guest_id TEXT REFERENCES guests(id),
  property_id TEXT REFERENCES properties(id),
  unit_id TEXT REFERENCES property_units(id),
  lease_id TEXT REFERENCES leases(id),
  booking_id TEXT REFERENCES bookings(id),
  payer_user_id TEXT REFERENCES users(id),
  amount_required INTEGER NOT NULL CHECK (amount_required >= 0),
  amount_received INTEGER NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  payment_id TEXT REFERENCES payments(id),
  purpose TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','held','partially_refunded','refunded','forfeited','applied')),
  deductions_total INTEGER NOT NULL DEFAULT 0,
  deduction_details_json TEXT NOT NULL DEFAULT '[]',
  refund_amount INTEGER NOT NULL DEFAULT 0,
  refunded_at TEXT,
  authorized_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_deposits_lease ON deposits(lease_id, status);
CREATE INDEX IF NOT EXISTS idx_deposits_booking ON deposits(booking_id, status);
CREATE INDEX IF NOT EXISTS idx_deposits_tenant ON deposits(tenant_id, status);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  payment_id TEXT REFERENCES payments(id),
  invoice_id TEXT REFERENCES invoices(id),
  deposit_id TEXT REFERENCES deposits(id),
  booking_id TEXT REFERENCES bookings(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','approved','processing','completed','rejected')),
  requested_by TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  provider_reference TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_refunds_status ON refunds(status, created_at);

-- ---------------------------------------------------------------------------
-- Commissions, guests, short-stay bookings and calendars
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS commissions (
  id TEXT PRIMARY KEY,
  agreement_id TEXT REFERENCES management_agreements(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  property_id TEXT REFERENCES properties(id),
  lease_id TEXT REFERENCES leases(id),
  booking_id TEXT REFERENCES bookings(id),
  commission_type TEXT NOT NULL
    CHECK (commission_type IN ('tenant_placement','rent_collection','full_management','short_stay')),
  basis_amount INTEGER NOT NULL DEFAULT 0,
  rate_bp INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'UGX',
  period TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','invoiced','collected','waived')),
  invoice_id TEXT REFERENCES invoices(id),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_commissions_owner ON commissions(owner_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_commissions_lease ON commissions(lease_id);
CREATE INDEX IF NOT EXISTS idx_commissions_booking ON commissions(booking_id);
-- Guard against duplicate commissions for the same service and period.
CREATE UNIQUE INDEX IF NOT EXISTS idx_commissions_unique_service
  ON commissions(COALESCE(lease_id,''), COALESCE(booking_id,''), commission_type, COALESCE(period,''));

CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  id_type TEXT,
  id_last4 TEXT,
  nationality TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_guests_user ON guests(user_id);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_reference TEXT NOT NULL UNIQUE,
  property_id TEXT NOT NULL REFERENCES properties(id),
  unit_id TEXT REFERENCES property_units(id),
  guest_id TEXT REFERENCES guests(id),
  user_id TEXT REFERENCES users(id),
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  nights INTEGER NOT NULL CHECK (nights > 0),
  adults INTEGER NOT NULL DEFAULT 1 CHECK (adults >= 1),
  children INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','awaiting_approval','confirmed','checked_in','checked_out','cancelled','declined','expired')),
  source TEXT NOT NULL DEFAULT 'platform'
    CHECK (source IN ('platform','airbnb','booking_com','vrbo','manual')),
  guest_message TEXT,
  total_accommodation INTEGER NOT NULL DEFAULT 0,
  cleaning_fee INTEGER NOT NULL DEFAULT 0,
  extra_guest_fee INTEGER NOT NULL DEFAULT 0,
  guest_service_fee INTEGER NOT NULL DEFAULT 0,
  tax_total INTEGER NOT NULL DEFAULT 0,
  other_fees INTEGER NOT NULL DEFAULT 0,
  total_guest_charge INTEGER NOT NULL DEFAULT 0,
  deposit_amount INTEGER NOT NULL DEFAULT 0,
  platform_commission INTEGER NOT NULL DEFAULT 0,
  owner_payout_amount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'UGX',
  pricing_snapshot_json TEXT,
  payment_status TEXT NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid','partially_paid','paid','refunded')),
  invoice_id TEXT,
  approved_by TEXT REFERENCES users(id),
  cancellation_reason TEXT,
  cancelled_at TEXT,
  cancellation_fee INTEGER NOT NULL DEFAULT 0,
  checked_in_at TEXT,
  checked_out_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (check_out > check_in)
);
CREATE INDEX IF NOT EXISTS idx_bookings_property ON bookings(property_id, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_bookings_guest ON bookings(guest_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status, created_at);

CREATE TABLE IF NOT EXISTS booking_guests (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  guest_id TEXT REFERENCES guests(id),
  full_name TEXT NOT NULL,
  age_group TEXT NOT NULL DEFAULT 'adult' CHECK (age_group IN ('adult','child')),
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0,1))
);

CREATE TABLE IF NOT EXISTS booking_availability (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES property_units(id) ON DELETE CASCADE,
  stay_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','booked','blocked','maintenance','external')),
  booking_id TEXT REFERENCES bookings(id),
  source TEXT,
  note TEXT,
  UNIQUE (property_id, unit_id, stay_date)
);

CREATE TABLE IF NOT EXISTS external_calendar_connections (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES property_units(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('airbnb','booking_com','vrbo','other')),
  ical_url TEXT NOT NULL,
  export_token TEXT UNIQUE,
  last_synced_at TEXT,
  last_status TEXT,
  last_error TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS external_calendar_events (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES external_calendar_connections(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES property_units(id),
  external_uid TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  summary TEXT,
  description TEXT,
  raw_json TEXT,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (connection_id, external_uid)
);

CREATE TABLE IF NOT EXISTS room_blocks (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES property_units(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  block_type TEXT NOT NULL DEFAULT 'owner' CHECK (block_type IN ('owner','maintenance','external','other')),
  source_connection_id TEXT REFERENCES external_calendar_connections(id) ON DELETE SET NULL,
  external_uid TEXT,
  summary TEXT,
  note TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (end_date > start_date)
);
CREATE INDEX IF NOT EXISTS idx_room_blocks_property ON room_blocks(property_id, start_date, end_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_room_blocks_external_uid
  ON room_blocks(source_connection_id, external_uid) WHERE external_uid IS NOT NULL;

-- Prevent overlapping confirmed/checked-in bookings and room blocks at the
-- database level. Actual booking dates are [check_in, check_out).
CREATE TRIGGER IF NOT EXISTS trg_bookings_no_overlap_insert
BEFORE INSERT ON bookings
WHEN NEW.status IN ('confirmed','checked_in')
BEGIN
  SELECT CASE WHEN (
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.property_id = NEW.property_id
        AND (NEW.unit_id IS NULL OR b.unit_id IS NULL OR b.unit_id = NEW.unit_id)
        AND b.status IN ('confirmed','checked_in')
        AND b.check_in < NEW.check_out AND b.check_out > NEW.check_in
    )
    OR EXISTS (
      SELECT 1 FROM room_blocks rb
      WHERE rb.property_id = NEW.property_id
        AND (NEW.unit_id IS NULL OR rb.unit_id IS NULL OR rb.unit_id = NEW.unit_id)
        AND rb.start_date < NEW.check_out AND rb.end_date > NEW.check_in
    )
  ) THEN RAISE(ABORT, 'booking overlaps an existing confirmed booking or block') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_bookings_no_overlap_update
BEFORE UPDATE OF status, check_in, check_out, unit_id, property_id ON bookings
WHEN NEW.status IN ('confirmed','checked_in')
BEGIN
  SELECT CASE WHEN (
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id <> NEW.id
        AND b.property_id = NEW.property_id
        AND (NEW.unit_id IS NULL OR b.unit_id IS NULL OR b.unit_id = NEW.unit_id)
        AND b.status IN ('confirmed','checked_in')
        AND b.check_in < NEW.check_out AND b.check_out > NEW.check_in
    )
    OR EXISTS (
      SELECT 1 FROM room_blocks rb
      WHERE rb.property_id = NEW.property_id
        AND (NEW.unit_id IS NULL OR rb.unit_id IS NULL OR rb.unit_id = NEW.unit_id)
        AND rb.start_date < NEW.check_out AND rb.end_date > NEW.check_in
    )
  ) THEN RAISE(ABORT, 'booking overlaps an existing confirmed booking or block') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_room_blocks_no_overlap_insert
BEFORE INSERT ON room_blocks
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.property_id = NEW.property_id
      AND (NEW.unit_id IS NULL OR b.unit_id IS NULL OR b.unit_id = NEW.unit_id)
      AND b.status IN ('confirmed','checked_in')
      AND b.check_in < NEW.end_date AND b.check_out > NEW.start_date
  ) THEN RAISE(ABORT, 'block overlaps a confirmed booking') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_room_blocks_no_overlap_update
BEFORE UPDATE OF start_date, end_date, unit_id, property_id ON room_blocks
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.property_id = NEW.property_id
      AND (NEW.unit_id IS NULL OR b.unit_id IS NULL OR b.unit_id = NEW.unit_id)
      AND b.status IN ('confirmed','checked_in')
      AND b.check_in < NEW.end_date AND b.check_out > NEW.start_date
  ) THEN RAISE(ABORT, 'block overlaps a confirmed booking') END;
END;

-- ---------------------------------------------------------------------------
-- Maintenance, expenses, owner statements and payouts
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS maintenance_requests (
  id TEXT PRIMARY KEY,
  request_number TEXT NOT NULL UNIQUE,
  property_id TEXT NOT NULL REFERENCES properties(id),
  unit_id TEXT REFERENCES property_units(id),
  tenant_id TEXT REFERENCES tenants(id),
  submitted_by TEXT REFERENCES users(id),
  category TEXT NOT NULL CHECK (category IN
    ('plumbing','electrical','structural','security','cleaning','internet','appliances','general')),
  description TEXT NOT NULL,
  photos_json TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  preferred_visit_at TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','assigned','in_progress','awaiting_approval','completed','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_maintenance_property ON maintenance_requests(property_id, status);
CREATE INDEX IF NOT EXISTS idx_maintenance_tenant ON maintenance_requests(tenant_id, status);

CREATE TABLE IF NOT EXISTS work_orders (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id),
  assigned_to TEXT REFERENCES users(id),
  estimate_amount INTEGER,
  approval_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK (approval_status IN ('not_required','pending','approved','rejected')),
  approved_by TEXT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','completed','cancelled')),
  work_notes TEXT,
  completed_at TEXT,
  tenant_feedback_rating INTEGER CHECK (tenant_feedback_rating IS NULL OR tenant_feedback_rating BETWEEN 1 AND 5),
  tenant_feedback TEXT,
  expense_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_work_orders_request ON work_orders(request_id);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id),
  property_id TEXT REFERENCES properties(id),
  unit_id TEXT REFERENCES property_units(id),
  lease_id TEXT REFERENCES leases(id),
  booking_id TEXT REFERENCES bookings(id),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  expense_date TEXT NOT NULL,
  receipt_url TEXT,
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded','approved','reimbursed')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_expenses_owner ON expenses(owner_id, expense_date);

CREATE TABLE IF NOT EXISTS owner_statements (
  id TEXT PRIMARY KEY,
  statement_number TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  gross_rent INTEGER NOT NULL DEFAULT 0,
  gross_short_stay INTEGER NOT NULL DEFAULT 0,
  gross_other INTEGER NOT NULL DEFAULT 0,
  management_fees INTEGER NOT NULL DEFAULT 0,
  commissions_total INTEGER NOT NULL DEFAULT 0,
  expenses_total INTEGER NOT NULL DEFAULT 0,
  other_deductions INTEGER NOT NULL DEFAULT 0,
  net_payout INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','paid')),
  generated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_owner_statements_owner ON owner_statements(owner_id, period_start);

CREATE TABLE IF NOT EXISTS owner_payouts (
  id TEXT PRIMARY KEY,
  payout_reference TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  statement_id TEXT REFERENCES owner_statements(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  payout_method TEXT NOT NULL DEFAULT 'manual' CHECK (payout_method IN ('marzpay','bank','manual')),
  phone_number TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','completed','failed','cancelled')),
  provider_reference TEXT,
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  completed_at TEXT,
  failure_reason TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_owner_payouts_owner ON owner_payouts(owner_id, status);

-- ---------------------------------------------------------------------------
-- Notifications, coupons and discounts
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app','email','sms','whatsapp')),
  template TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data_json TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','read')),
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, status, created_at);

CREATE TABLE IF NOT EXISTS property_reviews (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  booking_id TEXT REFERENCES bookings(id),
  guest_id TEXT REFERENCES guests(id),
  user_id TEXT REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  body TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_property_reviews_property ON property_reviews(property_id, status, created_at);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent','fixed')),
  value INTEGER NOT NULL CHECK (value >= 0),
  applies_to TEXT,
  max_redemptions INTEGER,
  redemptions INTEGER NOT NULL DEFAULT 0,
  valid_from TEXT,
  valid_until TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- Additional property categories for the unified marketplace
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO property_categories (id, name, slug, is_active, sort_order) VALUES
  ('residential-house', 'Residential house', 'residential-house', 1, 15),
  ('hostel', 'Hostel / student accommodation', 'hostel', 1, 35),
  ('commercial-building', 'Commercial building', 'commercial-building', 1, 130),
  ('office', 'Office', 'office', 1, 140),
  ('shop', 'Shop', 'shop', 1, 150),
  ('warehouse', 'Warehouse', 'warehouse', 1, 160),
  ('furnished-apartment', 'Furnished apartment', 'furnished-apartment', 1, 170),
  ('holiday-home', 'Holiday home', 'holiday-home', 1, 180),
  ('hotel-lodge', 'Hotel / lodge', 'hotel-lodge', 1, 190);
