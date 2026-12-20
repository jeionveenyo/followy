/**
 * Customers: create, find and read.
 *
 * Rule: one phone number or one email = one customer, forever. Adding a
 * customer whose phone or email already exists never makes a second ID; the
 * existing customer is returned (and missing contact details are filled in).
 */
import { normalizeEmail, normalizePhone, type Customer, type VendorDb, type VendorKey } from "@followy/db";

export type NewCustomerInput = {
  name: string;
  phone?: string | null;
  email?: string | null;
  /** Which one the agent typed first. Defaults to phone when both are given. */
  enteredFirst?: "PHONE" | "EMAIL";
  address?: string | null;
  division?: string | null;
  district?: string | null;
  priorityLevelId?: string | null;
};

export class CustomerInputError extends Error {}

export async function addOrMergeCustomer(
  db: VendorDb,
  key: VendorKey,
  vendorId: string,
  input: NewCustomerInput,
): Promise<{ customer: Customer; merged: boolean }> {
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  if (input.phone && !phone) throw new CustomerInputError("That phone number doesn't look right.");
  if (input.email && !email) throw new CustomerInputError("That email doesn't look right.");
  if (!phone && !email) throw new CustomerInputError("Enter a phone number or an email.");

  const phoneHash = key.hash("phone", phone);
  const emailHash = key.hash("email", email);

  const existing = await db.customer.findFirst({
    where: { OR: [phoneHash ? { phoneHash } : {}, emailHash ? { emailHash } : {}].filter((w) => Object.keys(w).length) },
  });

  if (existing) {
    // Fill in a contact detail the customer didn't have yet.
    const fill: Partial<Customer> = {};
    if (!existing.phoneHash && phone) Object.assign(fill, { phoneHash, phoneEnc: key.encrypt(phone) });
    if (!existing.emailHash && email) Object.assign(fill, { emailHash, emailEnc: key.encrypt(email) });
    const customer = Object.keys(fill).length
      ? await db.customer.update({ where: { id: existing.id }, data: fill })
      : existing;
    return { customer, merged: true };
  }

  const identityKey = input.enteredFirst ?? (phone ? "PHONE" : "EMAIL");
  const last = await db.customer.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
  const priorityLevelId =
    input.priorityLevelId ?? (await db.priorityLevel.findFirst({ where: { isDefault: true } }))?.id ?? null;

  const customer = await db.customer.create({
    data: {
      vendorId,
      number: (last?.number ?? 1000) + 1,
      identityKey,
      nameEnc: key.encrypt(input.name.trim()),
      phoneEnc: key.encrypt(phone),
      emailEnc: key.encrypt(email),
      phoneHash,
      emailHash,
      addressEnc: key.encrypt(input.address),
      division: input.division || null,
      district: input.district || null,
      priorityLevelId,
    },
  });
  return { customer, merged: false };
}

/** Customer with contact details decrypted, ready for the UI. */
export function readCustomer(key: VendorKey, c: Customer) {
  return {
    ...c,
    name: key.decrypt(c.nameEnc),
    phone: key.decrypt(c.phoneEnc),
    email: key.decrypt(c.emailEnc),
    address: key.decrypt(c.addressEnc),
    notes: key.decrypt(c.notesEnc),
  };
}

export type CustomerView = ReturnType<typeof readCustomer>;

/** Find by exact phone or email (search box). */
export async function findCustomerByContact(db: VendorDb, key: VendorKey, query: string) {
  const phone = normalizePhone(query);
  const email = normalizeEmail(query);
  if (phone) return db.customer.findFirst({ where: { phoneHash: key.hash("phone", phone) } });
  if (email) return db.customer.findFirst({ where: { emailHash: key.hash("email", email) } });
  return null;
}

export type CustomerDetailsInput = {
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  division?: string | null;
  district?: string | null;
};

/**
 * Edit a customer's details. A phone or email that already belongs to another
 * customer is refused (one contact = one customer).
 */
export async function updateCustomerDetails(db: VendorDb, key: VendorKey, customerId: string, input: CustomerDetailsInput) {
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  if (input.phone && !phone) throw new CustomerInputError("That phone number doesn't look right.");
  if (input.email && !email) throw new CustomerInputError("That email doesn't look right.");
  if (!phone && !email) throw new CustomerInputError("Keep at least a phone number or an email.");
  if (!input.name.trim()) throw new CustomerInputError("Enter the customer's name.");
  const phoneHash = key.hash("phone", phone);
  const emailHash = key.hash("email", email);
  const clash = await db.customer.findFirst({
    where: {
      id: { not: customerId },
      OR: [phoneHash ? { phoneHash } : null, emailHash ? { emailHash } : null].filter((w) => w !== null),
    },
    select: { number: true },
  });
  if (clash) throw new CustomerInputError(`This phone or email already belongs to customer C-${clash.number}.`);
  return db.customer.update({
    where: { id: customerId },
    data: {
      nameEnc: key.encrypt(input.name.trim()),
      phoneEnc: key.encrypt(phone),
      emailEnc: key.encrypt(email),
      phoneHash,
      emailHash,
      addressEnc: key.encrypt(input.address),
      division: input.division || null,
      district: input.district || null,
    },
  });
}
