-- Website signups wait for the owner's approval before the free trial starts.
ALTER TYPE "VendorStatus" ADD VALUE IF NOT EXISTS 'PENDING' BEFORE 'TRIAL';
