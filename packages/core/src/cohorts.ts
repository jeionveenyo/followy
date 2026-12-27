/**
 * Who buys again. Purchase frequency: how many customers bought once, twice and
 * so on. Customer cohorts: customers grouped by the month of their first delivered
 * order, and how many of each group bought again in the months after it.
 * Only delivered orders count as a purchase. Months are Dhaka months.
 */
const DHAKA = 6 * 3_600_000;
const DAY = 86_400_000;

/** Months since year 0, so two of them can be subtracted. */
const monthOf = (d: Date) => { const l = new Date(d.getTime() + DHAKA); return l.getUTCFullYear() * 12 + l.getUTCMonth(); };
const dayOf = (d: Date) => Math.floor((d.getTime() + DHAKA) / DAY);
/** An instant in the middle of that month, for formatting. */
const midMonth = (m: number) => new Date(Date.UTC(Math.floor(m / 12), m % 12, 15));

/** One to ten each get a pillar; more than that is rare, so it is grouped. */
const TIMES = [...Array.from({ length: 10 }, (_, i) => [i + 1, i + 1] as const), [11, 20], [21, 50], [51, Infinity]] as const;

export type CohortCell = { returned: number; share: number; /** The month isn't over yet. */ soFar: boolean };
export type Cohort = { month: Date; size: number; /** Index 0 = one month after the first purchase. */ cells: CohortCell[] };
export type CohortReport = {
  /** Newest first. Months in which nobody bought for the first time are left out. */
  cohorts: Cohort[];
  /** For each month after the first purchase: the share over all cohorts that have finished that month. */
  average: Array<{ share: number; returned: number; size: number }>;
  buyers: number;
  /** How many customers bought exactly 1, 2, 3 ... times, then in ranges. Ends at the last one with customers. */
  frequency: Array<{ from: number; to: number; customers: number }>;
  /** Customers with two or more delivered orders. */
  repeatBuyers: number;
  /** Median days from the first purchase to the next one on another day. */
  daysToSecond: number | null;
};

export function customerCohorts(purchases: Array<{ customerId: string; orderedAt: Date }>, options: { cohorts?: number; months?: number; now?: Date } = {}): CohortReport {
  const { cohorts: show = 12, months = 12, now = new Date() } = options;
  const thisMonth = monthOf(now);
  const customers = new Map<string, { orders: number; months: Set<number>; first: number; second: number }>();
  for (const { customerId, orderedAt } of purchases) {
    const month = monthOf(orderedAt);
    const day = dayOf(orderedAt);
    const c = customers.get(customerId);
    if (!c) { customers.set(customerId, { orders: 1, months: new Set([month]), first: day, second: Infinity }); continue; }
    c.orders++;
    c.months.add(month);
    if (day < c.first) { c.second = c.first; c.first = day; }
    else if (day > c.first && day < c.second) c.second = day;
  }

  const groups = new Map<number, { size: number; returned: number[] }>();
  const gaps: number[] = [];
  const frequency = TIMES.map(([from, to]) => ({ from, to, customers: 0 }));
  let repeatBuyers = 0;
  for (const c of customers.values()) {
    frequency.find((f) => c.orders <= f.to)!.customers++;
    if (c.orders > 1) repeatBuyers++;
    const start = Math.min(...c.months);
    let g = groups.get(start);
    if (!g) groups.set(start, (g = { size: 0, returned: Array<number>(months).fill(0) }));
    g.size++;
    for (const m of c.months) if (m > start && m - start <= months) g.returned[m - start - 1]!++;
    if (c.second !== Infinity) gaps.push(c.second - c.first);
  }

  const average = Array.from({ length: months }, (_, i) => {
    let returned = 0, size = 0;
    for (const [start, g] of groups) if (start + i + 1 < thisMonth) { returned += g.returned[i]!; size += g.size; }
    return { share: size ? returned / size : 0, returned, size };
  });
  while (average.length && !average.at(-1)!.size) average.pop();

  while (frequency.length && !frequency.at(-1)!.customers) frequency.pop();

  gaps.sort((a, b) => a - b);
  return {
    cohorts: [...groups].filter(([start]) => start <= thisMonth && start > thisMonth - show).sort((a, b) => b[0] - a[0]).map(([start, g]) => ({
      month: midMonth(start), size: g.size,
      cells: g.returned.slice(0, thisMonth - start).map((returned, i) => ({ returned, share: returned / g.size, soFar: start + i + 1 === thisMonth })),
    })),
    average, buyers: customers.size, frequency, repeatBuyers,
    daysToSecond: gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)]! : null,
  };
}
