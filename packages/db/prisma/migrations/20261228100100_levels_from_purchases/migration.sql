-- Priority Level now follows the number of delivered orders: 3 = Special,
-- 5 = Priority (packages/core rules.ts, LEVEL_FROM_ORDERS). From here on every
-- recount does this; this brings the customers that are already there up to date.
-- It only raises, and leaves customers marked Alert, Fake or a brand's own level.
WITH goal AS (
  SELECT c.id, c."vendorId", c."deliveredOrders" AS orders, coalesce(old.name, 'Regular') AS was, l.id AS "levelId", l.name AS level
  FROM "Customer" c
  JOIN "PriorityLevel" l ON l."vendorId" = c."vendorId" AND l.name = CASE WHEN c."deliveredOrders" >= 5 THEN 'Priority' WHEN c."deliveredOrders" >= 3 THEN 'Special' END
  LEFT JOIN "PriorityLevel" old ON old.id = c."priorityLevelId"
  WHERE coalesce(old.name, 'Regular') = 'Regular' OR (old.name = 'Special' AND l.name = 'Priority')
), raised AS (
  UPDATE "Customer" c SET "priorityLevelId" = goal."levelId" FROM goal WHERE c.id = goal.id
)
INSERT INTO "FollowUp" (id, "vendorId", "customerId", outcome, "levelFrom", "levelTo", "levelOrders", "createdAt")
SELECT gen_random_uuid()::text, "vendorId", id, 'LEVEL', was, level, orders, (now() AT TIME ZONE 'utc') FROM goal;

-- "Calls and notes" on the owner's brand page: entries Followy writes don't count.
CREATE OR REPLACE FUNCTION admin_vendor_stats(p_vendor_id text)
RETURNS TABLE ("customersAdded" int, "ordersAdded" int, "followUps" int, "signIns" int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM "Customer" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "Order" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "FollowUp" WHERE "vendorId" = p_vendor_id AND outcome::text NOT IN ('HISTORY', 'LEVEL') AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "AuditLog" WHERE "vendorId" = p_vendor_id AND action = 'signed_in' AND "createdAt" > now() - interval '30 days')::int
$$;
