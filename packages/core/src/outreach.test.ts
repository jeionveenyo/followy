import assert from "node:assert/strict";
import { test } from "node:test";
import { contactLinks } from "./contact-links.ts";

test("contact links use the full Bangladesh number", () => {
  assert.deepEqual(contactLinks("01711234567"), { CALL: "tel:+8801711234567", WHATSAPP: "https://wa.me/8801711234567", SMS: "sms:+8801711234567" });
});

test("no links without a valid mobile number", () => {
  for (const bad of [null, undefined, "", "029876543", "+8801711234567", "01711234567?x=1"]) assert.equal(contactLinks(bad), null);
});
