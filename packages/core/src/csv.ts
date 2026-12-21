/**
 * Bulk customer import: the CSV format and how a file is read.
 *
 * Pure functions only (no database), so they are easy to test. The import
 * itself, which merges rows into customers, lives in `import.ts`.
 *
 * Accepted format: a header row, then one customer per row. Column names are
 * matched loosely ("Mobile" works for Phone, "Customer name" for Name) and in
 * any order. Unknown columns are ignored, so a Followy export can be
 * imported back as it is.
 */

export const IMPORT_MAX_ROWS = 5000;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** The columns of the sample file, in order. */
export const IMPORT_COLUMNS = ["Name", "Phone", "Email", "Division", "District", "Address", "Priority Level"] as const;

export type ImportField = "name" | "phone" | "email" | "division" | "district" | "address" | "priority";

const ALIASES: Record<ImportField, string[]> = {
  name: ["name", "customername", "fullname", "customer"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "mobileno", "phoneno", "contactnumber", "cell"],
  email: ["email", "emailaddress", "mail"],
  division: ["division"],
  district: ["district", "zilla", "zila", "city"],
  address: ["address", "fulladdress", "deliveryaddress", "shippingaddress"],
  priority: ["prioritylevel", "priority", "level"],
};

export const BD_DIVISIONS = ["Dhaka", "Chattogram", "Rajshahi", "Khulna", "Sylhet", "Rangpur", "Barishal", "Mymensingh"] as const;

const DIVISION_ALIASES: Record<string, string> = {
  chittagong: "Chattogram",
  chattagram: "Chattogram",
  ctg: "Chattogram",
  barisal: "Barishal",
};

/** "chittagong", "CHATTOGRAM " → "Chattogram". Null when it isn't a division. */
export function matchDivision(input: string): string | null {
  const k = input.trim().toLowerCase().replace(/\s+division$/, "");
  if (!k) return null;
  return BD_DIVISIONS.find((d) => d.toLowerCase() === k) ?? DIVISION_ALIASES[k] ?? null;
}

/** Split CSV text into rows of cells (RFC 4180: quotes, "" escapes, newlines inside quotes). */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Excel in some regions saves with ";" or tabs instead of commas. */
export function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = [",", ";", "\t"].map((d) => [d, first.split(d).length] as const);
  return counts.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

function headerKey(h: string) {
  return h.toLowerCase().replace(/[^a-z]/g, "");
}

export type ImportRow = {
  /** Row number as a spreadsheet shows it (the header is row 1). */
  line: number;
  name: string;
  phone: string;
  email: string;
  division: string;
  district: string;
  address: string;
  priority: string;
};

export class ImportFileError extends Error {}

/** Header row → rows with known fields. Throws ImportFileError for a file that can't be used at all. */
export function readImportCsv(text: string): ImportRow[] {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new ImportFileError("The file is empty.");
  const header = rows[0].map(headerKey);
  const col = {} as Record<ImportField, number>;
  for (const field of Object.keys(ALIASES) as ImportField[]) {
    col[field] = header.findIndex((h) => ALIASES[field].includes(h));
  }
  if (col.phone < 0 && col.email < 0) {
    throw new ImportFileError("The first row must be the column names, with at least a Phone or an Email column. Download the sample file to see the format.");
  }
  const body = rows.slice(1);
  if (body.length === 0) throw new ImportFileError("The file has column names but no customers.");
  if (body.length > IMPORT_MAX_ROWS) throw new ImportFileError(`The file has ${body.length} customers. Import at most ${IMPORT_MAX_ROWS} at a time; split it into smaller files.`);
  const get = (r: string[], f: ImportField) => (col[f] >= 0 ? (r[col[f]] ?? "").trim() : "");
  return body.map((r, i) => ({
    line: i + 2,
    name: get(r, "name").replace(/\s+/g, " "),
    phone: get(r, "phone"),
    email: get(r, "email"),
    division: get(r, "division"),
    district: get(r, "district"),
    address: get(r, "address"),
    priority: get(r, "priority"),
  }));
}

function csvCell(v: string) {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** The sample file: the header and two demo customers. Uses the brand's own Priority Level names. */
export function sampleImportCsv(levelNames: string[]): string {
  const first = levelNames[0] ?? "Regular";
  const second = levelNames[1] ?? first;
  const rows = [
    [...IMPORT_COLUMNS],
    ["Rahim Uddin", "01711-234567", "rahim@example.com", "Dhaka", "Dhaka", "House 12, Road 5, Dhanmondi", first],
    ["Nusrat Jahan", "01819-876543", "", "Chattogram", "Chattogram", "Flat 3B, GEC Circle", second],
  ];
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
