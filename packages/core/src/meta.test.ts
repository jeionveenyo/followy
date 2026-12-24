import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { metaPayload } from "./meta.ts";

const lead = { eventId: "browser-1", fbc: "fb.1.1.abc", fbp: "fb.1.1.2", clientIp: "203.0.113.5", userAgent: "UA" };
const contact = { contactEmail: "Shop@Example.com ", contactPhone: "01712345678" };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const eventTime = new Date("2026-12-24T08:00:00Z");

test("signup event shares the browser pixel's event ID", () => {
  const p = metaPayload({ id: "e1", stage: "SIGNUP", eventTime }, lead, contact);
  assert.equal(p.event_name, "CompleteRegistration");
  assert.equal(p.event_id, "browser-1");
  assert.equal(p.action_source, "website");
  assert.equal(p.user_data.client_user_agent, "UA");
  assert.deepEqual(p.user_data.em, [sha("shop@example.com")]);
  assert.deepEqual(p.user_data.ph, [sha("8801712345678")]);
});

test("a declined signup is reported as a CRM event", () => {
  const p = metaPayload({ id: "e3", stage: "DISQUALIFIED", eventTime }, lead, contact);
  assert.equal(p.event_name, "DisqualifiedLead");
  assert.equal(p.event_id, "e3");
  assert.equal(p.action_source, "system_generated");
});

test("CRM stages are marked as CRM events and leave out IP and browser", () => {
  const p = metaPayload({ id: "e2", stage: "QUALIFIED", eventTime }, lead, { ...contact, contactPhone: null });
  assert.equal(p.event_name, "QualifiedLead");
  assert.equal(p.event_id, "e2");
  assert.equal(p.action_source, "system_generated");
  assert.deepEqual("custom_data" in p && p.custom_data, { event_source: "crm", lead_event_source: "Followy" });
  assert.equal(p.user_data.fbc, "fb.1.1.abc");
  assert.ok(!("client_ip_address" in p.user_data) && !("ph" in p.user_data));
});
