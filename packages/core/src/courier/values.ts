/** Reading single cells: phones, money, dates and places, however the courier wrote them. */
import { normalizePhone } from "@followy/db";
import { matchDivision } from "../csv.ts";

/** Bangla digits → 0-9, and tidy spaces. */
export function clean(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/\s+/g, " ").trim();
}

/** The first Bangladesh mobile number in a cell ("01711-000111 / 01811000222"). */
export function readPhone(v: unknown): string | null {
  const s = clean(v);
  const whole = normalizePhone(s);
  if (whole) return whole;
  for (const part of s.match(/\+?\d[\d\s().-]{8,}\d/g) ?? []) {
    const p = normalizePhone(part);
    if (p) return p;
  }
  return null;
}

/** "৳1,250.00", "BDT 1250", 1250 → 1250. Null when there is no number. */
export function readAmount(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? Math.max(0, Math.round(v)) : null;
  const m = clean(v).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Math.max(0, Math.round(Number(m[0])));
  return n <= 10_000_000 ? n : null;
}

export type DateOrder = "DMY" | "MDY";

/** 03/04/2026 is 3 April in Bangladesh, unless the column proves otherwise. */
export function dateOrder(values: unknown[]): DateOrder {
  for (const v of values) {
    const m = clean(v).match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/);
    if (m && Number(m[1]) > 12) return "DMY";
    if (m && Number(m[2]) > 12) return "MDY";
  }
  return "DMY";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Dates without a time zone are Bangladesh time. Null for anything that isn't a sensible date. */
export function readDate(v: unknown, order: DateOrder = "DMY", now = new Date()): Date | null {
  let y = 0, m = 0, d = 0;
  let h = 0, min = 0;
  let zoned: Date | null = null;
  if (v instanceof Date) {
    // Excel dates have no zone; the reader gives their clock time as UTC.
    [y, m, d, h, min] = [v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate(), v.getUTCHours(), v.getUTCMinutes()];
  } else {
    const s = clean(v);
    let r: RegExpMatchArray | null;
    if (/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/i.test(s)) zoned = new Date(s);
    else if ((r = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/))) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
    else if ((r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) {
      [d, m] = order === "DMY" ? [Number(r[1]), Number(r[2])] : [Number(r[2]), Number(r[1])];
      y = Number(r[3]);
    } else if ((r = s.match(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*\.?,?[\s-]+(\d{2,4})/i))) [d, m, y] = [Number(r[1]), MONTHS.indexOf(r[2]!.toLowerCase()) + 1, Number(r[3])];
    else if ((r = s.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i))) [m, d, y] = [MONTHS.indexOf(r[1]!.toLowerCase()) + 1, Number(r[2]), Number(r[3])];
    else return null;
    const t = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
    if (t) {
      h = Number(t[1]) % (t[3] ? 12 : 24);
      if (t[3]?.toLowerCase() === "pm") h += 12;
      min = Number(t[2]);
    }
    if (y < 100) y += 2000;
  }
  const date = zoned ?? new Date(Date.UTC(y, m - 1, d, h - 6, min));
  if (!zoned && (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate())) return null;
  // Couriers here started after 2010; a date in the future is a misread column.
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 2010 || date.getTime() > now.getTime() + 86_400_000 ? null : date;
}

const DISTRICTS: Record<string, string> = {
  Dhaka: "Dhaka Gazipur Narayanganj Tangail Kishoreganj Manikganj Munshiganj Narsingdi Faridpur Gopalganj Madaripur Rajbari Shariatpur",
  Chattogram: "Chattogram Cumilla Feni Brahmanbaria Rangamati Noakhali Chandpur Lakshmipur Cox's_Bazar Khagrachhari Bandarban",
  Rajshahi: "Rajshahi Bogura Pabna Sirajganj Natore Joypurhat Chapainawabganj Naogaon",
  Khulna: "Khulna Jashore Satkhira Meherpur Narail Chuadanga Kushtia Magura Bagerhat Jhenaidah",
  Sylhet: "Sylhet Moulvibazar Habiganj Sunamganj",
  Rangpur: "Rangpur Dinajpur Panchagarh Lalmonirhat Nilphamari Gaibandha Thakurgaon Kurigram",
  Barishal: "Barishal Patuakhali Bhola Pirojpur Barguna Jhalokathi",
  Mymensingh: "Mymensingh Jamalpur Netrokona Sherpur",
};
const OLD_NAMES: Record<string, string> = {
  chittagong: "Chattogram", ctg: "Chattogram", comilla: "Cumilla", bogra: "Bogura", jessore: "Jashore", barisal: "Barishal", coxsbazar: "Cox's Bazar",
  jhalokati: "Jhalokathi", laxmipur: "Lakshmipur", maulvibazar: "Moulvibazar", moulvibazar: "Moulvibazar", netrakona: "Netrokona", brahmanbaria: "Brahmanbaria", bbaria: "Brahmanbaria",
  chapainababganj: "Chapainawabganj", nawabganj: "Chapainawabganj", khagrachari: "Khagrachhari", narsinghdi: "Narsingdi", kishorganj: "Kishoreganj",
};
const DIVISION_OF = new Map<string, string>();
const BY_KEY = new Map<string, string>();
const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
for (const [division, list] of Object.entries(DISTRICTS)) {
  for (const raw of list.split(" ")) {
    const name = raw.replace("_", " ");
    DIVISION_OF.set(name, division);
    BY_KEY.set(key(name), name);
  }
}
for (const [old, name] of Object.entries(OLD_NAMES)) BY_KEY.set(old, name);

export type Place = { district: string | null; division: string | null };

/** District and division from a city column, or else from the end of the address. */
export function readPlace(city: string, address: string): Place {
  const found = (d: string): Place => ({ district: d, division: DIVISION_OF.get(d) ?? null });
  const direct = BY_KEY.get(key(city).replace(/(district|zila|sadar|city)$/, ""));
  if (direct) return found(direct);
  const division = matchDivision(city);
  // Only the end of the address: "Dhaka Road, Khulna" is in Khulna.
  const words = address.split(/[\s,.;/()-]+/).filter(Boolean).slice(-5);
  for (let i = words.length - 1; i >= 0; i--) {
    const d = BY_KEY.get(key(`${words[i - 1] ?? ""}${words[i]}`)) ?? BY_KEY.get(key(words[i]!));
    if (d) return found(d);
  }
  return { district: null, division };
}
