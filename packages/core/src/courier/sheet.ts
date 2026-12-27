/**
 * Reading a courier's export file. Two steps:
 *   1. `readSheets`: CSV, TSV, XLS, XLSX or an HTML table → rows of cells.
 *   2. `guessMapping` finds the columns by their names and contents. With a
 *      Claude key, `claude.ts` does this better and for any language; this
 *      stays as the fallback and as the check on Claude's answer.
 * `toParcels` then reads every row with the chosen columns. Claude never sees
 * the rows themselves (see `maskedSample`).
 */
import * as XLSX from "@e965/xlsx";
import type { CourierKind, OrderStatus } from "@followy/db";
import { parseCsv } from "../csv.ts";
import { courierKindOf, readStatus, type ParcelStatus } from "./status.ts";
import { clean, dateOrder, readAmount, readDate, readPhone, readPlace } from "./values.ts";

export const COURIER_FILE_MAX_BYTES = 8 * 1024 * 1024;
export const COURIER_FILE_MAX_ROWS = 30_000;

export class CourierFileError extends Error {}

export type Cell = string | number | boolean | Date | null;
export type Sheet = { name: string; rows: Cell[][] };

/** One parcel, ready to save. `line` is the row number in the file (0 for API data). */
export type Parcel = {
  line: number;
  phone: string;
  name: string;
  email: string | null;
  address: string;
  district: string | null;
  division: string | null;
  /** Null when the file is only a customer list. */
  order: {
    kind: CourierKind | null;
    /** Name of a courier Followy has no API for. */
    otherCourier: string | null;
    consignmentId: string | null;
    trackingCode: string | null;
    reference: string | null;
    products: string | null;
    amount: number;
    collected: number | null;
    status: OrderStatus;
    paidReturn: boolean;
    courierStatus: string | null;
    bookedAt: Date | null;
    decidedAt: Date | null;
  } | null;
};

export const FIELDS = [
  "name", "phone", "email", "address", "district", "consignmentId", "trackingCode", "invoice", "products",
  "amount", "collected", "price", "status", "bookedAt", "decidedAt", "courier",
] as const;
export type Field = (typeof FIELDS)[number];

export type Mapping = {
  /** Index of the row with the column names. */
  headerRow: number;
  columns: Partial<Record<Field, number>>;
  /** Status words the rules don't know, as Claude read them. */
  statuses: Record<string, ParcelStatus>;
  kind: CourierKind | null;
};

export function isPdfOrImage(name: string, bytes: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | null {
  const at = (i: number, ...b: number[]) => b.every((x, n) => bytes[i + n] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return "application/pdf";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  if (/\.(pdf|jpe?g|png|webp)$/i.test(name)) throw new CourierFileError("The file is damaged or isn't what its name says. Download it from the courier again.");
  return null;
}

export function readSheets(name: string, bytes: Uint8Array): Sheet[] {
  const zipOrXls = (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);
  let sheets: Sheet[];
  if (!zipOrXls) {
    const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
    const text = new TextDecoder(utf16 ? (bytes[0] === 0xff ? "utf-16le" : "utf-16be") : "utf-8").decode(bytes);
    if (text.includes("\u0000")) throw new CourierFileError("This kind of file can't be read. Upload Excel, CSV, PDF or a photo.");
    // Many panels save an HTML table with an .xls name.
    sheets = /<(table|html|\?xml|workbook)/i.test(text.slice(0, 5000)) ? fromWorkbook(() => XLSX.read(text, { type: "string", raw: true, sheetRows: COURIER_FILE_MAX_ROWS + 50 })) : [{ name, rows: parseCsv(text) }];
  } else {
    sheets = fromWorkbook(() => XLSX.read(bytes, { type: "array", cellDates: true, sheetRows: COURIER_FILE_MAX_ROWS + 50 }));
  }
  sheets = sheets.filter((s) => s.rows.length > 1);
  if (!sheets.length) throw new CourierFileError("The file has no rows.");
  if (sheets.reduce((n, s) => n + s.rows.length, 0) > COURIER_FILE_MAX_ROWS) {
    throw new CourierFileError(`The file has more than ${COURIER_FILE_MAX_ROWS.toLocaleString("en-IN")} rows. Export a shorter date range and upload the files one after another.`);
  }
  return sheets;
}

function fromWorkbook(read: () => XLSX.WorkBook): Sheet[] {
  let book: XLSX.WorkBook;
  try {
    book = read();
  } catch (error) {
    throw new CourierFileError(/password|encrypt/i.test(String(error)) ? "The file has a password. Save it without one and upload again." : "The file can't be opened. Download it from the courier again, or save it as CSV.");
  }
  return book.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json<Cell[]>(book.Sheets[name]!, { header: 1, raw: true, defval: null, blankrows: false, UTC: true } as XLSX.Sheet2JSONOpts),
  }));
}

/** Column names, lower case letters only. Order matters: the first match wins. */
const NAMES: Record<Field, RegExp> = {
  phone: /^(recipient|customer|receiver|contact|consignee|buyer)?(primary)?(phone|mobile|cell|contact)(number|no|num)?$|^(recipient|customer|receiver|consignee)(phone|mobile|contact|number)|^ফোন|^মোবাইল/,
  name: /^(recipient|customer|receiver|consignee|buyer|contact)?(full)?name$|^(recipient|customer|receiver|consignee)$|^নাম|গ্রাহকের নাম/,
  email: /email/,
  address: /address|ঠিকানা/,
  district: /^(recipient|customer|delivery|destination)?(district|city|zila|zilla)(name)?$|জেলা/,
  trackingCode: /^tracking(code|number|no|id)?$/,
  consignmentId: /consignment|^(parcel|shipment)(id|no|number)?$|^cid$|^cn(no|number)?$|^awb/,
  invoice: /^(merchant|your|shop)?(invoice|orderid|orderno|ordernumber|order|reference|ref)(id|no|number)?$|merchantorder|merchantinvoice/,
  products: /product|itemdescription|^items?(name|details)?$|parceldetails|^description$|পণ্য/,
  collected: /collected|^received(amount|cod)?$/,
  amount: /^cod$|cod(amount|value)?$|collectable|collectible|cashcollection|amounttocollect|cashondelivery/,
  price: /^(total)?(order|product|item|parcel|selling|sale|declared)?(price|value|amount|total|bill)$/,
  status: /^(delivery|order|parcel|current|consignment|shipment|last|final)?status$|^state$|অবস্থা|স্ট্যাটাস/,
  bookedAt: /^(created|order|booking|booked|entry|pickup|picked|placed|consignment|parcel|creation|invoice)?(date|time|datetime|at|on)$|^(order|parcel|consignment|entry)?(created|creation|placed|booked|ordered)(date|time|at|on)|তারিখ/,
  decidedAt: /^(order|parcel|consignment)?(delivered|delivery|completed|returned|updated|update|closed|laststatus|statusupdated?)(date|time|at|on)/,
  courier: /^(courier|carrier|logistics?|deliverypartner)(name|company|partner)?$|^deliveredby$/,
};

const headerKey = (v: Cell) => clean(v).toLowerCase().replace(/[^a-z\u0980-\u09ff]/g, "");

export function guessMapping(sheet: Sheet, fileName = ""): Mapping {
  let headerRow = 0;
  let best: Mapping["columns"] = {};
  for (let r = 0; r < Math.min(15, sheet.rows.length); r++) {
    const keys = sheet.rows[r]!.map(headerKey);
    const cols: Mapping["columns"] = {};
    const used = new Set<number>();
    for (const f of Object.keys(NAMES) as Field[]) {
      const i = keys.findIndex((k, n) => k && !used.has(n) && NAMES[f].test(k));
      if (i >= 0) { cols[f] = i; used.add(i); }
    }
    if (Object.keys(cols).length > Object.keys(best).length) { best = cols; headerRow = r; }
  }
  const mapping: Mapping = {
    headerRow,
    columns: best,
    statuses: {},
    kind: courierKindOf(fileName) ?? courierKindOf(sheet.name) ?? courierKindOf(sheet.rows.slice(0, headerRow + 1).flat().map(clean).join(" ")),
  };
  // No phone column by name: take the column that is mostly phone numbers.
  if (!phoneShare(sheet, mapping, mapping.columns.phone)) {
    delete mapping.columns.phone;
    const width = Math.max(...sheet.rows.slice(0, 50).map((r) => r.length));
    let top = 0.6;
    for (let c = 0; c < width; c++) {
      const share = phoneShare(sheet, mapping, c);
      if (share > top) { top = share; mapping.columns.phone = c; }
    }
  }
  return mapping;
}

/** How much of a column (first 200 filled cells) is Bangladesh mobile numbers. */
export function phoneShare(sheet: Sheet, m: Pick<Mapping, "headerRow">, col: number | undefined): number {
  if (col === undefined) return 0;
  const cells = sheet.rows.slice(m.headerRow + 1).map((r) => r[col]).filter((v) => clean(v)).slice(0, 200);
  return cells.length ? cells.filter((v) => readPhone(v)).length / cells.length : 0;
}

/** Column text for the status words in use, most common first. */
export function statusWords(sheet: Sheet, m: Mapping): string[] {
  const col = m.columns.status;
  if (col === undefined) return [];
  const count = new Map<string, number>();
  for (const r of sheet.rows.slice(m.headerRow + 1)) {
    const v = clean(r[col]);
    if (v && v.length <= 60) count.set(v, (count.get(v) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

/**
 * What Claude gets to see to find the columns: the column names, and for each
 * column the shape of its values instead of the values. Names, phones, emails
 * and addresses are never included. Real words are shown only for a column that
 * repeats a few short values many times, as a status column does.
 */
export function maskedSample(sheet: Sheet, headerRow: number) {
  const body = sheet.rows.slice(headerRow + 1);
  const width = Math.min(60, Math.max(0, ...sheet.rows.slice(0, 50).map((r) => r.length)));
  const shape = (v: Cell | undefined): string => {
    if (v instanceof Date) return "<date>";
    const s = clean(v);
    if (!s) return "";
    if (readPhone(s) && s.replace(/\D/g, "").length <= 14) return "<BD mobile number>";
    if (/@/.test(s)) return "<email>";
    if (readDate(s)) return `<date like ${s.replace(/\d/g, "9").slice(0, 30)}>`;
    if (/^[৳\d.,\s-]+$/.test(s)) return s.replace(/\D/g, "").length > 7 ? `<${s.replace(/\D/g, "").length}-digit number>` : `<number like ${s.replace(/\d/g, "9")}>`;
    if (/^\S+$/.test(s) && /\d/.test(s)) return "<code>";
    return `<text, ${s.split(" ").length} words>`;
  };
  return Array.from({ length: width }, (_, c) => {
    const cells = body.map((r) => r[c]).filter((v) => clean(v));
    const distinct = new Set(cells.slice(0, 5000).map(clean));
    const wordy = [...distinct].every((v) => v.length <= 30 && !/[@,\d]/.test(v));
    const repeats = cells.length >= 20 && distinct.size <= 25 && distinct.size <= cells.length / 5;
    // Never a column named after a person or a place, and never free text that happens to contain a status word.
    const personal = (["name", "phone", "email", "address", "products"] as const).some((f) => NAMES[f].test(headerKey(sheet.rows[headerRow]?.[c] ?? null)));
    const statusLike = [...distinct].filter((v) => readStatus(v, null)).length * 2 >= distinct.size;
    return {
      column: c,
      // A name in the header row would mean the row was not a header at all.
      header: readPhone(sheet.rows[headerRow]?.[c]) ? "<BD mobile number>" : clean(sheet.rows[headerRow]?.[c]).slice(0, 80),
      filled: cells.length,
      examples: [...new Set(cells.slice(0, 5).map(shape))],
      ...(wordy && !personal && (repeats || (statusLike && distinct.size)) ? { values: [...distinct].slice(0, 25) } : {}),
    };
  }).filter((c) => c.header || c.filled);
}

export type SkipReason = { reason: string; count: number; rows: number[] };

export class Skips {
  private map = new Map<string, SkipReason>();
  add(reason: string, line: number) {
    const s = this.map.get(reason) ?? { reason, count: 0, rows: [] };
    s.count++;
    if (line && s.rows.length < 10) s.rows.push(line);
    this.map.set(reason, s);
  }
  list() { return [...this.map.values()].sort((a, b) => b.count - a.count).slice(0, 12); }
}

/** Every row → a parcel with its customer. Rows that can't be used go to `skips`. */
export function toParcels(sheet: Sheet, m: Mapping, opts: { kind?: CourierKind | null; assumeStatus?: OrderStatus | null }, skips: Skips): Parcel[] {
  const col = m.columns;
  if (col.phone === undefined) throw new CourierFileError("No column with customer mobile numbers was found, so the parcels can't be matched to customers. Export the full parcel list, with the customer's phone, from the courier panel.");
  const hasParcels = [col.consignmentId, col.trackingCode, col.amount, col.collected, col.status].some((c) => c !== undefined) || !!opts.assumeStatus;
  if (hasParcels && col.status === undefined && !opts.assumeStatus) {
    throw new CourierFileError("The file has no status column, so Followy can't tell delivered from returned. Upload it again and choose what the file contains (delivered, returned or cancelled parcels).");
  }
  const body = sheet.rows.slice(m.headerRow + 1);
  const order = { bookedAt: dateOrder(body.map((r) => r[col.bookedAt ?? -1])), decidedAt: dateOrder(body.map((r) => r[col.decidedAt ?? -1])) };
  const out: Parcel[] = [];
  body.forEach((r, i) => {
    const line = m.headerRow + i + 2;
    const get = (f: Field) => (col[f] === undefined ? "" : clean(r[col[f]]));
    if (!r.some((c) => clean(c))) return;
    const phone = readPhone(r[col.phone!]);
    // A total or footer row has neither a phone nor an ID.
    if (!phone && !get("phone") && !get("consignmentId") && !get("trackingCode") && !get("name")) return;
    if (!phone) return skips.add(get("phone") ? "The phone isn't a Bangladesh mobile number" : "No phone number", line);
    const kind = courierKindOf(get("courier")) ?? opts.kind ?? m.kind;
    const word = get("status");
    let st: ParcelStatus | null = null;
    if (hasParcels) {
      st = word ? (readStatus(word, kind) ?? m.statuses[word] ?? null) : opts.assumeStatus ? { status: opts.assumeStatus, paidReturn: false } : null;
      if (!st) return skips.add(word ? `Status "${word.slice(0, 40)}" isn't known` : "No status", line);
    }
    const address = get("address");
    out.push({
      line, phone,
      name: get("name").slice(0, 120),
      email: get("email") || null,
      address: address.slice(0, 500),
      ...readPlace(get("district"), address),
      order: st && {
        kind,
        otherCourier: kind ? null : get("courier").slice(0, 40) || null,
        consignmentId: get("consignmentId").slice(0, 60) || null,
        trackingCode: get("trackingCode").slice(0, 60) || null,
        reference: get("invoice").slice(0, 100) || null,
        products: get("products").slice(0, 300) || null,
        amount: readAmount(r[col.amount ?? -1]) || readAmount(r[col.price ?? -1]) || readAmount(r[col.collected ?? -1]) || 0,
        collected: col.collected === undefined ? null : readAmount(r[col.collected]),
        status: st.status,
        paidReturn: st.paidReturn,
        courierStatus: word.slice(0, 60) || null,
        bookedAt: readDate(r[col.bookedAt ?? -1], order.bookedAt),
        decidedAt: readDate(r[col.decidedAt ?? -1], order.decidedAt),
      },
    });
  });
  return out;
}
