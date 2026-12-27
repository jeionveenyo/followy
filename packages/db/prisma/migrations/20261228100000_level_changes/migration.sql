-- Timeline entry that Followy writes when a customer's Priority Level changes by itself.
ALTER TYPE "Outcome" ADD VALUE 'LEVEL';

ALTER TABLE "FollowUp" ADD COLUMN "levelFrom" TEXT, ADD COLUMN "levelTo" TEXT, ADD COLUMN "levelOrders" INTEGER;
