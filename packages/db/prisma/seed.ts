/**
 * Demo data for local development:  pnpm db:seed
 *
 *   Owner console   owner@followy.cc   / followy123
 *   Vendor admin    nadia@demo.store   / followy123
 *   Agent           mim@demo.store     / followy123
 *
 * Safe to run again: it removes the demo vendor first.
 */
import path from "node:path";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../../../.env") });

const { ownerOnlyDb, createVendorDb, VendorKey } = await import("../src/index.ts");
const { hashPassword } = await import("../../auth/src/password.ts");
const core = await import("../../core/src/index.ts");

const PASSWORD = await hashPassword("followy123");
const owner = ownerOnlyDb();

await owner.platformSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
await owner.ownerUser.upsert({
  where: { email: "owner@followy.cc" },
  update: {},
  create: { email: "owner@followy.cc", name: "Followy Owner", passwordHash: PASSWORD },
});

// Start the demo vendor fresh.
const old = await owner.user.findUnique({ where: { email: "nadia@demo.store" } });
if (old) await owner.vendor.delete({ where: { id: old.vendorId } });

const { vendor, admin } = await core.createVendorWorkspace({
  brandName: "Demo Store",
  adminName: "Nadia",
  email: "nadia@demo.store",
  phone: "01711000000",
  passwordHash: PASSWORD,
  trialDays: 14,
});
const db = createVendorDb(vendor.id);
const key = new VendorKey(vendor.wrappedDataKey);

const agents = await Promise.all(
  [
    { name: "Mim", email: "mim@demo.store" },
    { name: "Tanvir", email: "tanvir@demo.store" },
  ].map((a) => db.user.create({ data: { vendorId: vendor.id, ...a, passwordHash: PASSWORD, role: "AGENT" } })),
);

const couriers = await db.courier.findMany();
const levels = await db.priorityLevel.findMany();
const people = [
  ["Rahim Uddin", "01712345678", "Dhaka", "Mirpur"],
  ["Sumaiya Akter", "01823456789", "Chattogram", "Pahartali"],
  ["Karim Hossain", "01934567890", "Sylhet", "Zindabazar"],
  ["Farhana Islam", "01645678901", "Dhaka", "Uttara"],
  ["Jamal Sheikh", "01556789012", "Khulna", "Sonadanga"],
  ["Nusrat Jahan", "01767890123", "Rajshahi", "Boalia"],
  ["Arif Chowdhury", "01878901234", "Dhaka", "Dhanmondi"],
  ["Mitu Rahman", "01989012345", "Barishal", "Sadar"],
  ["Sabbir Ahmed", "01690123456", "Rangpur", "Sadar"],
  ["Tania Sultana", "01301234567", "Mymensingh", "Sadar"],
] as const;

for (const [i, [name, phone, division, district]] of people.entries()) {
  const { customer } = await core.addOrMergeCustomer(db, key, vendor.id, {
    name, phone, division, district, priorityLevelId: levels[i % levels.length]!.id,
  });
  const orderCount = (i % 4) + 1;
  for (let n = 0; n < orderCount; n++) {
    const order = await core.addOrder(db, vendor.id, {
      customerId: customer.id,
      amount: 800 + ((i * 7 + n * 13) % 20) * 150,
      orderedAt: new Date(Date.now() - (n * 25 + i * 3) * 86_400_000),
      courierId: couriers[(i + n) % couriers.length]!.id,
      createdById: admin.id,
    });
    if (n > 0) await core.decideOrder(db, vendor.id, order.id, (i + n) % 5 === 0 ? "RETURNED" : "DELIVERED");
  }
  await core.logFollowUp(db, key, vendor.id, {
    customerId: customer.id,
    agentId: agents[i % agents.length]!.id,
    channel: "CALL",
    outcome: i % 3 === 0 ? "NO_ANSWER" : "TALKED",
    mood: i % 3 === 0 ? null : (["HAPPY", "NEUTRAL", "UPSET"] as const)[i % 3],
    note: i % 3 === 0 ? null : "Asked about the new collection.",
  });
}

// Sign-up merges duplicates: same phone, different format, no new customer.
const dup = await core.addOrMergeCustomer(db, key, vendor.id, { name: "Rahim U.", phone: "+880 1712-345678" });
console.log(`Duplicate phone merged into existing customer: ${dup.merged}`);

console.log("✔ Seeded owner, Demo Store, 2 agents and 10 customers");
process.exit(0);
