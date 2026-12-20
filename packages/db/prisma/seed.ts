/**
 * Demo data:  pnpm db:seed
 *
 * Two demo vendors (the owner can delete them from the owner console):
 *   Demo Store     admin nadia@demo.store / followy123, agents mim@, tanvir@, sadia@demo.store
 *   Demo Fashion   admin rina@demo.fashion / followy123, agent joy@demo.fashion
 *
 * No owner account is created. Make the real owner with:
 *   pnpm owner:invite you@example.com "Your name"
 * For local development only, SEED_DEMO_OWNER=1 adds owner@followy.cc / followy123.
 *
 * Safe to run again: it removes and recreates only the two demo vendors.
 */
import path from "node:path";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../../../.env") });

const { ownerOnlyDb, createVendorDb, VendorKey } = await import("../src/index.ts");
const { hashPassword } = await import("../../auth/src/password.ts");
const core = await import("../../core/src/index.ts");

const DAY = 86_400_000;
const PASSWORD = await hashPassword("followy123");
const owner = ownerOnlyDb();

await owner.platformSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
if (process.env.SEED_DEMO_OWNER === "1") {
  await owner.ownerUser.upsert({
    where: { email: "owner@followy.cc" },
    update: {},
    create: { email: "owner@followy.cc", name: "Followy Owner", passwordHash: PASSWORD },
  });
}

type Person = [name: string, phone: string | null, email: string | null, division: string, district: string];

async function seedVendor(opts: {
  brandName: string;
  admin: { name: string; email: string; phone: string };
  agents: Array<{ name: string; email: string; permissions?: string[] }>;
  people: Person[];
  activatedDaysAgo: number;
  products: string[];
}) {
  const old = await owner.user.findUnique({ where: { email: opts.admin.email } });
  if (old) await owner.vendor.delete({ where: { id: old.vendorId } });

  const { vendor, admin } = await core.createVendorWorkspace({
    brandName: opts.brandName,
    adminName: opts.admin.name,
    email: opts.admin.email,
    phone: opts.admin.phone,
    passwordHash: PASSWORD,
    trialDays: 7,
  });
  const activatedAt = new Date(Date.now() - opts.activatedDaysAgo * DAY);
  await owner.vendor.update({
    where: { id: vendor.id },
    data: { activatedAt, createdAt: activatedAt, trialEndsAt: new Date(activatedAt.getTime() + 7 * DAY) },
  });
  const db = createVendorDb(vendor.id);
  const key = new VendorKey(vendor.wrappedDataKey);

  const agents = [];
  for (const a of opts.agents) {
    agents.push(
      await db.user.create({
        data: { vendorId: vendor.id, name: a.name, email: a.email, passwordHash: PASSWORD, role: "AGENT", permissions: a.permissions ?? [], lastLoginAt: new Date(Date.now() - DAY) },
      }),
    );
  }
  await db.user.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });

  const couriers = await db.courier.findMany();
  const levels = await db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" } });
  const level = (name: string) => levels.find((l) => l.name === name)!.id;
  const levelCycle = ["Priority", "Special", "Regular", "Regular", "Alert", "Regular", "Special", "Fake", "Regular", "Priority"];
  const notes = [
    ["Customer liked the quality and wants the new winter collection.", "HAPPY"],
    ["Delivery was late, asked us to call before sending next time.", "UPSET"],
    ["Asked about sizes, will order after salary day.", "NEUTRAL"],
    ["খুব ভালো লেগেছে, আবার নিবেন বললেন।", "HAPPY"],
  ] as const;

  for (const [i, [name, phone, email, division, district]] of opts.people.entries()) {
    const { customer } = await core.addOrMergeCustomer(db, key, vendor.id, {
      name, phone, email, division, district,
      address: `House ${i + 3}, Road ${(i % 9) + 1}, ${district}`,
      priorityLevelId: level(levelCycle[i % levelCycle.length]!),
    });
    const orderCount = (i % 5) + 1;
    for (let n = 0; n < orderCount; n++) {
      const ageDays = (orderCount - n) * 23 + (i % 7) * 4;
      const courier = couriers[(i + n) % couriers.length]!;
      const order = await core.addOrder(db, key, vendor.id, {
        customerId: customer.id,
        amount: 900 + ((i * 7 + n * 13) % 20) * 150,
        products: opts.products[(i + n) % opts.products.length],
        orderedAt: new Date(Date.now() - ageDays * DAY),
        courierId: courier.id,
        createdById: admin.id,
      }, { schedule: false });
      const last = n === orderCount - 1;
      if (last && i % 3 === 0) continue; // newest order still pending for some customers
      const status = levelCycle[i % levelCycle.length] === "Fake" ? "RETURNED" : (i + n) % 6 === 0 ? "RETURNED" : (i + n) % 11 === 0 ? "CANCELLED" : "DELIVERED";
      await core.decideOrder(db, vendor.id, order.id, status, {}, { schedule: false });
      await db.order.update({
        where: { id: order.id },
        data: {
          decidedAt: new Date(Date.now() - (ageDays - 3) * DAY),
          consignmentId: `${courier.name.slice(0, 3).toUpperCase()}-${88000000 + i * 1000 + n}`,
          sentAt: new Date(Date.now() - (ageDays - 1) * DAY),
          deliveryDate: status === "DELIVERED" ? new Date(Date.now() - (ageDays - 3) * DAY) : null,
          logisticsById: agents[(i + n) % agents.length]?.id ?? admin.id,
        },
      });
    }

    // Spread customers over the agents; leave some unassigned for bulk assign.
    const agent = agents.length && i % 3 !== 2 ? agents[i % agents.length]! : null;
    if (agent) await core.assignCustomers(db, [customer.id], agent.id, "CALL");

    const [note, mood] = notes[i % notes.length]!;
    await core.logFollowUp(db, key, vendor.id, {
      customerId: customer.id,
      agentId: (agent ?? admin).id,
      channel: "CALL",
      outcome: i % 4 === 2 ? "NO_ANSWER" : "TALKED",
      mood: i % 4 === 2 ? null : mood,
      note: i % 4 === 2 ? null : note,
    });
    await db.followUp.updateMany({ where: { customerId: customer.id }, data: { createdAt: new Date(Date.now() - ((i % 9) + 1) * DAY) } });
    await db.customer.update({ where: { id: customer.id }, data: { lastFollowUpAt: new Date(Date.now() - ((i % 9) + 1) * DAY) } });

    // Timers: some overdue, some later today, some in the coming days.
    if (i % 2 === 0) {
      const offsetMin = [-35, -5, 90, 180, 60 * 30, 60 * 72][i % 6]!;
      await core.addTask(db, vendor.id, customer.id, {
        reason: "MANUAL",
        dueAt: new Date(Date.now() + offsetMin * 60_000),
        note: ["Asked for a call at this time", "Refund update promised", "Send new collection photos", "Bulk order details"][i % 4],
        key,
      });
    }
    if (i % 5 === 1) {
      const d = new Date(Date.now() + ((i % 4) + 2) * DAY);
      await db.specialDate.create({ data: { vendorId: vendor.id, customerId: customer.id, label: "Birthday", month: d.getUTCMonth() + 1, day: d.getUTCDate() } });
    }
  }

  // Same phone in another format: merged, no new ID.
  const first = opts.people[0]!;
  if (first[1]) {
    const dup = await core.addOrMergeCustomer(db, key, vendor.id, { name: "Duplicate", phone: `+88 ${first[1]}` });
    if (!dup.merged) throw new Error("Duplicate phone was not merged");
  }
  return vendor;
}

const store = await seedVendor({
  brandName: "Demo Store",
  admin: { name: "Nadia", email: "nadia@demo.store", phone: "01711000000" },
  agents: [
    { name: "Mim Chowdhury", email: "mim@demo.store", permissions: ["customers.all", "customers.assign", "customers.export"] },
    { name: "Tanvir Alam", email: "tanvir@demo.store" },
    { name: "Sadia Rahman", email: "sadia@demo.store" },
  ],
  activatedDaysAgo: 40,
  products: ["Winter shawl", "Cotton panjabi", "Silk saree", "Leather wallet", "Kids hoodie", "Gift box"],
  people: [
    ["Rakib Hasan", "01711234567", "rakib@example.com", "Dhaka", "Gazipur"],
    ["Nusrat Jahan", null, "nusrat@example.com", "Chattogram", "Cumilla"],
    ["Mahmudul Karim", "01819556677", null, "Rajshahi", "Bogura"],
    ["Sumaiya Akter", "01912778899", null, "Khulna", "Jashore"],
    ["Zahid Hossain", "01611990011", null, "Dhaka", "Narayanganj"],
    ["Farhana Islam", "01556123123", "farhana@example.com", "Sylhet", "Moulvibazar"],
    ["Tanzim Ahmed", null, "tanzim@example.com", "Rangpur", "Dinajpur"],
    ["Sharmin Sultana", "01733445566", null, "Barishal", "Patuakhali"],
    ["Ariful Islam", "01822667788", null, "Mymensingh", "Jamalpur"],
    ["Moumita Das", "01999102030", "moumita@example.com", "Dhaka", "Dhaka"],
    ["Rahim Uddin", "01712345670", null, "Dhaka", "Mirpur"],
    ["Karim Hossain", "01934567890", null, "Sylhet", "Zindabazar"],
    ["Jamal Sheikh", "01556789012", null, "Khulna", "Sonadanga"],
    ["Arif Chowdhury", "01878901234", null, "Dhaka", "Dhanmondi"],
    ["Mitu Rahman", "01989012345", null, "Barishal", "Sadar"],
    ["Sabbir Ahmed", "01690123456", null, "Rangpur", "Sadar"],
    ["Tania Sultana", "01301234567", null, "Mymensingh", "Sadar"],
    ["Imran Kabir", "01745566778", null, "Chattogram", "Pahartali"],
  ],
});

await seedVendor({
  brandName: "Demo Fashion",
  admin: { name: "Rina", email: "rina@demo.fashion", phone: "01811000000" },
  agents: [{ name: "Joy Barua", email: "joy@demo.fashion" }],
  activatedDaysAgo: 2,
  products: ["Kurti", "Three-piece", "Hijab", "Handbag"],
  people: [
    ["Lamia Hoque", "01715556677", null, "Dhaka", "Uttara"],
    ["Sadia Afrin", "01825556677", "sadia.afrin@example.com", "Chattogram", "Halishahar"],
    ["Ruma Begum", "01935556677", null, "Rajshahi", "Boalia"],
    ["Tasnim Ara", "01645556677", null, "Dhaka", "Mohammadpur"],
    ["Priya Saha", "01555556677", null, "Khulna", "Khalishpur"],
  ],
});

// Bill Demo Store: its trial ended a month ago. First invoice paid, second due.
await core.runBilling(owner);
const invoices = await owner.invoice.findMany({ where: { vendorId: store.id }, orderBy: { periodStart: "asc" } });
if (invoices[0]) await core.markInvoicePaid(owner, invoices[0].id, "Demo payment");

console.log("✔ Seeded Demo Store (3 agents, 18 customers) and Demo Fashion (1 agent, 5 customers)");
process.exit(0);
