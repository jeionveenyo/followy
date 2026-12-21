-- CreateEnum
CREATE TYPE "UserTokenKind" AS ENUM ('PASSWORD', 'VERIFY');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "contactVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MailSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "gmailClientId" TEXT,
    "gmailClientSecretEnc" TEXT,
    "gmailRefreshTokenEnc" TEXT,
    "gmailEmail" TEXT,
    "connectedAt" TIMESTAMP(3),
    "fromName" TEXT NOT NULL DEFAULT 'Followy',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserToken" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "UserTokenKind" NOT NULL,
    "secretHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserToken_secretHash_key" ON "UserToken"("secretHash");

-- CreateIndex
CREATE INDEX "UserToken_userId_kind_idx" ON "UserToken"("userId", "kind");

-- AddForeignKey
ALTER TABLE "UserToken" ADD CONSTRAINT "UserToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ── Access rules ──────────────────────────────────────────────
-- Password links and email codes belong to a vendor's user, so they get the
-- same Row Level Security as every other tenant table.
GRANT SELECT, INSERT, UPDATE, DELETE ON "UserToken" TO followy_vendor;
ALTER TABLE "UserToken" ENABLE ROW LEVEL SECURITY;
CREATE POLICY vendor_isolation ON "UserToken" TO followy_vendor
  USING ("vendorId" = current_setting('app.vendor_id', TRUE))
  WITH CHECK ("vendorId" = current_setting('app.vendor_id', TRUE));

GRANT UPDATE ("contactVerifiedAt") ON "Vendor" TO followy_vendor;

-- Every app sends email, so every app reads the mail settings. Only the owner
-- console changes them. Secrets in it are encrypted with MASTER_KEY.
GRANT SELECT ON "MailSettings" TO followy_vendor;
GRANT SELECT, INSERT, UPDATE ON "MailSettings" TO followy_admin;

-- A password link is opened by someone who isn't signed in, so the vendor is
-- unknown and RLS would hide the token. This returns just whose link it is.
CREATE FUNCTION auth_find_password_token(p_hash text)
RETURNS TABLE (id text, "vendorId" text, "userId" text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t."vendorId", t."userId"
  FROM "UserToken" t
  WHERE t."secretHash" = p_hash AND t.kind = 'PASSWORD'
    AND t."usedAt" IS NULL AND t."expiresAt" > (now() AT TIME ZONE 'UTC')
$$;

REVOKE ALL ON FUNCTION auth_find_password_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_password_token(text) TO followy_vendor;
