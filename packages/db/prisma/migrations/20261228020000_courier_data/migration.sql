-- CreateEnum
CREATE TYPE "HistoryState" AS ENUM ('WAITING', 'DONE');

-- CreateEnum
CREATE TYPE "CourierKind" AS ENUM ('STEADFAST', 'PATHAO', 'REDX');

-- CreateEnum
CREATE TYPE "CourierImportStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED');

-- AlterEnum
ALTER TYPE "Outcome" ADD VALUE 'HISTORY';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "historyState" "HistoryState",
ADD COLUMN     "paidReturnOrders" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "collectedAmount" INTEGER,
ADD COLUMN     "courierCheckedAt" TIMESTAMP(3),
ADD COLUMN     "courierStatus" TEXT,
ADD COLUMN     "importKey" TEXT,
ADD COLUMN     "paidReturn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trackingCode" TEXT;

-- CreateTable
CREATE TABLE "AiSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "apiKeyEnc" TEXT NOT NULL,
    "model" TEXT NOT NULL DEFAULT 'claude-haiku-5-5',
    "spentUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "historiesWritten" INTEGER NOT NULL DEFAULT 0,
    "filesRead" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "pausedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierConnection" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "kind" "CourierKind" NOT NULL,
    "credentialsEnc" TEXT NOT NULL,
    "keyHint" TEXT NOT NULL,
    "webhookSecretEnc" TEXT NOT NULL,
    "tokenEnc" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "autoSync" BOOLEAN NOT NULL DEFAULT true,
    "syncRequestedAt" TIMESTAMP(3),
    "nextSyncAt" TIMESTAMP(3),
    "syncStartedAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "backfilledAt" TIMESTAMP(3),
    "addedByOwner" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourierConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierImport" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "fileName" TEXT,
    "fileEnc" TEXT,
    "courier" "CourierKind",
    "assumeStatus" "OrderStatus",
    "byOwner" BOOLEAN NOT NULL DEFAULT false,
    "status" "CourierImportStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "heartbeatAt" TIMESTAMP(3),
    "error" TEXT,
    "readByAi" BOOLEAN NOT NULL DEFAULT false,
    "rows" INTEGER NOT NULL DEFAULT 0,
    "customersNew" INTEGER NOT NULL DEFAULT 0,
    "customersSeen" INTEGER NOT NULL DEFAULT 0,
    "parcelsNew" INTEGER NOT NULL DEFAULT 0,
    "parcelsUpdated" INTEGER NOT NULL DEFAULT 0,
    "delivered" INTEGER NOT NULL DEFAULT 0,
    "returned" INTEGER NOT NULL DEFAULT 0,
    "paidReturns" INTEGER NOT NULL DEFAULT 0,
    "cancelled" INTEGER NOT NULL DEFAULT 0,
    "pending" INTEGER NOT NULL DEFAULT 0,
    "deliveredAmount" INTEGER NOT NULL DEFAULT 0,
    "skipped" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "CourierImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierInbox" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "kind" "CourierKind" NOT NULL,
    "externalId" TEXT NOT NULL,
    "reference" TEXT,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierInbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourierConnection_nextSyncAt_idx" ON "CourierConnection"("nextSyncAt");

-- CreateIndex
CREATE UNIQUE INDEX "CourierConnection_vendorId_kind_key" ON "CourierConnection"("vendorId", "kind");

-- CreateIndex
CREATE INDEX "CourierImport_vendorId_createdAt_idx" ON "CourierImport"("vendorId", "createdAt");

-- CreateIndex
CREATE INDEX "CourierImport_status_idx" ON "CourierImport"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CourierInbox_vendorId_kind_externalId_key" ON "CourierInbox"("vendorId", "kind", "externalId");

-- CreateIndex
CREATE INDEX "Customer_vendorId_historyState_idx" ON "Customer"("vendorId", "historyState");

-- CreateIndex
CREATE UNIQUE INDEX "Order_vendorId_importKey_key" ON "Order"("vendorId", "importKey");

-- AddForeignKey
ALTER TABLE "CourierConnection" ADD CONSTRAINT "CourierConnection_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierImport" ADD CONSTRAINT "CourierImport_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierInbox" ADD CONSTRAINT "CourierInbox_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Access rules ──────────────────────────────────────────────
-- The brand (and the background job, which works as one brand at a time) has
-- full use of its own courier rows.
GRANT SELECT, INSERT, UPDATE, DELETE ON "CourierConnection", "CourierImport", "CourierInbox" TO followy_vendor;

-- The owner console may put data in for a brand and read the counts, but it
-- has no right to read back credentials, webhook addresses or uploaded files.
GRANT INSERT, DELETE ON "CourierConnection" TO followy_admin;
GRANT SELECT (id, "vendorId", kind, "keyHint", "autoSync", "syncRequestedAt", "nextSyncAt", "syncStartedAt",
              "lastSyncAt", "lastError", "backfilledAt", "addedByOwner", "createdAt", "updatedAt")
  ON "CourierConnection" TO followy_admin;
GRANT UPDATE ("credentialsEnc", "keyHint", "tokenEnc", "tokenExpiresAt", "autoSync", "syncRequestedAt", "nextSyncAt",
              "lastError", "backfilledAt", "addedByOwner", "updatedAt")
  ON "CourierConnection" TO followy_admin;
GRANT INSERT ON "CourierImport" TO followy_admin;
GRANT SELECT (id, "vendorId", "fileName", courier, "assumeStatus", "byOwner", status, error, "readByAi", rows,
              "customersNew", "customersSeen", "parcelsNew", "parcelsUpdated", delivered, returned, "paidReturns",
              cancelled, pending, "deliveredAmount", skipped, "createdAt", "finishedAt")
  ON "CourierImport" TO followy_admin;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['CourierConnection', 'CourierImport', 'CourierInbox'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY vendor_isolation ON %I TO followy_vendor
         USING ("vendorId" = current_setting(''app.vendor_id'', TRUE))
         WITH CHECK ("vendorId" = current_setting(''app.vendor_id'', TRUE))', t);
  END LOOP;
END $$;
CREATE POLICY admin_all ON "CourierConnection" TO followy_admin USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all ON "CourierImport" TO followy_admin USING (TRUE) WITH CHECK (TRUE);

-- Only the owner console changes the Claude key (encrypted with MASTER_KEY).
-- The background job reads it and keeps the usage figures.
GRANT SELECT, INSERT, UPDATE, DELETE ON "AiSettings" TO followy_admin;
GRANT SELECT ON "AiSettings" TO followy_vendor;
GRANT UPDATE ("spentUsd", "historiesWritten", "filesRead", "lastUsedAt", "lastError", "pausedUntil", "updatedAt")
  ON "AiSettings" TO followy_vendor;

-- Which brands have courier work waiting. The background job has the vendor
-- login, which can't see across brands, so this returns their IDs and nothing else.
CREATE FUNCTION courier_work_queue()
RETURNS TABLE ("vendorId" text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT v.id FROM "Vendor" v
  WHERE v.status IN ('TRIAL', 'ACTIVE', 'SUSPENDED', 'ON_HOLD') AND (
    EXISTS (SELECT 1 FROM "CourierImport" i WHERE i."vendorId" = v.id AND (
      i.status = 'QUEUED' OR (i.status = 'RUNNING' AND i."heartbeatAt" < (now() AT TIME ZONE 'utc') - interval '5 minutes')))
    OR EXISTS (SELECT 1 FROM "CourierConnection" c WHERE c."vendorId" = v.id AND (
      c."syncRequestedAt" IS NOT NULL
      OR (c."autoSync" AND v.status IN ('TRIAL', 'ACTIVE') AND c."nextSyncAt" <= (now() AT TIME ZONE 'utc'))))
    OR (EXISTS (SELECT 1 FROM "Customer" u WHERE u."vendorId" = v.id AND u."historyState" = 'WAITING')
      AND EXISTS (SELECT 1 FROM "AiSettings" a WHERE a."pausedUntil" IS NULL OR a."pausedUntil" < (now() AT TIME ZONE 'utc')))
  )
$$;
REVOKE ALL ON FUNCTION courier_work_queue() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION courier_work_queue() TO followy_vendor;

-- "Calls and notes" on the owner's brand page: the histories Followy writes don't count.
CREATE OR REPLACE FUNCTION admin_vendor_stats(p_vendor_id text)
RETURNS TABLE ("customersAdded" int, "ordersAdded" int, "followUps" int, "signIns" int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM "Customer" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "Order" WHERE "vendorId" = p_vendor_id AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "FollowUp" WHERE "vendorId" = p_vendor_id AND outcome::text <> 'HISTORY' AND "createdAt" > now() - interval '30 days')::int,
    (SELECT count(*) FROM "AuditLog" WHERE "vendorId" = p_vendor_id AND action = 'signed_in' AND "createdAt" > now() - interval '30 days')::int
$$;
