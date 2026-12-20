/**
 * Issue invoices, mark overdue ones and suspend late payers.
 * Runs hourly from cron on the server:  pnpm billing:run
 * Uses the owner console's database login (vendors, invoices and counts only).
 */
import path from "node:path";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../../../.env") });
const { adminDb } = await import("../src/index.ts");
const { runBilling } = await import("../../core/src/billing.ts");

const result = await runBilling(adminDb());
console.log(`${new Date().toISOString()} billing: ${JSON.stringify(result)}`);
process.exit(0);
