"use client";
/** Customers page body (UI canvas): filters, Today's call list, table, bulk assign, popups. */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import type { Channel } from "@followy/db";
import { Chip, buttonClass, cn, daysAgo, dueLabel, num, PageTable, shortDate, timeOnly } from "@followy/ui";
import type { CustomerRow } from "@/lib/data/customers";
import { AssignModal, type AgentOpt } from "./assign-modal";
import { CHANNEL, DIVISIONS, MOOD, RATING, levelStyle } from "./labels";
import { ImportModal } from "./import-modal";
import { NewCustomerModal } from "./new-customer-modal";
import { Toast } from "./toast";
import { UpdateModal, type CourierOpt, type Level } from "./update-modal";

type Props = {
  rows: CustomerRow[];
  total: number;
  totalAll: number;
  page: number;
  pages: number;
  todayCount: number;
  pool: Record<Channel, number>;
  /** Total-orders numbers that exist, smallest first. */
  orderCounts: number[];
  levels: Array<Level & { isDefault: boolean }>;
  couriers: CourierOpt[];
  agents: AgentOpt[];
  canAssign: boolean;
  canExport: boolean;
  isAdmin: boolean;
  vendorName: string;
  filters: { q: string; today: boolean; priority: string; rate: string; seg: string; orders: string; division: string };
};

const labelCls = "flex flex-col gap-1 text-xs font-semibold text-body";
const fieldCls = "rounded-lg border border-field bg-white p-2.5 text-sm text-ink";

export function CustomersView(p: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [navigating, startNav] = useTransition();
  const [q, setQ] = useState(p.filters.q);
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState("");
  const [updating, setUpdating] = useState<CustomerRow | null>(null);
  const [assign, setAssign] = useState<"pool" | "selected" | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const now = new Date();
  // Keep the chosen number in the list even if no customer has it any more.
  const orderOptions = p.filters.orders ? [...new Set([...p.orderCounts, Number(p.filters.orders)])].sort((a, b) => a - b) : p.orderCounts;

  function setParam(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "" || v === "all") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page");
    startNav(() => router.push(`${pathname}?${next.toString()}`));
    setSel({});
  }

  const selIds = Object.keys(sel).filter((k) => sel[k]);
  const allSel = p.rows.length > 0 && p.rows.every((r) => sel[r.id]);
  const done = (message: string) => {
    setToast(message);
    setUpdating(null);
    setAssign(null);
    setAdding(false);
    setImporting(false);
    setSel({});
    router.refresh();
  };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-2xl font-bold">{p.filters.today ? "Today's call list" : "Customers"}</h1>
          <p className="mt-1 text-body">
            {p.filters.today
              ? "Overdue first, then orders waiting for a decision, then AI picks. Press Update after each contact."
              : `Every customer of ${p.vendorName}, with their full order record.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setParam({ today: p.filters.today ? null : "1" })}
            aria-pressed={p.filters.today}
            className={cn("flex cursor-pointer items-center gap-2 rounded-[10px] border-0 px-4 py-[11px] font-bold", p.filters.today ? "bg-ink text-white" : "bg-coral text-ink")}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
            {p.filters.today ? "Show all customers" : `Today's call list (${p.todayCount})`}
          </button>
          {p.isAdmin && (
            <button type="button" onClick={() => setImporting(true)} className={buttonClass("secondary")}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></svg>
              Bulk import
            </button>
          )}
          <button type="button" onClick={() => setAdding(true)} className={buttonClass("primary")}>+ New customer</button>
        </div>
      </header>

      <Toast message={toast} onClose={() => setToast("")} />

      <section aria-label="Customer list" className="flex min-w-0 flex-col gap-3.5 rounded-xl border border-line bg-white p-4 min-[720px]:p-5">
        <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
          <form role="search" onSubmit={(e) => { e.preventDefault(); setParam({ q }); }} className={labelCls}>
            <label htmlFor="cust-q">Search</label>
            <input id="cust-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q !== p.filters.q && setParam({ q })} placeholder="Name, phone, email or ID" className={fieldCls} />
          </form>
          <label className={labelCls}>Priority Level
            <select value={p.filters.priority || "all"} onChange={(e) => setParam({ priority: e.target.value })} className={fieldCls}>
              <option value="all">All</option>
              {p.levels.map((l) => <option key={l.id} value={l.id}>{l.name} customer</option>)}
            </select>
          </label>
          <label className={labelCls}>Delivery rating
            <select value={p.filters.rate || "all"} onChange={(e) => setParam({ rate: e.target.value })} className={fieldCls}>
              <option value="all">All</option><option value="awesome">Awesome (80%+ delivered)</option><option value="average">Average (50–79%)</option><option value="alert">Alert (below 50%)</option><option value="new">New (not enough orders)</option>
            </select>
          </label>
          <label className={labelCls}>Orders and purchases
            <select value={p.filters.seg || "all"} onChange={(e) => setParam({ seg: e.target.value })} className={fieldCls}>
              <option value="all">Any</option><option value="pending">Has pending orders</option><option value="m1">Bought within 1 month</option><option value="m2">Last bought 1–2 months ago</option><option value="m3">Last bought 2+ months ago</option><option value="once">Bought only once</option><option value="regular">Buys regularly</option><option value="slipping">Slipping away (60+ days)</option><option value="lost">Lost (120+ days)</option><option value="risk">High returns (risky)</option><option value="nofu">No follow-up in 30+ days</option>
            </select>
          </label>
          <label className={labelCls}>Total orders
            <select value={p.filters.orders || "all"} onChange={(e) => setParam({ orders: e.target.value })} className={fieldCls}>
              <option value="all">Any number</option>
              {orderOptions.map((n) => <option key={n} value={n}>{num(n)} {n === 1 ? "order" : "orders"}</option>)}
            </select>
          </label>
          <label className={labelCls}>Division
            <select value={p.filters.division || "all"} onChange={(e) => setParam({ division: e.target.value })} className={fieldCls}>
              <option value="all">All divisions</option>
              {DIVISIONS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-body">{navigating ? "Loading…" : `Showing ${p.rows.length} of ${num(p.total)}${p.total !== p.totalAll ? ` matching (${num(p.totalAll)} customers in all)` : " customers"}`}</span>
          <div className="flex flex-wrap gap-2">
            {p.filters.today && p.canAssign && <button type="button" onClick={() => setAssign("pool")} className={buttonClass("soft", "sm")}>Assign list to an agent</button>}
            {p.canAssign && selIds.length > 0 && <button type="button" onClick={() => setAssign("selected")} className={buttonClass("primary", "sm")}>Assign {selIds.length} selected</button>}
            {p.canExport && <a href="/export/customers" className={buttonClass("secondary", "sm")}>Export</a>}
          </div>
        </div>

        {p.rows.length === 0 ? (
          <p className="m-0 rounded-[10px] border border-dashed border-line p-8 text-center text-muted">
            {p.filters.today ? "No one to contact today. Nice work." : "No customers match these filters."}
          </p>
        ) : (
          <PageTable
            minWidth={2020}
            footer={p.pages > 1 && (
              <nav aria-label="Pages" className="flex items-center gap-3">
                {p.page > 1 && <Link href={`?${withPage(params, p.page - 1)}`} className="font-semibold">← Previous</Link>}
                <span className="text-muted">Page {p.page} of {p.pages}</span>
                {p.page < p.pages && <Link href={`?${withPage(params, p.page + 1)}`} className="font-semibold">Next →</Link>}
              </nav>
            )}
            head={(
              <tr>
                <th scope="col" style={{ width: "3%" }}>{p.canAssign && <input type="checkbox" aria-label="Select all" checked={allSel} onChange={() => setSel(Object.fromEntries(p.rows.map((r) => [r.id, !allSel])))} className="size-[18px] accent-teal" />}</th>
                <th scope="col" style={{ width: "5%" }}>ID</th>
                <th scope="col" style={{ width: "10%" }}>Customer</th>
                <th scope="col" style={{ width: "8%" }}>Division / District</th>
                <th scope="col" style={{ width: "6%" }}>Priority Level</th>
                <th scope="col" style={{ width: "7%" }}>Delivery rating</th>
                <th scope="col" style={{ width: "9%" }}>Courier record (delivered / sent)</th>
                <th scope="col" style={{ width: "4%" }}>Total orders</th>
                <th scope="col" style={{ width: "6%" }}>Pending decision</th>
                <th scope="col" style={{ width: "7%" }}>Delivered / Returned / Cancelled</th>
                <th scope="col" style={{ width: "6%" }}>Ordered amount</th>
                <th scope="col" style={{ width: "6%" }}>Delivered amount</th>
                <th scope="col" style={{ width: "6%" }}>Customer since</th>
                <th scope="col" style={{ width: "6%" }}>Onboarded to Followy</th>
                <th scope="col" style={{ width: "6%" }}>Last purchase</th>
                <th scope="col" style={{ width: "7%" }}>Last follow-up</th>
                <th scope="col" style={{ width: "12%" }}>Next follow-up</th>
              </tr>
            )}
          >
            <tbody>
              {p.rows.map((c) => {
                const rt = RATING[c.rating]!;
                const decided = c.delivered + c.returned;
                const fu = followUpCell(c, now);
                return (
                  <tr key={c.id}>
                    <td>{p.canAssign && <input type="checkbox" aria-label={`Select ${c.name}`} checked={!!sel[c.id]} onChange={() => setSel({ ...sel, [c.id]: !sel[c.id] })} className="size-[18px] accent-teal" />}</td>
                    <td className="text-body tabular-nums">{c.label}</td>
                    <th scope="row"><Link href={`/customers/${c.id}`} className="text-ink">{c.name}</Link><div className="text-xs font-normal text-muted">{c.contact}</div></th>
                    <td>{c.division ?? "—"}<div className="text-xs text-muted">{c.district}</div></td>
                    <td><Chip style={levelStyle(c.level)}>{c.level?.name ?? "—"}</Chip></td>
                    <td>
                      <Chip style={rt.style} className="font-bold">{rt.label}</Chip>
                      <div className="mt-px text-[11px] text-muted">{c.rating === "NEW" ? (decided ? `${c.delivered}/${decided} delivered` : "No deliveries yet") : `${Math.round((c.delivered / decided) * 100)}% delivered`}</div>
                    </td>
                    <td className="text-xs leading-[1.3] tabular-nums">
                      {c.couriers.length === 0 ? <span className="text-body">No deliveries yet</span> : c.couriers.map((k) => {
                        const r = k.delivered / k.sent;
                        return <div key={k.name} className="flex justify-between gap-2"><span className="text-body">{k.name}</span><strong style={{ color: r >= 0.8 ? "#0A5F52" : r >= 0.5 ? "#7A5410" : "#B4382A" }}>{k.delivered}/{k.sent}</strong></div>;
                      })}
                    </td>
                    <td className="font-semibold tabular-nums">{num(c.total)}</td>
                    <td><Chip className="font-bold tabular-nums" style={c.pending ? { bg: "#FCEBC2", fg: "#7A5410" } : { bg: "transparent", fg: "#94A3B8" }}>{num(c.pending)}</Chip></td>
                    <td className="tabular-nums"><span className="font-bold text-teal">{c.delivered}</span> / <span className="font-bold text-[#8A5F0D]">{c.returned}</span> / <span className="font-bold text-[#B4382A]">{c.cancelled}</span></td>
                    <td className="tabular-nums">৳{num(c.orderedAmount)}</td>
                    <td className="font-semibold tabular-nums">৳{num(c.deliveredAmount)}</td>
                    <td className="whitespace-nowrap text-body">{shortDate(new Date(c.since))}</td>
                    <td className="whitespace-nowrap text-body">{shortDate(new Date(c.onboardedAt))}<div className="text-xs text-muted">{timeOnly(new Date(c.onboardedAt))}</div></td>
                    <td>{daysAgo(c.lastPurchaseAt ? new Date(c.lastPurchaseAt) : null, now)}</td>
                    <td>
                      {c.lastFollowUpAt ? daysAgo(new Date(c.lastFollowUpAt), now) : "Never"}
                      {c.lastMood && <div className="text-xs" style={{ color: MOOD[c.lastMood].color }}>Mood: {MOOD[c.lastMood].label}</div>}
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-lg px-2 py-[3px] text-xs font-semibold whitespace-nowrap" style={{ background: fu.style.bg, color: fu.style.fg }}>{fu.label}</span>
                        <button type="button" onClick={() => setUpdating(c)} className="cursor-pointer rounded-lg border border-ink bg-white px-2.5 py-[3px] text-xs font-bold text-ink">Update</button>
                      </div>
                      <div className="mt-px text-[11px] text-muted">{fu.note}{c.assignedTo && p.isAdmin ? ` · ${c.assignedTo}` : ""}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </PageTable>
        )}
      </section>

      {updating && (
        <UpdateModal
          customer={{ id: updating.id, name: updating.name, contact: updating.contact, label: updating.label, levelId: updating.level?.id ?? null }}
          levels={p.levels}
          couriers={p.couriers}
          onClose={() => setUpdating(null)}
          onSaved={done}
        />
      )}
      {assign === "pool" && <AssignModal mode="pool" pool={p.pool} agents={p.agents} onClose={() => setAssign(null)} onDone={done} />}
      {assign === "selected" && <AssignModal mode="selected" ids={selIds} agents={p.agents} onClose={() => setAssign(null)} onDone={done} />}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={done} />}
      {adding && <NewCustomerModal levels={p.levels} onClose={() => setAdding(false)} onSaved={(m) => done(m)} />}
    </>
  );
}

function withPage(params: URLSearchParams, page: number) {
  const n = new URLSearchParams(params.toString());
  n.set("page", String(page));
  return n.toString();
}

function followUpCell(c: CustomerRow, now: Date) {
  const grey = { bg: "#F1ECE3", fg: "#334155" };
  if (c.nextFollowUpAt) {
    const d = dueLabel(new Date(c.nextFollowUpAt), now);
    return { label: d.label, style: d.due ? { bg: "#FF6B5B", fg: "#13212E" } : grey, note: c.nextNote ?? "" };
  }
  if (c.todayReason === "decision") return { label: "Order decision needed", style: { bg: "#FCEBC2", fg: "#7A5410" }, note: `Pending for ${c.oldestPendingDays} days` };
  if (c.todayReason === "assigned") return { label: `Assigned: ${CHANNEL[c.channel].label}`, style: CHANNEL[c.channel].style, note: "Assigned for today" };
  if (c.todayReason === "ai") return { label: CHANNEL[c.channel].suggested, style: CHANNEL[c.channel].style, note: "AI pick for today" };
  return { label: "—", style: { bg: "transparent", fg: "#94A3B8" }, note: "No follow-up set" };
}
