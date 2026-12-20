/**
 * Create the owner console account (or reset its password) and print a
 * one-time link where the owner sets their own password. The password never
 * passes through chat, email or this terminal.
 *
 *   pnpm owner:invite veenyolab@gmail.com "Owner name"
 *
 * Also removes the old demo owner (owner@followy.cc) unless --keep-demo is given.
 * The link works once and expires after 48 hours.
 */
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../../../.env") });
const { ownerOnlyDb } = await import("../src/index.ts");

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const email = args[0]?.trim().toLowerCase();
const name = args[1]?.trim() || "Owner";
if (!email || !email.includes("@")) {
  console.error('Usage: pnpm owner:invite you@example.com "Your name"');
  process.exit(1);
}

const db = ownerOnlyDb();
// A random hash nobody knows: the account can't be used until the link is opened.
const unusable = `!unset-${randomBytes(16).toString("hex")}`;
const owner = await db.ownerUser.upsert({
  where: { email },
  update: {},
  create: { email, name, passwordHash: unusable },
});

if (!process.argv.includes("--keep-demo")) {
  const { count } = await db.ownerUser.deleteMany({ where: { email: "owner@followy.cc" } });
  if (count) console.log("✔ Removed the demo owner account owner@followy.cc");
}

await db.ownerSetupToken.deleteMany({ where: { ownerId: owner.id, usedAt: null } });
const token = randomBytes(32).toString("base64url");
await db.ownerSetupToken.create({
  data: { id: createHash("sha256").update(token).digest("hex"), ownerId: owner.id, expiresAt: new Date(Date.now() + 48 * 3_600_000) },
});

const base = process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3002";
console.log(`\n✔ Owner account: ${email}`);
console.log(`\nOpen this link to set the password (works once, for 48 hours):\n\n  ${base}/setup?token=${token}\n`);
process.exit(0);
