-- Followy security layer: database roles, grants and Row Level Security.
--
-- Roles (created here without login; `pnpm db:roles` sets their passwords):
--   followy_vendor  vendor panel + public signup. Sees only rows whose
--                   "vendorId" equals the session setting app.vendor_id.
--   followy_admin   owner console. No access at all to customers, orders,
--                   follow-ups, tasks, users or audit logs. Gets counts only,
--                   through the vendor_usage view.
-- The migration owner (DATABASE_URL) owns the tables and is used only for
-- migrations and seeding.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'followy_vendor') THEN
    CREATE ROLE followy_vendor NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'followy_admin') THEN
    CREATE ROLE followy_admin NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO followy_vendor, followy_admin;

-- ── Vendor role ───────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "User", "PriorityLevel", "Courier", "Customer", "Order", "FollowUp",
  "Task", "SpecialDate", "AuditLog", "VendorProfile", "UserSession"
TO followy_vendor;
GRANT SELECT, INSERT, UPDATE ON "Vendor" TO followy_vendor;
GRANT SELECT ON "Invoice", "PlatformSettings" TO followy_vendor;

-- ── Admin (owner console) role ────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON "OwnerUser", "OwnerSession", "Invoice" TO followy_admin;
GRANT SELECT, UPDATE ON "Vendor", "PlatformSettings" TO followy_admin;
GRANT SELECT ON "VendorProfile" TO followy_admin;

-- ── Row Level Security on every tenant table ──────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'User', 'PriorityLevel', 'Courier', 'Customer', 'Order', 'FollowUp',
    'Task', 'SpecialDate', 'AuditLog', 'VendorProfile', 'Invoice'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY vendor_isolation ON %I TO followy_vendor
         USING ("vendorId" = current_setting(''app.vendor_id'', TRUE))
         WITH CHECK ("vendorId" = current_setting(''app.vendor_id'', TRUE))', t);
  END LOOP;
END $$;

ALTER TABLE "Vendor" ENABLE ROW LEVEL SECURITY;
CREATE POLICY vendor_isolation ON "Vendor" TO followy_vendor
  USING (id = current_setting('app.vendor_id', TRUE))
  WITH CHECK (id = current_setting('app.vendor_id', TRUE));

-- The owner console may see every vendor, invoice and business profile.
CREATE POLICY admin_all ON "Vendor" TO followy_admin USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all ON "Invoice" TO followy_admin USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all ON "VendorProfile" TO followy_admin USING (TRUE);

-- ── Counts for the owner console (no customer data) ───────────
CREATE VIEW vendor_usage AS
SELECT
  v.id AS "vendorId",
  (SELECT count(*) FROM "Customer" c WHERE c."vendorId" = v.id)::int AS "customerCount",
  (SELECT count(*) FROM "User" u
     WHERE u."vendorId" = v.id AND u.role = 'AGENT' AND u.active)::int AS "agentCount"
FROM "Vendor" v;

GRANT SELECT ON vendor_usage TO followy_admin;

-- ── Sign-in lookup ────────────────────────────────────────────
-- At sign-in we only know an email, not the vendor, so RLS would hide the
-- user. This function returns just what the password check needs.
CREATE FUNCTION auth_find_user(p_email text)
RETURNS TABLE (id text, "vendorId" text, "passwordHash" text, active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, u."vendorId", u."passwordHash", u.active
  FROM "User" u WHERE u.email = lower(p_email)
$$;

REVOKE ALL ON FUNCTION auth_find_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_user(text) TO followy_vendor;
