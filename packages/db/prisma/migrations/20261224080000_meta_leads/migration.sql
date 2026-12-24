-- CreateEnum
CREATE TYPE "MetaStage" AS ENUM ('SIGNUP', 'LEAD', 'QUALIFIED', 'CUSTOMER');

-- CreateTable
CREATE TABLE "MetaSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "datasetId" TEXT NOT NULL,
    "accessTokenEnc" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetaSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdLead" (
    "vendorId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "fbc" TEXT,
    "fbp" TEXT,
    "clientIp" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdLead_pkey" PRIMARY KEY ("vendorId")
);

-- CreateTable
CREATE TABLE "MetaEvent" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "stage" "MetaStage" NOT NULL,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,

    CONSTRAINT "MetaEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MetaEvent_sentAt_idx" ON "MetaEvent"("sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "MetaEvent_vendorId_stage_key" ON "MetaEvent"("vendorId", "stage");

-- AddForeignKey
ALTER TABLE "AdLead" ADD CONSTRAINT "AdLead_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetaEvent" ADD CONSTRAINT "MetaEvent_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- ── Access rules ──────────────────────────────────────────────
-- The public site saves a signup's lead and sends its first events, limited to
-- that one vendor by Row Level Security. The owner console sends the later ones.
GRANT SELECT, INSERT, UPDATE ON "AdLead", "MetaEvent" TO followy_vendor;
GRANT SELECT, INSERT, UPDATE ON "AdLead", "MetaEvent" TO followy_admin;
ALTER TABLE "AdLead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MetaEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY vendor_isolation ON "AdLead" TO followy_vendor
  USING ("vendorId" = current_setting('app.vendor_id', TRUE))
  WITH CHECK ("vendorId" = current_setting('app.vendor_id', TRUE));
CREATE POLICY vendor_isolation ON "MetaEvent" TO followy_vendor
  USING ("vendorId" = current_setting('app.vendor_id', TRUE))
  WITH CHECK ("vendorId" = current_setting('app.vendor_id', TRUE));
CREATE POLICY admin_all ON "AdLead" TO followy_admin USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all ON "MetaEvent" TO followy_admin USING (TRUE) WITH CHECK (TRUE);

-- Only the owner console changes the connection. The token is encrypted with MASTER_KEY.
GRANT SELECT ON "MetaSettings" TO followy_vendor;
GRANT SELECT, INSERT, UPDATE, DELETE ON "MetaSettings" TO followy_admin;
