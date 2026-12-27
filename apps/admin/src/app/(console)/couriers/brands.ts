import type { VendorStatus } from "@followy/db";

/** Brands that can get courier data: approved ones (the background job skips the others). */
export const COURIER_BRANDS: VendorStatus[] = ["TRIAL", "ACTIVE", "SUSPENDED", "ON_HOLD"];
