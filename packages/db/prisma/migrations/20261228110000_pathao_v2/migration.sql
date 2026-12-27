-- Pathao API V2: which of the courier's APIs the saved keys are for.
ALTER TABLE "CourierConnection" ADD COLUMN "apiVersion" INTEGER NOT NULL DEFAULT 1;

-- Not a secret: the owner console shows which brands still use the old API.
GRANT SELECT ("apiVersion"), UPDATE ("apiVersion") ON "CourierConnection" TO followy_admin;
