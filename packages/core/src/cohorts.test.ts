import assert from "node:assert/strict";
import { test } from "node:test";
import { customerCohorts } from "./cohorts.ts";

const now = new Date("2026-04-10T06:00:00Z");
const buy = (customerId: string, at: string) => ({ customerId, orderedAt: new Date(at) });

test("customers are grouped by first purchase month and counted once per later month", () => {
  const r = customerCohorts([
    // Out of order on purpose; two purchases in March count once.
    buy("a", "2026-03-20T06:00:00Z"), buy("a", "2026-01-05T06:00:00Z"), buy("a", "2026-03-02T06:00:00Z"),
    buy("b", "2026-01-09T06:00:00Z"), buy("b", "2026-02-09T06:00:00Z"), buy("b", "2026-04-02T06:00:00Z"),
    buy("c", "2026-02-01T06:00:00Z"),
    // Two orders on the first day: bought twice, but not a return in a later month.
    buy("d", "2026-02-03T06:00:00Z"), buy("d", "2026-02-03T09:00:00Z"),
  ], { now });
  assert.deepEqual(r.cohorts.map((c) => [c.month.toISOString().slice(0, 7), c.size, c.cells.map((x) => x.returned)]), [["2026-02", 2, [0, 0]], ["2026-01", 2, [1, 1, 1]]]);
  assert.deepEqual(r.cohorts[1]!.cells.map((x) => x.soFar), [false, false, true]);
  // Month 1 is finished for both cohorts (1 of 4), month 2 only for January (1 of 2).
  assert.deepEqual(r.average, [{ share: 0.25, returned: 1, size: 4 }, { share: 0.5, returned: 1, size: 2 }]);
  assert.deepEqual([r.buyers, r.repeatBuyers, r.daysToSecond], [4, 3, 31]);
  assert.deepEqual(r.frequency.map((f) => [f.from, f.customers]), [[1, 1], [2, 1], [3, 2]]);
});

test("frequent buyers are grouped into ranges", () => {
  const times = (id: string, n: number) => Array.from({ length: n }, () => buy(id, "2026-03-01T06:00:00Z"));
  const r = customerCohorts([...times("a", 10), ...times("b", 11), ...times("c", 50), ...times("d", 51)], { now });
  assert.deepEqual(r.frequency.filter((f) => f.customers).map((f) => [f.from, f.to, f.customers]), [[10, 10, 1], [11, 20, 1], [21, 50, 1], [51, Infinity, 1]]);
});

test("months follow Dhaka time, and old cohorts are left out of the list only", () => {
  const r = customerCohorts([buy("a", "2026-01-31T19:00:00Z"), buy("old", "2024-05-05T06:00:00Z"), buy("old", "2024-06-05T06:00:00Z")], { now });
  assert.deepEqual(r.cohorts.map((c) => c.month.toISOString().slice(0, 7)), ["2026-02"]);
  assert.equal(r.average[0]!.returned, 1);
  assert.deepEqual(customerCohorts([], { now }), { cohorts: [], average: [], buyers: 0, frequency: [], repeatBuyers: 0, daysToSecond: null });
});
