/**
 * Creating a new vendor workspace (public signup).
 */
import { createId } from "./id.ts";
import { createVendorDb, createWrappedDataKey } from "@followy/db";
import { DEFAULT_COURIERS, DEFAULT_PRIORITY_LEVELS } from "./rules.ts";

export type SignupInput = {
  brandName: string;
  adminName: string;
  email: string;
  phone?: string | null;
  /** Facebook page or website link, already checked. */
  website?: string | null;
  passwordHash: string;
  trialDays: number;
  /** Website signups wait for the owner to approve; the trial starts then. */
  pending?: boolean;
};

export async function createVendorWorkspace(input: SignupInput) {
  const vendorId = createId();
  const db = createVendorDb(vendorId);
  const email = input.email.trim().toLowerCase();
  const slug = `${input.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${vendorId.slice(-5)}`;

  const vendor = await db.vendor.create({
    data: {
      id: vendorId,
      name: input.brandName.trim(),
      slug,
      contactEmail: email,
      contactPhone: input.phone || null,
      status: input.pending ? "PENDING" : "TRIAL",
      activatedAt: new Date(),
      trialEndsAt: input.pending ? null : new Date(Date.now() + input.trialDays * 24 * 60 * 60 * 1000),
      wrappedDataKey: createWrappedDataKey(),
    },
  });
  await db.vendorProfile.create({ data: { vendorId, website: input.website || null } });
  const admin = await db.user.create({
    data: { vendorId, name: input.adminName.trim(), email, phone: input.phone || null, passwordHash: input.passwordHash, role: "VENDOR_ADMIN" },
  });
  await db.priorityLevel.createMany({ data: DEFAULT_PRIORITY_LEVELS.map((l) => ({ vendorId, ...l })) });
  await db.courier.createMany({ data: DEFAULT_COURIERS.map((name) => ({ vendorId, name })) });
  return { vendor, admin };
}
