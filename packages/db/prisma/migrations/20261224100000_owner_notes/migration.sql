-- CreateTable
CREATE TABLE "OwnerNote" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "talkedAt" TIMESTAMP(3) NOT NULL,
    "body" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OwnerNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OwnerNote_vendorId_talkedAt_idx" ON "OwnerNote"("vendorId", "talkedAt");

-- AddForeignKey
ALTER TABLE "OwnerNote" ADD CONSTRAINT "OwnerNote_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Owner console only: followy_vendor gets no rights, so brands can never read these.
GRANT SELECT, INSERT, DELETE ON "OwnerNote" TO followy_admin;
ALTER TABLE "OwnerNote" ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_all ON "OwnerNote" TO followy_admin USING (TRUE) WITH CHECK (TRUE);
