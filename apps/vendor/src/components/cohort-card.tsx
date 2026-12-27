/** Reports, buying again: how often customers buy, which month's customers come back to buy, as a graph and a month-by-month grid. */
import Link from "next/link";
import type { CohortReport } from "@followy/core";
import { Card, CardTitle, ColumnChart, TableBox, monthYear, num } from "@followy/ui";

/** Teal, light to dark. The grid is coloured relative to its own highest share. */
const STEPS = [
  { bg: "#E3F3EF", fg: "#13212E" }, { bg: "#B9E0D8", fg: "#13212E" }, { bg: "#86C9BC", fg: "#13212E" }, { bg: "#3A9E8D", fg: "#13212E" }, { bg: "#0A5F52", fg: "#FFFFFF" },
];
const NONE = { bg: "#FFFFFF", fg: "#64748B" };

/** "0.4%", "12%": small shares keep one decimal. */
const percent = (share: number) => (share > 0 && share < 0.1 ? `${(share * 100).toFixed(1).replace(/\.0$/, "")}%` : `${Math.round(share * 100)}%`);

export function CohortCard({ report: r, show, hrefFor }: { report: CohortReport; show: number; hrefFor: (show: number) => string }) {
  const months = Math.max(0, ...r.cohorts.map((c) => c.cells.length));
  const top = Math.max(0, ...r.cohorts.flatMap((c) => c.cells.map((x) => x.share)));
  const color = (share: number) => (share <= 0 ? NONE : STEPS[Math.min(STEPS.length - 1, Math.ceil((share / top) * STEPS.length) - 1)]!);

  return (
    <Card id="cohorts" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Customer cohorts</CardTitle>
          <p className="m-0 mt-1 text-[13px] text-body">Customers grouped by the month of their first delivered order, and how many bought again later. All time, not only the days picked above.</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="First purchase months to show">
          {[12, 24].map((n) => (
            <Link key={n} href={hrefFor(n)} scroll={false} aria-current={n === show ? "true" : undefined} className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap no-underline ${n === show ? "border-ink bg-ink text-sand" : "border-line bg-white text-ink"}`}>{n} months</Link>
          ))}
        </div>
      </div>

      {r.buyers === 0 ? <p className="m-0 text-muted">This fills in once customers have delivered orders.</p> : (
        <>
          <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3">
            <Fact label="Bought more than once" value={percent(r.repeatBuyers / r.buyers)} hint={`${num(r.repeatBuyers)} of ${num(r.buyers)} customers`} />
            <Fact label="Usual time to the second purchase" value={r.daysToSecond === null ? "–" : `${num(r.daysToSecond)} ${r.daysToSecond === 1 ? "day" : "days"}`} hint="Half came back sooner" />
          </dl>

          {r.average.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="m-0 text-sm font-bold">Customers who bought again, by month after the first purchase</h3>
              <div className="overflow-x-auto"><div style={{ minWidth: r.average.length * 52 }}>
                <ColumnChart height={180} rows={r.average.map((a, i) => ({ label: `Month ${i + 1}`, value: a.share, display: percent(a.share) }))} />
              </div></div>
            </div>
          )}

          {r.cohorts.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-sm font-bold">Month by month</h3>
                {top > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-muted"><span>Fewer came back</span><span className="flex gap-0.5" aria-hidden="true">{STEPS.map((s) => <span key={s.bg} className="size-3.5 rounded-[3px]" style={{ background: s.bg }} />)}</span><span>More</span></div>
                )}
              </div>
              <TableBox minWidth={190 + months * 68} className="max-h-none!">
                <thead>
                  <tr>
                    <th scope="col">First purchase</th><th scope="col">Customers</th>
                    {Array.from({ length: months }, (_, i) => <th key={i} scope="col" style={{ textAlign: "center" }}>Month {i + 1}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {r.cohorts.map((c) => (
                    <tr key={c.month.getTime()}>
                      <th scope="row" className="whitespace-nowrap">{monthYear(c.month)}</th>
                      <td className="tabular-nums">{num(c.size)}</td>
                      {Array.from({ length: months }, (_, i) => {
                        const x = c.cells[i];
                        if (!x) return <td key={i} />;
                        const s = color(x.share);
                        return (
                          <td key={i} style={{ padding: 1 }} title={`${num(x.returned)} of ${num(c.size)} customers from ${monthYear(c.month)} bought again in month ${i + 1}${x.soFar ? " (this month so far)" : ""}`}>
                            <div className="rounded-[5px] px-1 py-1 text-center tabular-nums" style={{ background: s.bg, color: s.fg }}>
                              <div className="text-[13px] font-semibold">{percent(x.share)}{x.soFar && "*"}</div>
                              <div className="text-[11px]">{num(x.returned)}</div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </TableBox>
              <p className="m-0 text-xs text-muted">Small number: how many customers. * This month isn&apos;t over yet, so it is left out of the graph above.</p>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint: string }) {
  return <div><dt className="text-[13px] text-body">{label}</dt><dd className="m-0 text-2xl font-bold">{value}</dd><dd className="m-0 text-xs text-muted">{hint}</dd></div>;
}

/** Reports: a pillar for each number of purchases, as high as the number of customers. */
export function FrequencyCard({ report: r, totalCustomers }: { report: CohortReport; totalCustomers: number }) {
  const none = totalCustomers - r.buyers;
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <CardTitle>How many times customers bought</CardTitle>
        <p className="m-0 mt-1 text-[13px] text-body">Number of customers by how many delivered orders they have. All time.</p>
      </div>
      {r.buyers === 0 ? <p className="m-0 text-muted">This fills in once customers have delivered orders.</p> : (
        <div className="overflow-x-auto"><div style={{ minWidth: r.frequency.length * 64 }}>
          <ColumnChart height={240} rows={r.frequency.map((f) => ({ label: f.to === Infinity ? `${f.from}+ times` : f.from !== f.to ? `${f.from}–${f.to} times` : f.from === 1 ? "1 time" : `${f.from} times`, value: f.customers }))} />
        </div></div>
      )}
      {none > 0 && <p className="m-0 text-xs text-muted">{num(none)} more {none === 1 ? "customer has" : "customers have"} no delivered order yet (returned, cancelled or still on the way).</p>}
    </Card>
  );
}
