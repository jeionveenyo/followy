import { DEFAULT_SETTINGS } from "@followy/core";
import type { VendorDb } from "@followy/db";
export { endOfTodayDhaka } from "@followy/core";

/** Current prices (vendors can read the price list). */
export async function getSettingsForVendor(db: VendorDb) {
  return (await db.platformSettings.findUnique({ where: { id: 1 } })) ?? { ...DEFAULT_SETTINGS, bankAccountName: null, bankAccountNumber: null, bankName: null, bankBranch: null, bankRouting: null };
}
