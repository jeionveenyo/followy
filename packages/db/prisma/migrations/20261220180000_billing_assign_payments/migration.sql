-- Billing (7-day trial, invoices, bank transfer payments), agent assignment,
-- order numbers, logistics records and the owner password setup link.

-- CreateEnum
CREATE TYPE "PaymentReviewStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "Outcome" ADD VALUE 'ORDERED';
ALTER TYPE "Outcome" ADD VALUE 'SENT';
ALTER TYPE "Outcome" ADD VALUE 'NOT_INTERESTED';
ALTER TYPE "Outcome" ADD VALUE 'COMPLAINT';
ALTER TYPE "Outcome" ADD VALUE 'NOTE';

-- DropIndex
DROP INDEX "Invoice_vendorId_periodStart_idx";

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "assignedChannel" "Channel",
ADD COLUMN     "assignedToId" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "logisticsById" TEXT,
ADD COLUMN     "number" INTEGER,
ADD COLUMN     "productsEnc" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3);

-- Number existing orders per vendor, oldest first, starting at 5001.
UPDATE "Order" o SET "number" = n.rn + 5000
FROM (SELECT id, row_number() OVER (PARTITION BY "vendorId" ORDER BY "orderedAt", "createdAt", id) AS rn FROM "Order") n
WHERE o.id = n.id;
ALTER TABLE "Order" ALTER COLUMN "number" SET NOT NULL;

-- AlterTable
ALTER TABLE "PlatformSettings" ADD COLUMN     "autoSuspend" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "bankAccountName" TEXT,
ADD COLUMN     "bankAccountNumber" TEXT,
ADD COLUMN     "bankBranch" TEXT,
ADD COLUMN     "bankName" TEXT,
ADD COLUMN     "bankRouting" TEXT,
ADD COLUMN     "payDays" INTEGER NOT NULL DEFAULT 7,
ALTER COLUMN "trialDays" SET DEFAULT 7,
ALTER COLUMN "suspendAfterDays" SET DEFAULT 7;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "noteEnc" TEXT;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "Vendor" SET "activatedAt" = "createdAt";

-- CreateTable
CREATE TABLE "OwnerSetupToken" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OwnerSetupToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentSubmission" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reference" TEXT NOT NULL,
    "paidOn" TIMESTAMP(3) NOT NULL,
    "screenshot" BYTEA NOT NULL,
    "screenshotType" TEXT NOT NULL,
    "note" TEXT,
    "status" "PaymentReviewStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentSubmission_vendorId_createdAt_idx" ON "PaymentSubmission"("vendorId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentSubmission_status_idx" ON "PaymentSubmission"("status");

-- CreateIndex
CREATE INDEX "Customer_vendorId_assignedToId_idx" ON "Customer"("vendorId", "assignedToId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_vendorId_periodStart_key" ON "Invoice"("vendorId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "Order_vendorId_number_key" ON "Order"("vendorId", "number");

-- AddForeignKey
ALTER TABLE "OwnerSetupToken" ADD CONSTRAINT "OwnerSetupToken_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "OwnerUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_logisticsById_fkey" FOREIGN KEY ("logisticsById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────
-- Prices and billing rules decided by the owner (2026-12-20):
-- 7-day free trial, then an invoice with 7 days to pay.
-- ─────────────────────────────────────────────────────────────
INSERT INTO "PlatformSettings" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP) ON CONFLICT ("id") DO NOTHING;
UPDATE "PlatformSettings" SET "trialDays" = 7, "suspendAfterDays" = 7 WHERE "id" = 1;
UPDATE "PlatformSettings" SET
  "bankAccountName" = 'OHARASUL JANNAT',
  "bankAccountNumber" = '20503800200756806',
  "bankName" = 'Islamic Bank Bangladesh PLC',
  "bankBranch" = 'Kalurghat Branch',
  "bankRouting" = '125153911'
WHERE "id" = 1 AND "bankAccountNumber" IS NULL;

-- Invoice numbers: INV-1001, INV-1002 ...
CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1001;

-- ─────────────────────────────────────────────────────────────
-- Security for the new tables (same model as *_security migration)
-- ─────────────────────────────────────────────────────────────

-- Vendors may change only their own name and contact details, never their
-- status, trial or billing dates.
REVOKE UPDATE ON "Vendor" FROM followy_vendor;
GRANT UPDATE ("name", "contactEmail", "contactPhone", "updatedAt") ON "Vendor" TO followy_vendor;

GRANT SELECT, INSERT ON "PaymentSubmission" TO followy_vendor;
GRANT SELECT, UPDATE ON "PaymentSubmission" TO followy_admin;
GRANT INSERT, DELETE ON "Vendor" TO followy_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON "OwnerSetupToken" TO followy_admin;
GRANT INSERT ON "PlatformSettings" TO followy_admin;
GRANT USAGE, SELECT ON SEQUENCE invoice_number_seq TO followy_admin;

ALTER TABLE "PaymentSubmission" ENABLE ROW LEVEL SECURITY;
CREATE POLICY vendor_isolation ON "PaymentSubmission" TO followy_vendor
  USING ("vendorId" = current_setting('app.vendor_id', TRUE))
  WITH CHECK ("vendorId" = current_setting('app.vendor_id', TRUE));
CREATE POLICY admin_all ON "PaymentSubmission" TO followy_admin USING (TRUE) WITH CHECK (TRUE);

-- Counts for the owner console, now with the last time anyone at the vendor signed in.
DROP VIEW vendor_usage;
CREATE VIEW vendor_usage AS
SELECT
  v.id AS "vendorId",
  (SELECT count(*) FROM "Customer" c WHERE c."vendorId" = v.id)::int AS "customerCount",
  (SELECT count(*) FROM "User" u
     WHERE u."vendorId" = v.id AND u.role = 'AGENT' AND u.active)::int AS "agentCount",
  (SELECT max(u."lastLoginAt") FROM "User" u WHERE u."vendorId" = v.id) AS "lastActiveAt"
FROM "Vendor" v;
GRANT SELECT ON vendor_usage TO followy_admin;

-- The owner console creates a vendor and its admin login without being able
-- to read any tenant table: this function does the inserts for it.
CREATE FUNCTION admin_create_vendor(
  p_vendor_id text, p_name text, p_slug text, p_contact_email text, p_contact_phone text,
  p_wrapped_key text, p_trial_ends timestamp, p_admin_name text, p_admin_email text,
  p_password_hash text, p_levels jsonb, p_couriers jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO "Vendor" (id, name, slug, "contactEmail", "contactPhone", status, "activatedAt", "trialEndsAt", "wrappedDataKey", "createdAt", "updatedAt")
  VALUES (p_vendor_id, p_name, p_slug, lower(p_contact_email), p_contact_phone, 'TRIAL', now(), p_trial_ends, p_wrapped_key, now(), now());
  INSERT INTO "VendorProfile" ("vendorId") VALUES (p_vendor_id);
  INSERT INTO "User" (id, "vendorId", name, email, phone, "passwordHash", role, permissions, active, "createdAt")
  VALUES (gen_random_uuid()::text, p_vendor_id, p_admin_name, lower(p_admin_email), p_contact_phone, p_password_hash, 'VENDOR_ADMIN', '{}', TRUE, now());
  INSERT INTO "PriorityLevel" (id, "vendorId", name, color, "sortOrder", "isDefault")
  SELECT gen_random_uuid()::text, p_vendor_id, l->>'name', l->>'color', (l->>'sortOrder')::int, COALESCE((l->>'isDefault')::boolean, FALSE)
  FROM jsonb_array_elements(p_levels) l;
  INSERT INTO "Courier" (id, "vendorId", name, active)
  SELECT gen_random_uuid()::text, p_vendor_id, c #>> '{}', TRUE FROM jsonb_array_elements(p_couriers) c;
END $$;
REVOKE ALL ON FUNCTION admin_create_vendor(text, text, text, text, text, text, timestamp, text, text, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_create_vendor(text, text, text, text, text, text, timestamp, text, text, text, jsonb, jsonb) TO followy_admin;

-- Owner resets a vendor admin's password (e.g. they forgot it). Returns the
-- admin's email so the owner knows who to send the new password to.
CREATE FUNCTION admin_reset_vendor_admin_password(p_vendor_id text, p_password_hash text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user_id text; v_email text;
BEGIN
  SELECT id, email INTO v_user_id, v_email FROM "User"
   WHERE "vendorId" = p_vendor_id AND role = 'VENDOR_ADMIN' ORDER BY "createdAt" LIMIT 1;
  IF v_user_id IS NULL THEN RETURN NULL; END IF;
  UPDATE "User" SET "passwordHash" = p_password_hash, active = TRUE WHERE id = v_user_id;
  DELETE FROM "UserSession" WHERE "userId" = v_user_id;
  RETURN v_email;
END $$;
REVOKE ALL ON FUNCTION admin_reset_vendor_admin_password(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_reset_vendor_admin_password(text, text) TO followy_admin;

-- Owner console: does this email already have a vendor login? (Adding a vendor.)
CREATE FUNCTION admin_email_taken(p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM "User" WHERE email = lower(p_email))
$$;
REVOKE ALL ON FUNCTION admin_email_taken(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_email_taken(text) TO followy_admin;
