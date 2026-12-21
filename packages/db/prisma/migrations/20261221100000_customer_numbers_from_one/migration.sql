-- Customer numbers start at 1 for each brand (C-1, C-2, ...) instead of 1001.
-- Renumber existing customers in their current order. Done in two steps so
-- the (vendorId, number) unique index never sees a clash.
UPDATE "Customer" SET "number" = -"number";
UPDATE "Customer" c
SET "number" = r.rn
FROM (
  SELECT id, row_number() OVER (PARTITION BY "vendorId" ORDER BY -"number", "createdAt") AS rn
  FROM "Customer"
) r
WHERE c.id = r.id;
