import assert from "node:assert/strict";
import { test } from "node:test";
import * as XLSX from "@e965/xlsx";
import { numbersMatch } from "./claude.ts";
import { historyText, factsOf, totalsOf, type HistoryOrder } from "./history.ts";
import { CourierFileError, guessMapping, maskedSample, readSheets, Skips, toParcels, type Sheet } from "./sheet.ts";
import { courierKindOf, readStatus } from "./status.ts";
import { dateOrder, readAmount, readDate, readPhone, readPlace } from "./values.ts";

const bytes = (s: string) => new TextEncoder().encode(s);
const read = (name: string, b: Uint8Array, opts = {}) => {
  const sheet = readSheets(name, b)[0]!;
  const skips = new Skips();
  return { sheet, skips, parcels: toParcels(sheet, guessMapping(sheet, name), opts, skips) };
};

test("status words of the three couriers", () => {
  const cases: Array<[string, Parameters<typeof readStatus>[1], string | null, boolean?]> = [
    ["delivered", "STEADFAST", "DELIVERED"], ["partial_delivered", "STEADFAST", "DELIVERED"], ["cancelled", "STEADFAST", "RETURNED"],
    ["delivered_approval_pending", "STEADFAST", "PENDING"], ["in_review", "STEADFAST", "PENDING"], ["hold", "STEADFAST", "PENDING"], ["unknown", "STEADFAST", null],
    ["Paid Return", "PATHAO", "RETURNED", true], ["Paid_Return", "PATHAO", "RETURNED", true], ["Pickup_Cancelled", "PATHAO", "CANCELLED"], ["Partial_Delivery", "PATHAO", "DELIVERED"], ["Return", "PATHAO", "RETURNED"],
    ["In_Transit", "PATHAO", "PENDING"], ["Delivery_Failed", "PATHAO", "PENDING"], ["Assigned_for_Delivery", "PATHAO", "PENDING"], ["ready-for-delivery", "REDX", "PENDING"], ["agent-returning", "REDX", "RETURNED"], ["agent-hold", "REDX", "PENDING"], ["delivery-in-progress", "REDX", "PENDING"],
    ["Undelivered", null, "PENDING"], ["", null, null], ["Successfully Delivered", null, "DELIVERED"], ["Out for Delivery", null, "PENDING"],
  ];
  for (const [word, kind, status, paid] of cases) {
    const r = readStatus(word, kind);
    assert.equal(r?.status ?? null, status, `${kind} ${word}`);
    if (r) assert.equal(r.paidReturn, paid ?? false, word);
  }
  assert.equal(courierKindOf("SteadFast Courier Ltd."), "STEADFAST");
  assert.equal(courierKindOf("Sundarban"), null);
});

test("phones, amounts, dates and places", () => {
  assert.equal(readPhone("+880 1711-000111"), "01711000111");
  assert.equal(readPhone(1711000111), "01711000111");
  assert.equal(readPhone("০১৭১১০০০১১১"), "01711000111");
  assert.equal(readPhone("01711000111 / 01811000222"), "01711000111");
  assert.equal(readPhone("12345"), null);
  assert.equal(readAmount("৳1,250.00"), 1250);
  assert.equal(readAmount("-"), null);
  // No zone = Bangladesh time.
  assert.equal(readDate("03/04/2026")?.toISOString(), "2026-04-02T18:00:00.000Z");
  assert.equal(readDate("2026-04-03 14:30")?.toISOString(), "2026-04-03T08:30:00.000Z");
  assert.equal(readDate("Apr 3, 2026 2:30 PM")?.toISOString(), "2026-04-03T08:30:00.000Z");
  assert.equal(readDate("31/02/2026"), null);
  assert.equal(dateOrder(["04/03/2026", "04/25/2026"]), "MDY");
  assert.deepEqual(readPlace("", "House 4, Dhaka Road, Khulna"), { district: "Khulna", division: "Khulna" });
  assert.deepEqual(readPlace("Cox's Bazar", ""), { district: "Cox's Bazar", division: "Chattogram" });
  assert.deepEqual(readPlace("Comilla", ""), { district: "Cumilla", division: "Chattogram" });
});

test("a CSV with a title row, footer and bad rows", () => {
  const { parcels, skips } = read("steadfast-export.csv", bytes([
    "Steadfast Courier Limited - Consignments,,,,,,,",
    "Consignment ID,Invoice,Recipient Name,Recipient Phone,Recipient Address,COD Amount,Delivery Status,Created At",
    '101,A-1,Karim,01711000111,"12 Road, Mirpur, Dhaka","1,250",delivered,2026-03-01 10:00:00',
    "102,A-2,Rahima,1811000222,Agrabad Chittagong,900,cancelled,2026-03-02 10:00:00",
    "103,A-3,No phone,,Sylhet,900,delivered,2026-03-02",
    "104,A-4,Odd,01711000333,Sylhet,900,teleported,2026-03-02",
    "Total,,,,,3950,,",
  ].join("\n")));
  assert.equal(parcels.length, 2);
  assert.deepEqual([parcels[0]!.phone, parcels[0]!.order!.amount, parcels[0]!.order!.status, parcels[0]!.order!.kind, parcels[0]!.line], ["01711000111", 1250, "DELIVERED", "STEADFAST", 3]);
  assert.equal(parcels[1]!.order!.status, "RETURNED");
  assert.equal(parcels[1]!.district, "Chattogram");
  const reasons = skips.list().map((s) => s.reason);
  assert.ok(reasons.includes('Status "teleported" isn\'t known'), reasons.join());
  assert.ok(reasons.includes("No phone number"));
});

test("Excel files: real dates, number phones, and HTML saved as .xls", () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["Order Consignment ID", "Merchant Order ID", "Recipient Name", "Recipient Phone", "Collectable Amount", "Collected Amount", "Order Status", "Order Created At"],
    ["DA-1", "55", "Karim", 1711000111, 1500, 60, "Paid Return", new Date(Date.UTC(2026, 3, 3, 14, 30))],
  ], { cellDates: true, UTC: true } as XLSX.AOA2SheetOpts), "Orders");
  const xlsx = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
  const p = read("pathao.xlsx", xlsx).parcels[0]!;
  assert.deepEqual([p.phone, p.order!.consignmentId, p.order!.amount, p.order!.status, p.order!.paidReturn], ["01711000111", "DA-1", 1500, "RETURNED", true]);
  assert.equal(p.order!.bookedAt?.toISOString(), "2026-04-03T08:30:00.000Z");

  const html = read("redx.xls", bytes("<html><table><tr><th>Tracking ID</th><th>Customer Name</th><th>Customer Phone</th><th>Cash Collection Amount</th><th>Status</th><th>Created Date</th></tr><tr><td>21A</td><td>Karim</td><td>01711000111</td><td>700</td><td>delivered</td><td>03/04/2026</td></tr></table></html>")).parcels[0]!;
  assert.deepEqual([html.phone, html.order!.trackingCode, html.order!.kind, html.order!.bookedAt?.toISOString()], ["01711000111", "21A", "REDX", "2026-04-02T18:00:00.000Z"]);
});

test("files that can't be used say why", () => {
  assert.throws(() => read("a.csv", bytes("Name,Phone,COD\nKarim,01711000111,500")), /no status column/);
  assert.equal(read("a.csv", bytes("Name,Phone,COD\nKarim,01711000111,500"), { assumeStatus: "RETURNED" }).parcels[0]!.order!.status, "RETURNED");
  assert.throws(() => read("a.csv", bytes("Name,Status\nKarim,delivered")), CourierFileError);
  assert.equal(read("a.csv", bytes("Name,Phone\nKarim,01711000111")).parcels[0]!.order, null);
});

test("Claude never gets names, phones, addresses, IDs or products", () => {
  const rows: Sheet["rows"] = [["Name", "Number", "Where", "Item", "State of parcel", "Code"]];
  for (let i = 0; i < 40; i++) rows.push([`Karim Uddin ${i % 3 ? "A" : "B"}`, `017110001${10 + i}`, "Holding 5, Mirpur returned road", "Red saree", i % 2 ? "delivered" : "returned", `DA${i}X`]);
  const sent = JSON.stringify(maskedSample({ name: "x", rows }, 0));
  for (const secret of ["Karim", "01711", "Mirpur", "DA1X", "DA2X"]) assert.ok(!sent.includes(secret), `${secret} in ${sent}`);
  assert.ok(sent.includes("delivered"));
});

const order = (status: HistoryOrder["status"], amount: number, date: string, more: Partial<HistoryOrder> = {}): HistoryOrder => ({ status, amount, collectedAmount: null, paidReturn: false, orderedAt: new Date(date), courier: "Pathao", ...more });

test("the calculated history and the number check", () => {
  const t = totalsOf([
    order("RETURNED", 900, "2026-05-01", { paidReturn: true }), order("DELIVERED", 1500, "2026-04-01", { collectedAmount: 1200 }),
    order("DELIVERED", 1000, "2026-03-01", { courier: "RedX" }), order("CANCELLED", 500, "2026-02-01"),
  ]);
  const { history, nextCall } = historyText(t);
  assert.equal(history, "4 parcels from 1 Feb 2026 to 1 May 2026: 2 delivered, 1 returned (1 with the delivery charge paid), 1 cancelled. Delivery rate 67%. Delivered amount ৳2,200, ৳1,100 per parcel on average. Returned parcels were worth ৳900. Pathao: 1 of 2 delivered; RedX: 1 of 1 delivered.");
  assert.equal(nextCall, "Ask why the last parcel came back before offering something new.");
  const facts = factsOf(t);
  assert.ok(numbersMatch("Took 2 of 4 parcels worth ৳2,200 (67%).", facts));
  assert.ok(!numbersMatch("Took 3 parcels worth ৳2,300.", facts));
});
