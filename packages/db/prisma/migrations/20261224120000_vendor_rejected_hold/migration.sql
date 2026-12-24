-- A declined sign-up is kept as REJECTED instead of being deleted.
ALTER TYPE "VendorStatus" ADD VALUE IF NOT EXISTS 'REJECTED' AFTER 'PENDING';
-- The owner paused the brand by hand (SUSPENDED is the automatic pause for unpaid invoices).
ALTER TYPE "VendorStatus" ADD VALUE IF NOT EXISTS 'ON_HOLD' AFTER 'SUSPENDED';
-- Tells Meta that a lead was declined, or deleted without being approved.
ALTER TYPE "MetaStage" ADD VALUE IF NOT EXISTS 'DISQUALIFIED';
