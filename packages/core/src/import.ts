/**
 * Bulk customer import from a CSV file (Customers → Bulk import).
 *
 * Same rule as adding one customer by hand: one phone or email = one
 * customer. A row whose phone or email is already known merges into that
 * customer and only fills in details they don't have yet; nothing they
 * already have is overwritten. Rows repeating a contact inside the same file
 * merge too. Bad rows are skipped and reported by row number.
 */
import { normalizeEmail, normalizePhone, type VendorDb, type VendorKey } from "@followy/db";
import { matchDivision, type ImportRow } from "./csv.ts";

export type ImportIssue = { line: number; message: string };

export type ImportReport = {
  rows: number;
  created: number;
  merged: number;
  skipped: number;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  /** Ids of the customers created, e.g. to assign them to the agent who imported. */
  createdIds: string[];
};

type Fill = { phone?: string; email?: string; address?: string; division?: string; district?: string };

type Known = {
  /** Existing customer id, or undefined while it is a new row in this file. */
  id?: string;
  number?: number;
  hasPhone: boolean;
  hasEmail: boolean;
  hasAddress: boolean;
  division: string | null;
  district: string | null;
  fill: Fill;
  /** For new customers only. */
  create?: { name: string; phone: string | null; email: string | null; address: string | null; division: string | null; district: string | null; priorityLevelId: string | null; identity: "PHONE" | "EMAIL" };
};

const CHUNK = 500;

export async function importCustomers(db: VendorDb, key: VendorKey, vendorId: string, rows: ImportRow[]): Promise<ImportReport> {
  const report: ImportReport = { rows: rows.length, created: 0, merged: 0, skipped: 0, errors: [], warnings: [], createdIds: [] };
  const skip = (line: number, message: string) => { report.skipped++; report.errors.push({ line, message }); };
  const warn = (line: number, message: string) => report.warnings.push({ line, message });

  const [existing, levels] = await Promise.all([
    db.customer.findMany({ select: { id: true, number: true, phoneHash: true, emailHash: true, addressEnc: true, division: true, district: true } }),
    db.priorityLevel.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, isDefault: true } }),
  ]);
  const byPhone = new Map<string, Known>();
  const byEmail = new Map<string, Known>();
  for (const c of existing) {
    const k: Known = { id: c.id, number: c.number, hasPhone: !!c.phoneHash, hasEmail: !!c.emailHash, hasAddress: !!c.addressEnc, division: c.division, district: c.district, fill: {} };
    if (c.phoneHash) byPhone.set(c.phoneHash, k);
    if (c.emailHash) byEmail.set(c.emailHash, k);
  }
  const defaultLevel = levels.find((l) => l.isDefault)?.id ?? null;
  const levelByName = new Map(levels.map((l) => [l.name.trim().toLowerCase(), l.id]));
  const created: Known[] = [];
  const mergedInto = new Set<Known>();

  for (const r of rows) {
    const phone = normalizePhone(r.phone);
    const email = normalizeEmail(r.email);
    if (!r.phone && !r.email) { skip(r.line, "No phone or email. Each customer needs at least one."); continue; }
    if (r.phone && !phone) {
      skip(r.line, /e\+?\d/i.test(r.phone)
        ? `Phone "${r.phone}" was changed by Excel. Format the Phone column as Text and type the numbers again.`
        : `Phone "${r.phone}" isn't a Bangladesh mobile number (like 01711-234567).`);
      continue;
    }
    if (r.email && !email) { skip(r.line, `Email "${r.email}" doesn't look right.`); continue; }

    let division: string | null = null;
    if (r.division) {
      division = matchDivision(r.division);
      if (!division) warn(r.line, `Division "${r.division}" isn't one of the 8 divisions, so it was left empty.`);
    }
    let levelId: string | null = null;
    if (r.priority) {
      levelId = levelByName.get(r.priority.toLowerCase()) ?? levelByName.get(r.priority.toLowerCase().replace(/\s+customer$/, "")) ?? null;
      if (!levelId) warn(r.line, `Priority Level "${r.priority}" doesn't exist in your settings, so the default level was used.`);
    }

    const phoneHash = key.hash("phone", phone);
    const emailHash = key.hash("email", email);
    const byP = phoneHash ? byPhone.get(phoneHash) : undefined;
    const byE = emailHash ? byEmail.get(emailHash) : undefined;
    const match = byP ?? byE;

    if (match) {
      report.merged++;
      if (match.id) mergedInto.add(match);
      if (byP && byE && byP !== byE) warn(r.line, `The email belongs to another customer${byE.number ? ` (C-${byE.number})` : ""}, so only the phone was matched.`);
      const target = match.create ?? match.fill;
      // Fill in only what the customer doesn't have yet.
      if (phone && !match.hasPhone && !byPhone.has(phoneHash!)) { target.phone = phone; match.hasPhone = true; byPhone.set(phoneHash!, match); }
      if (email && !match.hasEmail && !byEmail.has(emailHash!)) { target.email = email; match.hasEmail = true; byEmail.set(emailHash!, match); }
      if (r.address && !match.hasAddress) { target.address = r.address; match.hasAddress = true; }
      if (division && !match.division) { target.division = division; match.division = division; }
      if (r.district && !match.district) { target.district = r.district; match.district = r.district; }
      continue;
    }

    if (!r.name) { skip(r.line, "No name. New customers need a name."); continue; }
    const k: Known = {
      hasPhone: !!phone, hasEmail: !!email, hasAddress: !!r.address, division, district: r.district || null, fill: {},
      create: {
        name: r.name, phone, email, address: r.address || null, division, district: r.district || null,
        priorityLevelId: levelId ?? defaultLevel,
        identity: phone ? "PHONE" : "EMAIL",
      },
    };
    if (phoneHash) byPhone.set(phoneHash, k);
    if (emailHash) byEmail.set(emailHash, k);
    created.push(k);
  }

  // Merges into existing customers: one update each, only when something was filled in.
  for (const k of mergedInto) {
    const f = k.fill;
    if (!Object.keys(f).length) continue;
    await db.customer.update({
      where: { id: k.id },
      data: {
        ...(f.phone ? { phoneEnc: key.encrypt(f.phone), phoneHash: key.hash("phone", f.phone) } : {}),
        ...(f.email ? { emailEnc: key.encrypt(f.email), emailHash: key.hash("email", f.email) } : {}),
        ...(f.address ? { addressEnc: key.encrypt(f.address) } : {}),
        ...(f.division ? { division: f.division } : {}),
        ...(f.district ? { district: f.district } : {}),
      },
    });
  }

  // New customers, in file order, numbered after the current last ID.
  let next = Math.max(1000, ...existing.map((c) => c.number)) + 1;
  for (let i = 0; i < created.length; i += CHUNK) {
    const batch = created.slice(i, i + CHUNK).map((k) => {
      const c = k.create!;
      return {
        vendorId,
        number: next++,
        identityKey: c.identity,
        nameEnc: key.encrypt(c.name),
        phoneEnc: key.encrypt(c.phone),
        emailEnc: key.encrypt(c.email),
        phoneHash: key.hash("phone", c.phone),
        emailHash: key.hash("email", c.email),
        addressEnc: key.encrypt(c.address),
        division: c.division,
        district: c.district,
        priorityLevelId: c.priorityLevelId,
      };
    });
    const rowsOut = await db.customer.createManyAndReturn({ data: batch, select: { id: true } });
    report.createdIds.push(...rowsOut.map((r) => r.id));
  }
  report.created = created.length;
  return report;
}
