import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, billingState, periodStarts } from "./billing.ts";
import { detectMood, shortSummary } from "./ai.ts";
import { nextFollowUpAfterUpdate } from "./rules.ts";

test("monthly billing keeps the same day, clamped to month end", () => {
  assert.equal(addMonths(new Date("2026-01-31T10:00:00Z"), 1).toISOString(), "2026-02-28T10:00:00.000Z");
  assert.equal(addMonths(new Date("2026-12-08T10:00:00Z"), 1).toISOString(), "2027-01-08T10:00:00.000Z");
});

test("activated on the 1st: free until the 8th, then one invoice a month", () => {
  const trialEnds = new Date("2026-12-08T04:00:00Z");
  assert.equal(periodStarts(trialEnds, new Date("2026-12-07T00:00:00Z")).length, 0);
  assert.equal(periodStarts(trialEnds, new Date("2026-12-08T05:00:00Z")).length, 1);
  assert.equal(periodStarts(trialEnds, new Date("2027-02-09T00:00:00Z")).length, 3);
});

test("billing label", () => {
  const due = { id: "i1", status: "DUE" as const, dueAt: new Date(), total: 1000 };
  assert.equal(billingState({ status: "TRIAL", trialEndsAt: new Date(Date.now() + 1e8) }, [], []).tone, "trial");
  assert.equal(billingState({ status: "ACTIVE", trialEndsAt: null }, [due], []).tone, "due");
  assert.equal(billingState({ status: "ACTIVE", trialEndsAt: null }, [due], [{ invoiceId: "i1", status: "SUBMITTED" }]).tone, "review");
  assert.equal(billingState({ status: "ACTIVE", trialEndsAt: null }, [{ ...due, status: "PAID" }], []).tone, "paid");
  assert.equal(billingState({ status: "SUSPENDED", trialEndsAt: null }, [due], []).tone, "suspended");
  assert.equal(billingState({ status: "ON_HOLD", trialEndsAt: null }, [due], []).tone, "hold");
  assert.equal(billingState({ status: "REJECTED", trialEndsAt: null }, [], []).tone, "rejected");
});

test("mood from Bangla and English notes", () => {
  assert.equal(detectMood("Customer was happy, thanks for the quick delivery"), "HAPPY");
  assert.equal(detectMood("পণ্যটা খুব ভালো লেগেছে, ধন্যবাদ"), "HAPPY");
  assert.equal(detectMood("ডেলিভারি দেরি হয়েছে, খুব সমস্যা"), "UPSET");
  assert.equal(detectMood("this is a scam, worst service"), "ANGRY");
  assert.ok(shortSummary("a. ".repeat(200)).length <= 241);
});

test("next follow-up after an update", () => {
  assert.equal(nextFollowUpAfterUpdate({ decided: ["RETURNED"], addedOrders: 1, outcome: "TALKED" })?.reason, "ASK_WHY");
  assert.equal(nextFollowUpAfterUpdate({ decided: [], addedOrders: 1, outcome: "TALKED" })?.reason, "DELIVERY_CHECK");
  assert.equal(nextFollowUpAfterUpdate({ decided: ["DELIVERED"], addedOrders: 0, outcome: "TALKED" })?.reason, "FEEDBACK");
  assert.equal(nextFollowUpAfterUpdate({ decided: [], addedOrders: 0, outcome: "NO_ANSWER" })?.reason, "RETRY");
  assert.equal(nextFollowUpAfterUpdate({ decided: [], addedOrders: 0, outcome: "TALKED" }), null);
});
