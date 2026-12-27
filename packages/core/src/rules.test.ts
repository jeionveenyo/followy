import assert from "node:assert/strict";
import { test } from "node:test";
import { deliveryRating, levelAfterRecount, suggestPriority } from "./rules.ts";

test("delivery rating thresholds", () => {
  assert.equal(deliveryRating(0, 0), "NEW");
  assert.equal(deliveryRating(1, 0), "NEW");
  assert.equal(deliveryRating(8, 2), "AWESOME");
  assert.equal(deliveryRating(5, 5), "AVERAGE");
  assert.equal(deliveryRating(1, 3), "ALERT");
});

test("Priority Level follows the number of delivered orders", () => {
  const level = (n: number) => levelAfterRecount("Regular", 0, n) ?? "Regular";
  assert.deepEqual([1, 2, 3, 4, 5, 50].map(level), ["Regular", "Regular", "Special", "Special", "Priority", "Priority"]);
  assert.equal(levelAfterRecount(null, 0, 3), "Special");
  assert.equal(levelAfterRecount("Special", 4, 5), "Priority");
  // An order turned out to be returned: the earned level goes with it.
  assert.equal(levelAfterRecount("Priority", 5, 4), "Special");
  assert.equal(levelAfterRecount("Special", 3, 2), "Regular");
  // Given by hand: stays until more is earned. Alert, Fake and own levels are never touched.
  assert.equal(levelAfterRecount("Priority", 1, 2), null);
  for (const byHand of ["Alert", "Fake", "Wholesale"]) assert.equal(levelAfterRecount(byHand, 4, 9), null);
  assert.equal(suggestPriority({ delivered: 3, returned: 0, cancelled: 0 }), "Special");
});
