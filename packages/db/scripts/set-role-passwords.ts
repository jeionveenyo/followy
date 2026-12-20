/**
 * Turns on login for the app database roles and sets their passwords.
 * Run once per environment after `pnpm db:migrate`:  pnpm db:roles
 * Reads VENDOR_DB_PASSWORD and ADMIN_DB_PASSWORD from the root .env.
 */
import path from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: path.resolve(import.meta.dirname, "../../../.env") });

const roles = {
  followy_vendor: process.env.VENDOR_DB_PASSWORD,
  followy_admin: process.env.ADMIN_DB_PASSWORD,
};

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
for (const [role, password] of Object.entries(roles)) {
  if (!password) throw new Error(`Password for ${role} is missing in .env`);
  const escaped = password.replace(/'/g, "''");
  await client.query(`ALTER ROLE ${role} LOGIN PASSWORD '${escaped}'`);
  console.log(`✔ ${role} can now sign in`);
}
await client.end();
