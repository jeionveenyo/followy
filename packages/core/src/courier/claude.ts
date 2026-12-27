/**
 * Everything Followy asks Claude about courier data:
 *   readMapping      which column is what, and what the status words mean
 *   readDocument     parcels out of a PDF or photo
 *   writeHistories   the short first history of up to 20 customers
 *
 * The API key is saved by the owner (Settings → AI). Without a key, without
 * credit or when Claude can't be reached, callers carry on with Followy's own
 * rules: nothing here is needed for the numbers to be right.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { decryptPlatformSecret, type AiSettings, type PrismaClient, type VendorDb } from "@followy/db";
import { courierKindOf, readStatus, type ParcelStatus } from "./status.ts";
import { CourierFileError, FIELDS, maskedSample, phoneShare, statusWords, type Cell, type Field, type Mapping, type Sheet } from "./sheet.ts";

export const AI_MODELS = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (cheapest)", input: 0.1, output: 0.5 },
  { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6 (better writing, about 20 times the price)", input: 2, output: 10 },
] as const;

const MINUTE = 60_000;

/** Claude could not be used. `message` is written for the owner. */
export class AiUnavailable extends Error {
  /** Stop trying for this long. */
  pauseMs: number;
  /** Claude did answer, but not in a usable way. Asking the same again would cost money for nothing. */
  unusable: boolean;
  constructor(message: string, pauseMs: number, unusable = false) {
    super(message);
    this.pauseMs = pauseMs;
    this.unusable = unusable;
  }
}

export function explainAiError(error: unknown): AiUnavailable {
  if (error instanceof AiUnavailable) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return new AiUnavailable("Claude did not accept the API key. Create a new key and save it again.", 60 * MINUTE);
  if (error instanceof Anthropic.APIError && (error.status === 402 || /credit balance|billing/i.test(error.message))) return new AiUnavailable("The Claude API credit has run out. Add credit in the Claude Console; Followy continues by itself.", 30 * MINUTE);
  if (error instanceof Anthropic.RateLimitError) return new AiUnavailable("Claude's speed limit was reached. Followy continues in a few minutes.", 3 * MINUTE);
  if (error instanceof Anthropic.APIConnectionError) return new AiUnavailable("Claude could not be reached. Followy tries again in a few minutes.", 5 * MINUTE);
  if (error instanceof Anthropic.APIError) return new AiUnavailable(`Claude answered with an error (${error.status ?? "unknown"}). Followy tries again later.`, 10 * MINUTE);
  return new AiUnavailable("Claude's answer could not be used. Followy tries again later.", 10 * MINUTE);
}

type AiDb = Pick<PrismaClient, "aiSettings"> | Pick<VendorDb, "aiSettings">;

export type AiUsage = { input: number; output: number };

export class Claude {
  readonly model: string;
  usage: AiUsage = { input: 0, output: 0 };
  private client: Anthropic;

  constructor(settings: Pick<AiSettings, "apiKeyEnc" | "model">) {
    this.model = settings.model;
    this.client = new Anthropic({ apiKey: decryptPlatformSecret(settings.apiKeyEnc), ...(process.env.CLAUDE_API_URL ? { baseURL: process.env.CLAUDE_API_URL } : {}), timeout: 5 * MINUTE });
  }

  /** The saved key, unless there is none or it is paused after an error. */
  static async load(db: AiDb, now = new Date()): Promise<Claude | null> {
    const s = await (db as Pick<PrismaClient, "aiSettings">).aiSettings.findUnique({ where: { id: 1 } });
    return s && !(s.pausedUntil && s.pausedUntil > now) ? new Claude(s) : null;
  }

  /** Free check that the key works and the model is available to it. */
  async test(): Promise<string | null> {
    try {
      await this.client.models.retrieve(this.model);
      return null;
    } catch (error) {
      return explainAiError(error).message;
    }
  }

  async ask<T extends z.ZodType>(schema: T, system: string, content: Anthropic.ContentBlockParam[], maxTokens: number): Promise<z.infer<T>> {
    let message: Anthropic.Message;
    try {
      // Streamed so a long answer can't run into a timeout.
      message = await this.client.messages.stream({
        model: this.model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content }],
        output_config: { effort: "low", format: zodOutputFormat(schema) },
      }).finalMessage();
    } catch (error) {
      throw explainAiError(error);
    }
    this.usage.input += message.usage.input_tokens;
    this.usage.output += message.usage.output_tokens;
    if (message.stop_reason !== "end_turn") throw new AiUnavailable("One of Claude's answers could not be used. Followy kept its own text or columns there.", 0, true);
    const text = message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    try {
      return schema.parse(JSON.parse(text));
    } catch {
      throw new AiUnavailable("One of Claude's answers could not be used. Followy kept its own text or columns there.", 0, true);
    }
  }

  /** Add this object's usage to the owner's figures. */
  async record(db: AiDb, done: { histories?: number; files?: number; error?: AiUnavailable | null }) {
    const price = AI_MODELS.find((m) => m.id === this.model) ?? AI_MODELS[1];
    const spent = (this.usage.input * price.input + this.usage.output * price.output) / 1_000_000;
    this.usage = { input: 0, output: 0 };
    await (db as Pick<PrismaClient, "aiSettings">).aiSettings.updateMany({
      where: { id: 1 },
      data: {
        spentUsd: { increment: spent },
        historiesWritten: { increment: done.histories ?? 0 },
        filesRead: { increment: done.files ?? 0 },
        lastUsedAt: new Date(),
        lastError: done.error?.message ?? null,
        pausedUntil: done.error?.pauseMs ? new Date(Date.now() + done.error.pauseMs) : null,
      },
    });
  }
}

// ── Finding the columns ───────────────────────────────────────

const MEANING = z.enum(["delivered", "partly_delivered", "returned", "paid_return", "cancelled_before_pickup", "still_moving", "not_a_status"]);

const MAPPING = z.object({
  courier: z.enum(["steadfast", "pathao", "redx", "other", "unknown"]),
  columns: z.array(z.object({ field: z.enum(FIELDS), column: z.number().int() })),
  statuses: z.array(z.object({ word: z.string(), meaning: MEANING })),
});

const MAPPING_PROMPT = `You prepare courier export files from Bangladesh for import into a CRM. You get a description of a spreadsheet: for each column its header and the shape of its values. Real values are masked, except for columns that repeat a few words. Say which column holds which field, and what each word in the status column means.

Fields:
- name, phone, email, address: the customer who receives the parcel, never the merchant, shop, pickup point or rider
- district: the customer's district or city
- consignmentId: the courier's own ID for the parcel; trackingCode: a second courier code, if there is one
- invoice: the merchant's own order or invoice number
- products: what is in the parcel
- amount: cash to collect (COD); collected: cash actually collected; price: value of the goods, only if separate from amount. Never delivery charges, fees, discounts or payouts
- status: the parcel's delivery status, never the payment status
- bookedAt: when the parcel was created; decidedAt: when it was delivered, returned or last updated
- courier: the courier company, only in files that mix couriers

Leave out a field that has no column. Use each column once.

Status meanings: returned covers parcels on their way back to the merchant. paid_return is a return where the customer paid the delivery charge. cancelled_before_pickup is a parcel that never went out for delivery. For Steadfast, "cancelled" means the customer did not take the parcel, so it is returned. still_moving covers pending, on hold, in review and waiting for approval.`;

const STATUS_OF: Record<z.infer<typeof MEANING>, ParcelStatus | null> = {
  delivered: { status: "DELIVERED", paidReturn: false },
  partly_delivered: { status: "DELIVERED", paidReturn: false },
  returned: { status: "RETURNED", paidReturn: false },
  paid_return: { status: "RETURNED", paidReturn: true },
  cancelled_before_pickup: { status: "CANCELLED", paidReturn: false },
  still_moving: { status: "PENDING", paidReturn: false },
  not_a_status: null,
};

/** Claude's reading of the columns, checked against the data. `guess` is the rules' answer and the fallback. */
export async function readMapping(claude: Claude, sheet: Sheet, guess: Mapping): Promise<Mapping> {
  const columns = maskedSample(sheet, guess.headerRow);
  const unknown = statusWords(sheet, guess).filter((w) => !readStatus(w, guess.kind)).length;
  const answer = await claude.ask(MAPPING, MAPPING_PROMPT, [{
    type: "text",
    text: JSON.stringify({ courierGuess: guess.kind, rows: sheet.rows.length - guess.headerRow - 1, columns, ...(unknown ? { note: "Some status words are unusual." } : {}) }),
  }], 8000);

  const known = new Set(columns.map((c) => c.column));
  const picked: Mapping["columns"] = {};
  const used = new Set<number>();
  for (const { field, column } of answer.columns) {
    if (!known.has(column) || used.has(column) || picked[field as Field] !== undefined) continue;
    picked[field as Field] = column;
    used.add(column);
  }
  const mapping: Mapping = { headerRow: guess.headerRow, columns: picked, statuses: {}, kind: guess.kind ?? courierKindOf(answer.courier) };
  // The phone column decides everything else, so it must really hold phone numbers.
  if (phoneShare(sheet, mapping, picked.phone) < 0.5) {
    if (guess.columns.phone === undefined) throw new CourierFileError("No column with customer mobile numbers was found, so the parcels can't be matched to customers. Export the full parcel list, with the customer's phone, from the courier panel.");
    for (const f of FIELDS) if (picked[f] === guess.columns.phone) delete picked[f];
    picked.phone = guess.columns.phone;
  }
  for (const { word, meaning } of answer.statuses) {
    const st = STATUS_OF[meaning];
    if (st) mapping.statuses[word.trim()] = st;
  }
  return mapping;
}

// ── PDF and photos ────────────────────────────────────────────

const DOCUMENT = z.object({
  courier: z.enum(["steadfast", "pathao", "redx", "other", "unknown"]),
  parcels: z.array(z.object({
    name: z.string(), phone: z.string(), address: z.string(), consignmentId: z.string(), invoice: z.string(),
    amount: z.string(), status: z.string(), bookedAt: z.string(), decidedAt: z.string(),
  })),
});

const DOCUMENT_PROMPT = `Copy the parcel list from this courier document from Bangladesh. One entry per parcel, in order, exactly as printed. Never guess: use "" for anything that is not printed or can't be read.
- phone: the customer's mobile number, all digits
- amount: cash to collect (COD), not the delivery charge
- status: the parcel's delivery status as printed
- bookedAt: when it was created; decidedAt: when it was delivered or returned. Write dates as YYYY-MM-DD.
Leave out totals and anything that is not a parcel.`;

const PAGES_PER_REQUEST = 4;
const MAX_PAGES = 80;

/** PDF or photo → a sheet with fixed columns, read by the same code as an Excel file. */
export async function readDocument(claude: Claude, bytes: Uint8Array, type: "application/pdf" | "image/jpeg" | "image/png" | "image/webp", progress: () => Promise<void>): Promise<Sheet> {
  const parts: Anthropic.ContentBlockParam[] = [];
  if (type === "application/pdf") {
    let pdf: PDFDocument;
    try {
      pdf = await PDFDocument.load(bytes);
    } catch {
      throw new CourierFileError("The PDF can't be opened. If it has a password, save it without one.");
    }
    if (pdf.getPageCount() > MAX_PAGES) throw new CourierFileError(`The PDF has more than ${MAX_PAGES} pages. Use the courier's Excel or CSV export, or split the PDF.`);
    for (let i = 0; i < pdf.getPageCount(); i += PAGES_PER_REQUEST) {
      const part = await PDFDocument.create();
      const pages = await part.copyPages(pdf, Array.from({ length: Math.min(PAGES_PER_REQUEST, pdf.getPageCount() - i) }, (_, n) => i + n));
      pages.forEach((p) => part.addPage(p));
      parts.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: await part.saveAsBase64() } });
    }
  } else {
    if (bytes.length > 4.5 * 1024 * 1024) throw new CourierFileError("The photo is too big. Keep it under 4.5 MB.");
    parts.push({ type: "image", source: { type: "base64", media_type: type, data: Buffer.from(bytes).toString("base64") } });
  }
  const rows: Cell[][] = [["name", "phone", "address", "consignment id", "invoice", "cod amount", "status", "created date", "delivered date"]];
  let courier = "";
  for (const part of parts) {
    const page = await claude.ask(DOCUMENT, DOCUMENT_PROMPT, [part, { type: "text", text: "Copy every parcel." }], 48_000);
    courier ||= courierKindOf(page.courier) ?? "";
    for (const p of page.parcels) rows.push([p.name, p.phone, p.address, p.consignmentId, p.invoice, p.amount, p.status, p.bookedAt, p.decidedAt]);
    await progress();
  }
  if (rows.length === 1) throw new CourierFileError("No parcels were found in this file.");
  return { name: courier, rows };
}

// ── First histories ───────────────────────────────────────────

const HISTORIES = z.object({ customers: z.array(z.object({ id: z.number().int(), history: z.string(), nextCall: z.string() })) });

const HISTORY_PROMPT = `You write the first timeline entry about customers of an online shop in Bangladesh, for the shop's call agents. You get courier facts per customer, without names.

For each customer write:
- history: 2 to 4 short sentences in plain English. Say what kind of buyer this is, how reliable deliveries are, any pattern in time, amount or courier, and what to be careful about. Start with the most useful point.
- nextCall: one sentence on what to say or check on the next call.

Use only the facts given. Copy numbers exactly as they are given, never calculate new ones, and write amounts as ৳1,250. A customer with one or two parcels has little history: say so in one or two sentences. Never accuse a customer; say "returned 3 of 4 parcels", not "fraud". Call them "this customer".`;

export type HistoryFacts = Record<string, string | number | Record<string, string>>;

/** Texts by position in `facts`. A text with a number that isn't in the facts is left out. */
export async function writeHistories(claude: Claude, facts: HistoryFacts[]): Promise<Map<number, { history: string; nextCall: string }>> {
  const answer = await claude.ask(HISTORIES, HISTORY_PROMPT, [{ type: "text", text: JSON.stringify(facts.map((f, id) => ({ id, ...f }))) }], 16_000);
  const out = new Map<number, { history: string; nextCall: string }>();
  for (const c of answer.customers) {
    const f = facts[c.id];
    if (!f || !c.history.trim() || !numbersMatch(`${c.history} ${c.nextCall}`, f)) continue;
    out.set(c.id, { history: c.history.trim().slice(0, 900), nextCall: c.nextCall.trim().slice(0, 300) });
  }
  return out;
}

/** Totals come from Followy, never from Claude: every number in the text must be one of the facts. */
export function numbersMatch(text: string, facts: HistoryFacts): boolean {
  const numbers = (s: string) => (s.replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) ?? []).map(Number);
  const allowed = new Set(numbers(JSON.stringify(facts)));
  return numbers(text).every((n) => allowed.has(n));
}
