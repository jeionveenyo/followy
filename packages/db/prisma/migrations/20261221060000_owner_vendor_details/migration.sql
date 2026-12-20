-- Owner console: vendor detail page. The owner still cannot read tenant
-- tables; these functions return account-level facts only (the brand's team,
-- counts and an activity log without customer details).

-- The brand's logins (admin + agents). No customer data.
CREATE FUNCTION admin_vendor_team(p_vendor_id text)
RETURNS TABLE (name text, email text, phone text, role text, active boolean, "lastLoginAt" timestamp, "createdAt" timestamp)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.name, u.email, u.phone, u.role::text, u.active, u."lastLoginAt", u."createdAt"
  FROM "User" u WHERE u."vendorId" = p_vendor_id
  ORDER BY (u.role = 'VENDOR_ADMIN') DESC, u."createdAt"
$$;

-- Activity counts for the last 30 days. Counts only.
CREATE FUNCTION admin_vendor_stats(p_vendor_id text)
RETURNS TABLE ("customersAdded" int, "ordersAdded" int, "followUps" int, "signIns" int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM "Customer" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "Order" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "FollowUp" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "AuditLog" WHERE "vendorId" = p_vendor_id AND action = 'signed_in' AND "createdAt" > now() - interval '30 days')::int
$$;

-- The brand's activity log. Details are only passed through for actions that
-- never mention a customer (agent names, export counts, owner notes).
CREATE FUNCTION admin_vendor_activity(p_vendor_id text, p_limit int)
RETURNS TABLE ("createdAt" timestamp, action text, detail text, "userName" text, role text, ip text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a."createdAt", a.action,
    CASE WHEN a.action LIKE 'agent\_%' OR a.action LIKE 'owner\_%' OR a.action = 'customers_exported' THEN a.detail END,
    u.name, u.role::text, a.ip
  FROM "AuditLog" a LEFT JOIN "User" u ON u.id = a."userId"
  WHERE a."vendorId" = p_vendor_id
  ORDER BY a."createdAt" DESC
  LIMIT least(greatest(p_limit, 1), 500)
$$;

-- The owner's own actions on a brand (approve, suspend, edit…) go into the
-- brand's log too, so both sides see them.
CREATE FUNCTION admin_log_vendor_event(p_vendor_id text, p_action text, p_detail text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_action NOT LIKE 'owner\_%' THEN RAISE EXCEPTION 'owner events must start with owner_'; END IF;
  INSERT INTO "AuditLog" (id, "vendorId", "userId", action, detail, "createdAt")
  VALUES (gen_random_uuid()::text, p_vendor_id, NULL, p_action, p_detail, now());
END $$;

REVOKE ALL ON FUNCTION admin_vendor_team(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_vendor_stats(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_vendor_activity(text, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_log_vendor_event(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_vendor_team(text) TO followy_admin;
GRANT EXECUTE ON FUNCTION admin_vendor_stats(text) TO followy_admin;
GRANT EXECUTE ON FUNCTION admin_vendor_activity(text, int) TO followy_admin;
GRANT EXECUTE ON FUNCTION admin_log_vendor_event(text, text, text) TO followy_admin;
