/**
 * The whole courier flow against a real database, with stand-in couriers and a
 * stand-in Claude. Makes its own brand and removes it. Run it with:
 *   pnpm --filter @followy/core test:db
 */
import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { adminDb, createVendorDb, createWrappedDataKey, encryptPlatformSecret, ownerOnlyDb, VendorKey, type VendorDb } from "@followy/db";
import { addOrMergeCustomer } from "../customers.ts";
import { addOrder, decideOrder, recalcCustomer } from "../orders.ts";
import { connectCourier, courierOverview, courierPageData, queueCourierFile, receiveCourierWebhook, requestSync } from "./connect.ts";
import type { BrandContext } from "./parcels.ts";
import { runCourierWork } from "./work.ts";

const skip = !process.env.FOLLOWY_DB_TEST;
const owner = () => ownerOnlyDb();
let vendorId = "";
let db: VendorDb;
let key: VendorKey;
let ctx: BrandContext;
const errors: unknown[] = [];

// ── Stand-ins ─────────────────────────────────────────────────

const steadfast = { active: [] as object[], status: {} as Record<string, string>, payouts: {} as Record<string, object[]> };
const pathao = { orders: {} as Record<string, { order_status: string; merchant_order_id?: string }>, signIns: 0, token: "t1", refresh: "r1", renewals: [] as string[], requests: [] as number[] };
const redx = { parcels: {} as Record<string, object> };
const claude = { mode: "ok" as "ok" | "no-credit" | "wrong-numbers", asked: [] as string[] };

const body = async (req: IncomingMessage) => { let s = ""; for await (const c of req) s += c; return s; };
const server = createServer(async (req, res) => {
  const url = new URL(req.url!, "http://x");
  const raw = await body(req);
  const send = (code: number, data: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
  const path = url.pathname;
  if (path.startsWith("/sf")) {
    if (req.headers["api-key"] !== "sf-key-1234567") return send(401, {});
    if (path === "/sf/get_balance") return send(200, { status: 200, current_balance: 0 });
    const state = path.match(/^\/sf\/parcel_states\/(.+)/)?.[1];
    if (state) return send(200, { data: state === "delivery_processing" ? steadfast.active : [], meta: { current_page: 1, last_page: 1 } });
    const cid = path.match(/^\/sf\/status_by_cid\/(.+)/)?.[1];
    if (cid) return steadfast.status[cid] ? send(200, { status: 200, delivery_status: steadfast.status[cid] }) : send(404, {});
    if (path === "/sf/payments") return send(200, { payments: url.searchParams.get("page") === "1" ? Object.keys(steadfast.payouts).map((id) => ({ payment_id: `SFC-${id}` })) : [] });
    const pay = path.match(/^\/sf\/payments\/(\d+)/)?.[1];
    if (pay) return send(200, { payment: { id: Number(pay) }, consignments: steadfast.payouts[pay] });
  }
  if (path === "/pt/aladdin/api/v1/issue-token") {
    if (!raw.includes('"client_secret":"good"')) return send(400, { message: "The user credentials were incorrect." });
    pathao.signIns++;
    return send(200, { access_token: `t${pathao.signIns}`, refresh_token: "r", expires_in: 432000 });
  }
  if (path === "/pt/v2/refresh-token") {
    const given = (JSON.parse(raw) as { refresh_token: string }).refresh_token;
    if (given !== pathao.refresh) return send(401, {});
    pathao.renewals.push(given);
    pathao.refresh = "r2";
    return send(200, { token_type: "Bearer", api_token: pathao.token, refresh_token: "r2", expires_in: 3600, refresh_token_expires_in: 2595600 });
  }
  if (path === "/pt/v2/orders/batch-info") {
    if (req.headers.authorization === "Bearer no-orders") return send(403, {});
    if (req.headers.authorization !== `Bearer ${pathao.token}`) return send(401, {});
    const ids = (JSON.parse(raw) as { consignment_ids: string[] }).consignment_ids;
    pathao.requests.push(ids.length);
    return send(200, { type: "success", code: 200, data: ids.flatMap((id) => (pathao.orders[id] ? [{ consignment_id: id, merchant_order_id: null, updated_at: "2026-12-17 12:49:22", ...pathao.orders[id] }] : [])) });
  }
  const order = path.match(/^\/pt\/aladdin\/api\/v1\/orders\/(.+)\/info/)?.[1];
  if (order) return pathao.orders[order] ? send(200, { data: { consignment_id: order, ...pathao.orders[order] } }) : send(404, {});
  if (path === "/rx/pickup/stores") return send(req.headers["api-access-token"] === "Bearer rx" ? 200 : 401, { pickup_stores: [] });
  const tid = path.match(/^\/rx\/parcel\/info\/(.+)/)?.[1];
  if (tid) return redx.parcels[tid] ? send(200, { parcel: redx.parcels[tid] }) : send(404, {});
  if (path === "/ai/v1/messages") {
    if (claude.mode === "no-credit") return send(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } });
    claude.asked.push(raw);
    const q = JSON.parse(raw) as { messages: Array<{ content: Array<{ type: string; text?: string }> }> };
    const content = q.messages[0]!.content;
    let answer: unknown;
    if (content[0]!.type !== "text") {
      answer = { courier: "pathao", parcels: [{ name: "Pdf Buyer", phone: "01911000999", address: "Bogura", consignmentId: "PDF-1", invoice: "", amount: "750", status: "Delivered", bookedAt: "2026-05-05", decidedAt: "" }] };
    } else if (content[0]!.text!.startsWith("[")) {
      const facts = JSON.parse(content[0]!.text!) as Array<{ id: number; parcels: number }>;
      answer = { customers: facts.map((f) => ({ id: f.id, history: claude.mode === "wrong-numbers" ? "This customer took 98765 parcels." : `AI says: ${f.parcels} parcels so far.`, nextCall: "Say hello." })) };
    } else {
      const { columns } = JSON.parse(content[0]!.text!) as { columns: Array<{ column: number; header: string }> };
      const at = (h: string) => columns.find((c) => c.header === h)?.column;
      answer = {
        courier: "redx",
        columns: [["phone", "যোগাযোগ"], ["name", "প্রাপক"], ["status", "হাল"], ["amount", "টাকা"], ["consignmentId", "কোড"]].flatMap(([field, h]) => (at(h!) === undefined ? [] : [{ field, column: at(h!) }])),
        statuses: [{ word: "পৌঁছেছে", meaning: "delivered" }, { word: "আসেনি", meaning: "returned" }],
      };
    }
    const event = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
    res.writeHead(200, { "content-type": "text/event-stream" });
    return res.end(
      event("message_start", { message: { id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } }) +
      event("content_block_start", { index: 0, content_block: { type: "text", text: "" } }) +
      event("content_block_delta", { index: 0, delta: { type: "text_delta", text: JSON.stringify(answer) } }) +
      event("content_block_stop", { index: 0 }) +
      event("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1000 } }) + event("message_stop", {}));
  }
  send(404, {});
});

// ── Helpers ───────────────────────────────────────────────────

const csv = (...lines: string[]) => new TextEncoder().encode(lines.join("\n"));
const work = async () => { await runCourierWork((m, e) => { errors.push(m, e); }); assert.deepEqual(errors, []); };
async function upload(name: string, bytes: Uint8Array, more: Partial<Parameters<typeof queueCourierFile>[1]> = {}, byOwner = false) {
  const brand = { db: byOwner ? adminDb() : db, key, vendorId, byOwner };
  await queueCourierFile(brand, { name, bytes, courier: null, assumeStatus: null, ...more });
  await work();
  return (await courierOverview(brand.db, vendorId)).imports[0]!;
}
const byPhone = (phone: string) => db.customer.findFirstOrThrow({ where: { phoneHash: key.hash("phone", phone) }, include: { orders: { orderBy: { orderedAt: "asc" } }, followUps: true, tasks: true } });
const HEAD = "Consignment ID,Invoice,Recipient Name,Recipient Phone,Recipient Address,COD Amount,Delivery Status,Created At";

before(async () => {
  if (skip) return;
  await new Promise<void>((r) => { server.listen(0, "127.0.0.1", r); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { STEADFAST_API_URL: `${base}/sf`, PATHAO_API_URL: `${base}/pt`, PATHAO_V2_API_URL: `${base}/pt`, REDX_API_URL: `${base}/rx`, CLAUDE_API_URL: `${base}/ai` });
  assert.equal(await owner().aiSettings.count(), 0, "Remove the Claude key from this database first: the test uses its own.");
  const wrappedDataKey = createWrappedDataKey();
  const v = await owner().vendor.create({ data: { name: "Courier test", slug: `courier-test-${Date.now()}`, contactEmail: "courier-test@example.com", status: "ACTIVE", wrappedDataKey } });
  vendorId = v.id;
  db = createVendorDb(vendorId);
  key = new VendorKey(wrappedDataKey);
  ctx = { db, key, vendorId };
  await db.courier.create({ data: { vendorId, name: "Steadfast" } });
});

after(async () => {
  if (skip) return;
  await owner().aiSettings.deleteMany();
  if (vendorId) await owner().vendor.delete({ where: { id: vendorId } });
  await Promise.all([owner().$disconnect(), adminDb().$disconnect()]);
  server.close();
  setTimeout(() => process.exit(), 200).unref();
});

// ── The flow ──────────────────────────────────────────────────

test("a file without Claude: customers, orders, totals and the calculated history", { skip }, async () => {
  const typed = (await addOrMergeCustomer(db, key, vendorId, { name: "Karim", phone: "01711000111" })).customer;
  // An agent typed this order in by hand; the file holds the same parcel.
  const agentOrder = await addOrder(db, key, vendorId, { customerId: typed.id, amount: 1250, orderedAt: new Date("2026-03-02T05:00:00Z") });
  const r = await upload("steadfast.csv", csv(HEAD,
    '101,,Karim,01711000111,"Mirpur, Dhaka",1250,delivered,2026-03-01 10:00',
    "102,,Karim,01711000111,Dhaka,900,cancelled,2026-04-01 10:00",
    "103,,Rahima,01811000222,Sylhet,500,delivered,2026-01-01 10:00",
    "104,,Rahima,01811000222,Sylhet,700,in_review,2026-05-01 10:00",
    "105,,Bad,123,Sylhet,700,delivered,2026-05-01 10:00"));
  assert.deepEqual([r.status, r.error, r.rows, r.customersNew, r.customersSeen, r.parcelsNew, r.parcelsUpdated, r.delivered, r.returned, r.pending, r.deliveredAmount], ["DONE", null, 5, 1, 2, 3, 1, 2, 1, 1, 1750]);
  const karim = await byPhone("01711000111");
  assert.deepEqual([karim.totalOrders, karim.deliveredOrders, karim.returnedOrders, karim.pendingOrders, karim.deliveredAmount, karim.orderedAmount], [2, 1, 1, 0, 1250, 2150]);
  assert.equal(karim.orders.find((o) => o.id === agentOrder.id)!.consignmentId, "101");
  assert.equal(karim.division, "Dhaka");
  const history = karim.followUps.filter((f) => f.outcome === "HISTORY");
  assert.equal(history.length, 1);
  assert.match(key.decrypt(history[0]!.summaryEnc)!, /^2 parcels .*1 delivered, 1 returned/);
  assert.equal(karim.historyState, "WAITING");
  // Only the agent's own delivery check: old parcels make no work.
  assert.equal(karim.tasks.length, 1);
  assert.equal((await byPhone("01811000222")).tasks.length, 0);
  assert.equal((await db.courierImport.findFirstOrThrow()).fileEnc, null);

  // The single and the bulk recount agree.
  await recalcCustomer(db, karim.id);
  const again = await byPhone("01711000111");
  for (const k of ["totalOrders", "deliveredOrders", "returnedOrders", "paidReturnOrders", "orderedAmount", "deliveredAmount", "firstPurchaseAt", "lastPurchaseAt"] as const) assert.deepEqual(again[k], karim[k], k);
});

test("the same parcels again change nothing, a newer file updates them", { skip }, async () => {
  const same = await upload("again.csv", csv(HEAD, "101,,Karim,01711000111,Dhaka,1250,delivered,2026-03-01 10:00", "102,,Karim,01711000111,Dhaka,900,cancelled,2026-04-01 10:00"), { courier: "STEADFAST" });
  assert.deepEqual([same.status, same.parcelsNew, same.parcelsUpdated, same.delivered, same.returned], ["DONE", 0, 0, 1, 1]);
  const newer = await upload("newer.csv", csv(HEAD, "104,,Rahima,01811000222,Sylhet,700,delivered,2026-05-01 10:00"), { courier: "STEADFAST" });
  assert.deepEqual([newer.parcelsNew, newer.parcelsUpdated], [0, 1]);
  const older = await upload("older.csv", csv(HEAD, "104,,Rahima,01811000222,Sylhet,700,in_review,2026-05-01 10:00"), { courier: "STEADFAST" });
  assert.equal(older.parcelsUpdated, 0);
  assert.equal((await byPhone("01811000222")).deliveredOrders, 2);

  // No IDs at all: two equal parcels on one day are two, and stay two.
  const noId = csv("Name,Phone,Amount,Status,Date", "Twin,01611000333,300,delivered,2026-02-02", "Twin,01611000333,300,delivered,2026-02-02");
  assert.equal((await upload("noid.csv", noId)).parcelsNew, 2);
  assert.equal((await upload("noid2.csv", noId)).parcelsNew, 0);
  // Then the same parcels with their IDs.
  const ids = await upload("ids.csv", csv(HEAD, "901,,Twin,01611000333,Dhaka,300,delivered,2026-02-02 09:00", "902,,Twin,01611000333,Dhaka,300,delivered,2026-02-02 09:00"), { courier: "STEADFAST" });
  assert.deepEqual([ids.parcelsNew, ids.parcelsUpdated], [0, 2]);
  assert.equal((await upload("noid3.csv", noId)).parcelsNew, 0);
  assert.equal((await byPhone("01611000333")).totalOrders, 2);
});

test("the owner console can add a file but can't read files, keys or customers", { skip }, async () => {
  const r = await upload("from-owner.csv", csv("Name,Phone,COD", "Owner Buyer,01511000444,400"), { assumeStatus: "DELIVERED", courier: "REDX" }, true);
  assert.deepEqual([r.status, r.byOwner, r.parcelsNew, r.delivered], ["DONE", true, 1, 1]);
  const admin = adminDb();
  await assert.rejects(() => admin.courierImport.findFirst({ select: { fileEnc: true } }));
  await assert.rejects(() => admin.courierConnection.findFirst({ select: { credentialsEnc: true } }));
  await assert.rejects(() => admin.courierConnection.findFirst({ select: { webhookSecretEnc: true } }));
  await assert.rejects(() => admin.customer.findFirst());
  await assert.rejects(() => admin.order.findFirst());
});

test("a file that can't be used says why", { skip }, async () => {
  const r = await upload("x.csv", csv("Name,Phone,COD", "A,01511000444,400"));
  assert.equal(r.status, "FAILED");
  assert.match(r.error!, /no status column/);
  const pdf = await PDFDocument.create(); pdf.addPage();
  assert.match((await upload("list.pdf", await pdf.save())).error!, /isn't available right now/);
});

test("Claude rewrites the histories, but its numbers are checked", { skip }, async () => {
  await adminDb().aiSettings.create({ data: { id: 1, apiKeyEnc: encryptPlatformSecret("sk-test") } });
  claude.mode = "wrong-numbers";
  await work();
  const karim = await byPhone("01711000111");
  assert.equal(karim.historyState, "DONE");
  assert.match(key.decrypt(karim.followUps.find((f) => f.outcome === "HISTORY")!.summaryEnc)!, /^2 parcels/);

  claude.mode = "ok";
  const r = await upload("bangla.csv", csv("কোড,প্রাপক,যোগাযোগ,টাকা,হাল", "77A,করিম,01711000111,৫০০,পৌঁছেছে", "77B,সালমা,01311000555,600,আসেনি"));
  assert.deepEqual([r.status, r.error, r.readByAi, r.courier, r.delivered, r.returned], ["DONE", null, true, null, 1, 1]);
  const after = await byPhone("01711000111");
  assert.equal(after.followUps.filter((f) => f.outcome === "HISTORY").length, 1);
  assert.equal(key.decrypt(after.followUps.find((f) => f.outcome === "HISTORY")!.summaryEnc), "AI says: 3 parcels so far.");
  const sent = claude.asked.join();
  for (const secret of ["01711", "1711000111", "Karim", "করিম", "77A"]) assert.ok(!sent.includes(secret), secret);

  const pdf = await PDFDocument.create(); pdf.addPage();
  assert.deepEqual([(await upload("list.pdf", await pdf.save())).status, (await byPhone("01911000999")).deliveredAmount], ["DONE", 750]);
  const s = await adminDb().aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  assert.ok(s.spentUsd > 0 && s.historiesWritten > 0 && s.filesRead === 2 && !s.lastError, JSON.stringify(s));
});

test("without credit everything else keeps working", { skip }, async () => {
  claude.mode = "no-credit";
  const r = await upload("nocredit.csv", csv(HEAD, "201,,Late,01411000666,Khulna,800,delivered,2026-06-01 10:00"), { courier: "STEADFAST" });
  assert.deepEqual([r.status, r.readByAi, r.parcelsNew], ["DONE", false, 1]);
  assert.equal((await byPhone("01411000666")).historyState, "WAITING");
  const s = await adminDb().aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  assert.match(s.lastError!, /credit has run out/);
  assert.ok(s.pausedUntil! > new Date());
  claude.mode = "ok";
  await owner().aiSettings.update({ where: { id: 1 }, data: { pausedUntil: null } });
  await work();
  assert.equal((await byPhone("01411000666")).historyState, "DONE");
});

test("Steadfast: active parcels, finished ones and past payouts", { skip }, async () => {
  const brand = { db: adminDb(), key, vendorId, byOwner: true };
  const parcel = (id: number, phone: string, status: string, at: string) => ({ consignment_id: id, invoice: `SF-${id}`, tracking_code: `T${id}`, recipient_name: "Sync Buyer", recipient_phone: phone, recipient_address: "Feni", cod_amount: "1000.00", status, created_at: at, updated_at: at });
  await assert.rejects(() => connectCourier(brand, "STEADFAST", (n) => (n === "apiKey" ? "wrong-key" : "s")), /did not accept/);
  steadfast.active = [parcel(301, "01711777001", "pending", new Date().toISOString())];
  steadfast.payouts = { "88": [parcel(290, "01711777001", "delivered", "2026-02-01T00:00:00.000000Z")] };
  await connectCourier(brand, "STEADFAST", (n) => (n === "apiKey" ? "sf-key-1234567" : "s"));
  await work();
  let c = await byPhone("01711777001");
  assert.deepEqual([c.totalOrders, c.pendingOrders, c.deliveredOrders, c.district, c.tasks.length], [2, 1, 1, "Feni", 0]);

  steadfast.active = [];
  steadfast.status = { "301": "partial_delivered" };
  await requestSync(brand, "STEADFAST");
  await work();
  c = await byPhone("01711777001");
  assert.deepEqual([c.pendingOrders, c.deliveredOrders, c.tasks.map((t) => t.reason)], [0, 2, ["FEEDBACK"]]);
  const o = await courierOverview(adminDb(), vendorId);
  const conn = o.connections.find((x) => x.kind === "STEADFAST")!;
  assert.deepEqual([conn.lastError, conn.keyHint, !!conn.lastSyncAt], [null, "••••4567", true]);
  assert.equal(o.imports[0]!.fileName, null);

  // Delivered before the brand connected, paid out after: only a later payout names it.
  steadfast.payouts["89"] = [parcel(295, "01711777002", "delivered", "2026-03-01T00:00:00.000000Z")];
  const soon = () => db.courierConnection.updateMany({ where: { kind: "STEADFAST" }, data: { nextSyncAt: new Date() } });
  await soon();
  await work();
  assert.equal(await db.customer.count({ where: { phoneHash: key.hash("phone", "01711777002") } }), 0);
  await db.courierConnection.updateMany({ where: { kind: "STEADFAST" }, data: { backfilledAt: new Date(Date.now() - 25 * 3_600_000) } });
  await soon();
  await work();
  assert.equal((await byPhone("01711777002")).deliveredOrders, 1);
  // Reading the same payouts again changes nothing.
  const syncs = await db.courierImport.count();
  await requestSync(brand, "STEADFAST");
  await work();
  assert.equal(await db.courierImport.count(), syncs);
});

test("Priority Level follows delivered orders, in bulk and one by one", { skip }, async () => {
  const names = ["Regular", "Special", "Priority", "Alert"];
  await db.priorityLevel.createMany({ data: names.map((name, i) => ({ vendorId, name, sortOrder: i, isDefault: i === 0 })) });
  const rows = (phone: string, n: number, status = "delivered", from = 0) => Array.from({ length: n }, (_, i) => `L${phone.slice(-2)}${i + from},,Level,${phone},Dhaka,100,${status},2026-01-${10 + i + from} 10:00`);
  const level = async (phone: string) => (await db.customer.findFirstOrThrow({ where: { phoneHash: key.hash("phone", phone) }, include: { priorityLevel: true } })).priorityLevel?.name;
  const [two, three, five, alert] = ["01511000002", "01511000003", "01511000005", "01511000007"] as const;
  await upload("levels.csv", csv(HEAD, ...rows(two, 2), ...rows(three, 3), ...rows(five, 5), ...rows(alert, 1)), { courier: "STEADFAST" });
  assert.deepEqual([await level(two), await level(three), await level(five)], ["Regular", "Special", "Priority"]);
  await db.customer.updateMany({ where: { phoneHash: key.hash("phone", alert) }, data: { priorityLevelId: (await db.priorityLevel.findFirstOrThrow({ where: { name: "Alert" } })).id } });
  await upload("levels2.csv", csv(HEAD, ...rows(two, 1, "delivered", 2), ...rows(alert, 5, "delivered", 1)), { courier: "STEADFAST" });
  assert.deepEqual([await level(two), await level(alert)], ["Special", "Alert"]);

  const c = await byPhone(three);
  for (const expected of ["Special", "Priority"]) {
    const o = await addOrder(db, key, vendorId, { customerId: c.id, amount: 100 });
    assert.notEqual(await level(three), expected === "Priority" ? "Priority" : "Regular");
    await decideOrder(db, vendorId, o.id, "DELIVERED");
    assert.equal(await level(three), expected);
  }
  await decideOrder(db, vendorId, (await byPhone(three)).orders.at(-1)!.id, "RETURNED");
  assert.equal(await level(three), "Special");

  // Each change is on the timeline, once; the bulk and the single recount write the same.
  const entries = async (phone: string) => (await byPhone(phone)).followUps.filter((f) => f.outcome === "LEVEL").sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((f) => [f.levelFrom, f.levelTo, f.levelOrders]);
  assert.deepEqual(await entries(three), [["Regular", "Special", 3], ["Special", "Priority", 5], ["Priority", "Special", 4]]);
  assert.deepEqual([await entries(two), await entries(five), await entries(alert)], [[["Regular", "Special", 3]], [["Regular", "Priority", 5]], []]);
});

test("Pathao: known parcels by status, webhook for new ones, tokens renewed", { skip }, async () => {
  const brand = { db, key, vendorId, byOwner: false };
  const today = new Date().toISOString().slice(0, 10);
  await upload("pathao.csv", csv("Consignment ID,Recipient Name,Recipient Phone,Collectable Amount,Order Status,Created Date", `PT-1,Path Buyer,01711888001,650,In_Transit,${today}`, `PT-8,Path Buyer,01711888001,300,In_Transit,${today}`), { courier: "PATHAO" });
  pathao.orders = { "PT-1": { order_status: "Paid_Return" }, "PT-2": { order_status: "Pending", merchant_order_id: "WEB-9" }, "PT-3": { order_status: "Pending" } };
  const form = (apiToken: string) => (n: string) => ({ apiToken, refreshToken: "r1", webhookSecret: "hook" })[n] ?? "";
  const saved = async () => {
    const c = await db.courierConnection.findFirstOrThrow({ where: { kind: "PATHAO" } });
    return { ...c, keys: JSON.parse(key.decrypt(c.credentialsEnc)) as Record<string, string> };
  };
  await assert.rejects(() => connectCourier(brand, "PATHAO", form("bad")), /did not accept/);
  await assert.rejects(() => connectCourier(brand, "PATHAO", form("no-orders")), /tick View orders/);
  assert.deepEqual(pathao.renewals, [], "a test must not use up the refresh token");
  await connectCourier(brand, "PATHAO", form("Bearer t1"));
  await work();
  const c = await byPhone("01711888001");
  // PT-8 is unknown to Pathao and stays open.
  assert.deepEqual([c.returnedOrders, c.paidReturnOrders, c.pendingOrders], [1, 1, 1]);
  assert.equal(c.orders.find((o) => o.consignmentId === "PT-8")!.courierStatus, "not found");
  assert.equal((await saved()).apiVersion, 2);

  const agentOrder = await addOrder(db, key, vendorId, { customerId: c.id, amount: 999, reference: "WEB-9" });
  const secret = key.decrypt((await saved()).webhookSecretEnc);
  assert.equal((await receiveCourierWebhook(vendorId, "x".repeat(32), { event: "order.created", consignment_id: "PT-2" })).status, 404);
  const reply = await receiveCourierWebhook(vendorId, secret, { event: "webhook_integration" });
  assert.deepEqual(reply, { status: 202, headers: { "X-Pathao-Merchant-Webhook-Integration-Secret": "hook" } });
  for (const id of ["PT-2", "PT-3"]) await receiveCourierWebhook(vendorId, secret, { event: "order.created", consignment_id: id });
  // The token has run out: a new pair is bought once and saved.
  pathao.token = "t2";
  await requestSync(brand, "PATHAO");
  await work();
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: agentOrder.id } })).consignmentId, "PT-2");
  assert.deepEqual((await db.courierInbox.findMany()).map((i) => i.externalId), ["PT-3"]);
  assert.deepEqual(pathao.renewals, ["r1"]);
  const now = await saved();
  assert.deepEqual([now.keys.apiToken, now.keys.refreshToken, now.keys.webhookSecret, now.lastError], ["t2", "r2", "hook", null]);

  // A refresh token that no longer works: the brand is told what to do.
  pathao.token = "t3";
  pathao.refresh = "other";
  await requestSync(brand, "PATHAO");
  await work();
  assert.match((await saved()).lastError!, /Create a new key/);
});

test("Pathao: more parcels than fit in one request", { skip }, async () => {
  const brand = { db, key, vendorId, byOwner: false };
  const today = new Date().toISOString().slice(0, 10);
  const ids = Array.from({ length: 1100 }, (_, i) => `PB-${i}`);
  await upload("many.csv", csv("Consignment ID,Recipient Name,Recipient Phone,Collectable Amount,Order Status,Created Date", ...ids.map((id) => `${id},Many Buyer,01711888002,100,In_Transit,${today}`)), { courier: "PATHAO" });
  pathao.orders = Object.fromEntries(ids.map((id) => [id, { order_status: "Delivered" }]));
  pathao.requests = [];
  await connectCourier(brand, "PATHAO", (n) => (n === "apiToken" ? pathao.token : ""));
  await work();
  assert.equal((await byPhone("01711888002")).deliveredOrders, 1100);
  assert.ok(pathao.requests.length >= 3 && Math.max(...pathao.requests) === 1000, String(pathao.requests));
});

test("Pathao: a brand still on the old API keeps syncing and is told to move", { skip }, async () => {
  const brand = { db, key, vendorId, byOwner: false };
  await upload("old.csv", csv("Consignment ID,Recipient Name,Recipient Phone,Collectable Amount,Order Status,Created Date", `PO-1,Old Buyer,01711888003,650,In_Transit,${new Date().toISOString().slice(0, 10)}`), { courier: "PATHAO" });
  await db.order.deleteMany({ where: { consignmentId: { startsWith: "PT-" } } });
  pathao.orders = { "PO-1": { order_status: "Delivered" } };
  const old = { clientId: "client-1", clientSecret: "good", username: "a@b.co", password: "p" };
  await db.courierConnection.updateMany({ where: { kind: "PATHAO" }, data: { apiVersion: 1, credentialsEnc: key.encrypt(JSON.stringify(old)) } });
  const notice = async () => courierPageData(await courierOverview(adminDb(), vendorId)).couriers.find((c) => c.kind === "PATHAO")!.connection!.outdated;
  for (let i = 0; i < 2; i++) {
    await requestSync(brand, "PATHAO");
    await work();
  }
  assert.equal((await byPhone("01711888003")).deliveredOrders, 1);
  assert.equal(pathao.signIns, 1, "the sign-in is reused");
  assert.match((await notice())!, /30 June 2027/);
  // The owner can move the brand to a V2 key.
  await connectCourier({ ...brand, db: adminDb(), byOwner: true }, "PATHAO", (n) => (n === "apiToken" ? pathao.token : ""));
  await work();
  assert.equal(await notice(), null);
});

test("RedX: a new parcel through the webhook, then its result", { skip }, async () => {
  const brand = { db, key, vendorId, byOwner: false };
  await connectCourier(brand, "REDX", () => "Bearer rx");
  const secret = key.decrypt((await db.courierConnection.findFirstOrThrow({ where: { kind: "REDX" } })).webhookSecretEnc);
  const info = { tracking_id: "21X", customer_name: "Red Buyer", customer_phone: "01711999001", customer_address: "Pabna", cash_collection_amount: "450", merchant_invoice_id: "", status: "ready-for-delivery", created_at: new Date().toISOString() };
  redx.parcels = { "21X": info };
  await receiveCourierWebhook(vendorId, secret, { tracking_number: "21X", status: "ready-for-delivery" });
  await work();
  assert.equal((await byPhone("01711999001")).pendingOrders, 1);
  redx.parcels = { "21X": { ...info, status: "returned" } };
  await receiveCourierWebhook(vendorId, secret, { tracking_number: "21X", status: "returned" });
  await requestSync(brand, "REDX");
  await work();
  const c = await byPhone("01711999001");
  assert.deepEqual([c.pendingOrders, c.returnedOrders, c.tasks.map((t) => t.reason)], [0, 1, ["ASK_WHY"]]);
  assert.equal(await db.courierInbox.count({ where: { kind: "REDX" } }), 0);
});
