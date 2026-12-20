import assert from "node:assert/strict";
import { test } from "node:test";
import { deliveryRating } from "./rules.ts";

test("delivery rating thresholds", () => {
  assert.equal(deliveryRating(0, 0), "NEW");
  assert.equal(deliveryRating(1, 0), "NEW");
  assert.equal(deliveryRating(8, 2), "AWESOME");
  assert.equal(deliveryRating(5, 5), "AVERAGE");
  assert.equal(deliveryRating(1, 3), "ALERT");
});
