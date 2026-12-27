/**
 * The three courier APIs, as far as Followy needs them. What each one offers:
 *
 *   Steadfast  lists every parcel that is still moving, with the customer's
 *              name and phone; past payouts list older parcels.
 *   Pathao     only answers for parcel IDs Followy already has, and never
 *              gives the customer's phone (API V2 of December 2026 included).
 *   RedX       only answers for a tracking ID, but with the customer's phone.
 *
 * So a full past history always comes from the courier panel's export file.
 * Addresses can be overridden in .env for tests (see .env.example).
 */
import type { CourierKind } from "@followy/db";

export type CredentialField = { name: string; label: string; secret: boolean; optional?: boolean; hint?: string };

export const CREDENTIALS: Record<CourierKind, CredentialField[]> = {
  STEADFAST: [
    { name: "apiKey", label: "API Key", secret: true },
    { name: "secretKey", label: "Secret Key", secret: true },
  ],
  PATHAO: [
    { name: "apiToken", label: "API token", secret: true },
    { name: "refreshToken", label: "Refresh token", secret: true, optional: true, hint: "Needed when the key expires: Followy then renews it by itself." },
    { name: "webhookSecret", label: "Webhook integration secret", secret: true, optional: true, hint: "Only for the webhook. Pathao shows it on its webhook page." },
  ],
  REDX: [{ name: "token", label: "API access token", secret: true }],
};

export type Credentials = Record<string, string>;

/** Trim and check the form. Throws CourierApiError with what is missing. */
export function readCredentials(kind: CourierKind, form: (name: string) => string): { credentials: Credentials; hint: string } {
  const credentials: Credentials = {};
  for (const f of CREDENTIALS[kind]) {
    const v = form(f.name).trim();
    if (!v && !f.optional) throw new CourierApiError(`Enter the ${f.label}.`, "input");
    if (v.length > 4000 || /[\r\n]/.test(v)) throw new CourierApiError(`The ${f.label} doesn't look right.`, "input");
    if (v) credentials[f.name] = v;
  }
  for (const name of ["token", "apiToken"]) if (credentials[name]) credentials[name] = credentials[name].replace(/^Bearer\s+/i, "");
  const main = credentials.apiKey ?? credentials.apiToken ?? credentials.token!;
  return { credentials, hint: main.length > 8 ? `••••${main.slice(-4)}` : "••••" };
}

/** `message` is shown to the brand and the owner: never put a response body or a key in it. */
export class CourierApiError extends Error {
  kind: "auth" | "limit" | "missing" | "down" | "input";
  /** The HTTP status, when the courier answered. */
  status?: number;
  constructor(message: string, kind: CourierApiError["kind"], status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

type Json = Record<string, unknown>;

async function call(courier: string, url: string, init: { method?: string; headers: Record<string, string>; body?: object; timeout?: number }): Promise<Json> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? "GET",
      headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(init.timeout ?? 20_000),
    });
  } catch {
    throw new CourierApiError(`${courier} could not be reached. Followy tries again later.`, "down");
  }
  if (res.status === 401 || res.status === 403) throw new CourierApiError(`${courier} did not accept these keys. Check them in the ${courier} merchant panel and save them again.`, "auth", res.status);
  if (res.status === 429) throw new CourierApiError(`${courier}'s limit for requests was reached. Followy continues later.`, "limit", res.status);
  if (res.status === 404) throw new CourierApiError(`${courier} doesn't know this parcel.`, "missing", res.status);
  let body: unknown;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok || !body || typeof body !== "object") {
    throw new CourierApiError(`${courier} answered with an error (${res.status}). Followy tries again later.`, res.status >= 400 && res.status < 500 ? "missing" : "down", res.status);
  }
  return Array.isArray(body) ? { data: body } : (body as Json);
}

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
export const text = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const seg = encodeURIComponent;

/** The first list found under these names, also one level down (`data.data`). */
function listIn(body: Json, names: string[]): Json[] {
  for (const n of names) {
    const v = body[n];
    const list = Array.isArray(v) ? v : Array.isArray(obj(v).data) ? (obj(v).data as unknown[]) : null;
    if (list) return list.map(obj);
  }
  return [];
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── Steadfast ─────────────────────────────────────────────────

export const STEADFAST_ACTIVE = ["in_review", "delivery_processing", "cod_processing", "return_requests"] as const;

export type ApiParcel = {
  consignmentId: string; trackingCode: string; reference: string; name: string; phone: string; address: string; email: string; products: string;
  amount: string; status: string; bookedAt: string; updatedAt: string;
};

export class Steadfast {
  private base = process.env.STEADFAST_API_URL || "https://portal.packzy.com/api/v1";
  private headers: Record<string, string>;
  constructor(c: Credentials) { this.headers = { "Api-Key": c.apiKey!, "Secret-Key": c.secretKey! }; }
  private get(path: string) { return call("Steadfast", this.base + path, { headers: this.headers }); }

  async test() {
    const body = await this.get("/get_balance");
    if (body.current_balance === undefined) throw new CourierApiError("Steadfast did not accept these keys. Check them in the Steadfast merchant panel.", "auth");
  }

  async inState(state: (typeof STEADFAST_ACTIVE)[number], page: number): Promise<{ parcels: ApiParcel[]; more: boolean }> {
    const body = await this.get(`/parcel_states/${state}?page=${page}&per_page=100&sort=asc`);
    const meta = obj(body.meta);
    return { parcels: listIn(body, ["data"]).map(steadfastParcel), more: Number(meta.last_page ?? body.last_page ?? 1) > page };
  }

  /** The courier's status word. */
  async status(consignmentId: string | null, trackingCode: string | null): Promise<string> {
    const body = await this.get(consignmentId ? `/status_by_cid/${seg(consignmentId)}` : `/status_by_trackingcode/${seg(trackingCode!)}`);
    return text(body.delivery_status);
  }

  /** Payouts, newest first, 10 per page. */
  async payments(page: number): Promise<string[]> {
    const body = await this.get(`/payments?page=${page}&sort=desc`);
    return listIn(body, ["payments", "data"]).map((p) => (text(p.payment_id) || text(p.id)).replace(/^SFC-/i, "")).filter((id) => /^\d+$/.test(id));
  }

  /** Parcels settled in one payout. Steadfast doesn't document this answer, so anything unusable is left out. */
  async paymentParcels(id: string): Promise<ApiParcel[]> {
    const body = await this.get(`/payments/${id}`);
    const names = ["consignments", "parcels", "orders", "items", "data"];
    let list = listIn(body, names);
    if (!list.length) list = listIn(obj(body.payment), names);
    if (!list.length) list = listIn(obj(body.data), names);
    return list.map(steadfastParcel).filter((p) => p.phone && p.status && (p.consignmentId || p.trackingCode));
  }
}

function steadfastParcel(p: Json): ApiParcel {
  return {
    consignmentId: text(p.consignment_id) || text(p.id), trackingCode: text(p.tracking_code), reference: text(p.invoice),
    name: text(p.recipient_name), phone: text(p.recipient_phone), address: text(p.recipient_address), email: text(p.recipient_email), products: text(p.item_description),
    amount: text(p.cod_amount), status: text(p.status) || text(p.delivery_status), bookedAt: text(p.created_at), updatedAt: text(p.updated_at),
  };
}

// ── Pathao ────────────────────────────────────────────────────

export type PathaoOrder = { status: string; reference: string; updatedAt: string };

const PATHAO_KEYS_REFUSED = "Pathao did not accept this key. Create a new key in the Pathao panel (Developer's API, API V2.0) and save it here with Change keys.";

/**
 * Pathao's API V2. The key is an API token that lasts as long as the brand
 * chose in the Pathao panel. When it has run out, the refresh token buys a new
 * pair, once: `renewed` must save the pair before anything else happens.
 */
export class Pathao {
  /** Parcels per request, parcels per sync, and the pause between requests. */
  static readonly LIMITS = { batch: 1000, most: 5000, pause: 1200 };
  /** Its test server often answers only after 20 seconds, and giving up during a renewal would lose the refresh token. */
  private static readonly TIMEOUT = 60_000;
  private base = process.env.PATHAO_V2_API_URL || "https://courier-api.pathao.com";
  private c: Credentials;
  private renewed: (c: Credentials) => Promise<void>;
  constructor(c: Credentials, renewed: (c: Credentials) => Promise<void>) { this.c = c; this.renewed = renewed; }

  /** Checks the token as it is: a test must not use up the refresh token. */
  async test() { await this.batchInfo(["FOLLOWY-TEST"]); }

  /** The parcels Pathao knows, by consignment ID. Unknown ones are left out. */
  async orders(consignmentIds: string[]): Promise<Map<string, PathaoOrder>> {
    let body: Json;
    try {
      body = await this.batchInfo(consignmentIds);
    } catch (error) {
      if (!(error instanceof CourierApiError) || error.status !== 401 || !this.c.refreshToken) throw error;
      await this.renew();
      body = await this.batchInfo(consignmentIds);
    }
    return new Map(listIn(body, ["data"]).map((d) => [text(d.consignment_id), pathaoOrder(d)]));
  }

  private async batchInfo(consignmentIds: string[]): Promise<Json> {
    try {
      return await call("Pathao", `${this.base}/v2/orders/batch-info`, { method: "POST", headers: { authorization: `Bearer ${this.c.apiToken}` }, body: { consignment_ids: consignmentIds }, timeout: Pathao.TIMEOUT });
    } catch (error) {
      if (!(error instanceof CourierApiError)) throw error;
      if (error.status === 403) throw new CourierApiError("This Pathao key is not allowed to view orders. Edit the key in the Pathao panel, tick View orders and try again.", "auth", 403);
      if (error.status === 401) throw new CourierApiError(PATHAO_KEYS_REFUSED, "auth", 401);
      // About the whole request, not about one parcel.
      if (error.kind === "missing") throw new CourierApiError(`Pathao answered with an error (${error.status}). Followy tries again later.`, "down", error.status);
      throw error;
    }
  }

  private async renew() {
    let body: Json;
    try {
      body = await call("Pathao", `${this.base}/v2/refresh-token`, { method: "POST", headers: {}, body: { refresh_token: this.c.refreshToken }, timeout: Pathao.TIMEOUT });
    } catch (error) {
      if (error instanceof CourierApiError && (error.kind === "auth" || error.kind === "missing")) throw new CourierApiError(PATHAO_KEYS_REFUSED, "auth", error.status);
      throw error;
    }
    const token = text(body.api_token) || text(obj(body.data).api_token);
    const refresh = text(body.refresh_token) || text(obj(body.data).refresh_token);
    if (!token) throw new CourierApiError(PATHAO_KEYS_REFUSED, "auth");
    this.c = { ...this.c, apiToken: token, refreshToken: refresh };
    await this.renewed(this.c);
  }
}

const pathaoOrder = (d: Json): PathaoOrder => ({ status: text(d.order_status_slug) || text(d.order_status), reference: text(d.merchant_order_id), updatedAt: text(d.updated_at) });

export type PathaoToken = { token: string; expiresAt: Date };

/** The day Pathao switches its first API off. Remove PathaoV1 after it. */
export const PATHAO_V1_ENDS = "30 June 2027";

/** Pathao's first API, for brands that connected with their merchant login. New connections use V2. */
export class PathaoV1 {
  static readonly LIMITS = { batch: 50, most: 200, pause: 1200 };
  private base = process.env.PATHAO_API_URL || "https://api-hermes.pathao.com";
  private c: Credentials;
  token: PathaoToken | null;
  constructor(c: Credentials, token: PathaoToken | null = null) { this.c = c; this.token = token; }

  async signIn() {
    let body: Json;
    try {
      body = await call("Pathao", `${this.base}/aladdin/api/v1/issue-token`, {
        method: "POST", headers: {},
        body: { client_id: this.c.clientId, client_secret: this.c.clientSecret, username: this.c.username, password: this.c.password, grant_type: "password" },
      });
    } catch (error) {
      // Pathao answers a wrong password with 400.
      if (error instanceof CourierApiError && error.kind === "missing") throw new CourierApiError(PATHAO_KEYS_REFUSED, "auth");
      throw error;
    }
    const token = text(body.access_token);
    if (!token) throw new CourierApiError(PATHAO_KEYS_REFUSED, "auth");
    this.token = { token, expiresAt: new Date(Date.now() + Math.max(600, (Number(body.expires_in) || 3600) - 600) * 1000) };
  }

  /** One request per parcel; V1 has no other way. */
  async orders(consignmentIds: string[]): Promise<Map<string, PathaoOrder>> {
    const found = new Map<string, PathaoOrder>();
    for (const id of consignmentIds) {
      try {
        found.set(id, await this.order(id));
      } catch (error) {
        if (!(error instanceof CourierApiError) || error.kind !== "missing") throw error;
      }
      await wait(PathaoV1.LIMITS.pause);
    }
    return found;
  }

  private async order(consignmentId: string): Promise<PathaoOrder> {
    if (!this.token || this.token.expiresAt <= new Date()) await this.signIn();
    const get = () => call("Pathao", `${this.base}/aladdin/api/v1/orders/${seg(consignmentId)}/info`, { headers: { authorization: `Bearer ${this.token!.token}` } });
    let body: Json;
    try {
      body = await get();
    } catch (error) {
      if (!(error instanceof CourierApiError) || error.kind !== "auth") throw error;
      await this.signIn();
      body = await get();
    }
    return pathaoOrder(obj(body.data));
  }
}

// ── RedX ──────────────────────────────────────────────────────

export class Redx {
  private base = process.env.REDX_API_URL || "https://openapi.redx.com.bd/v1.0.0-beta";
  private headers: Record<string, string>;
  constructor(c: Credentials) { this.headers = { "API-ACCESS-TOKEN": `Bearer ${c.token}` }; }

  async test() { await call("RedX", `${this.base}/pickup/stores`, { headers: this.headers }); }

  async parcel(trackingId: string): Promise<ApiParcel> {
    const p = obj((await call("RedX", `${this.base}/parcel/info/${seg(trackingId)}`, { headers: this.headers })).parcel);
    if (!text(p.status)) throw new CourierApiError("RedX doesn't know this parcel.", "missing");
    return {
      consignmentId: text(p.tracking_id) || trackingId, trackingCode: "", reference: text(p.merchant_invoice_id),
      name: text(p.customer_name), phone: text(p.customer_phone), address: [text(p.customer_address), text(p.delivery_area)].filter(Boolean).join(", "), email: "", products: "",
      amount: text(p.cash_collection_amount) || text(p.value), status: text(p.status), bookedAt: text(p.created_at), updatedAt: "",
    };
  }
}

/** Sign in once with the given keys. Null when they work, otherwise what to tell the user. */
export async function testCredentials(kind: CourierKind, c: Credentials): Promise<string | null> {
  try {
    await (kind === "STEADFAST" ? new Steadfast(c) : kind === "PATHAO" ? new Pathao(c, async () => {}) : new Redx(c)).test();
    return null;
  } catch (error) {
    if (error instanceof CourierApiError) return error.message;
    throw error;
  }
}
