import Link from "next/link";
import { Chip, EmptyState, PageHeader, TableBox, num, relative, shortDate, taka } from "@followy/ui";
import { AddVendorButton } from "@/components/add-vendor";
import { BILLING_TONE_STYLE, loadConsole } from "@/lib/vendors";

export const metadata = { title: "Vendors" };

const FILTERS = [
  { key: "", label: "All" },
  { key: "pending", label: "Waiting for approval" },
  { key: "trial", label: "Free trial" },
  { key: "paid", label: "Paid" },
  { key: "unpaid", label: "Unpaid" },
  { key: "review", label: "Under review" },
  { key: "suspended", label: "Suspended" },
];

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const { f = "", q = "" } = await searchParams;
  const { rows, settings } = await loadConsole();
  const query = q.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (query && !`${r.name} ${r.contactEmail}`.toLowerCase().includes(query)) return false;
    if (!f) return true;
    if (f === "unpaid") return r.billing.tone === "due" || r.billing.tone === "overdue";
    return r.billing.tone === f;
  });

  return (
    <>
      <PageHeader title="Vendors" subtitle={`${rows.length} brands use Followy.`} actions={<AddVendorButton trialDays={settings.trialDays} vendorUrl={process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001"} />} />
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((x) => (
          <Link key={x.key} href={x.key ? `/vendors?f=${x.key}` : "/vendors"} className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold no-underline ${f === x.key ? "border-ink bg-ink text-sand" : "border-line bg-white text-ink"}`}>{x.label}</Link>
        ))}
        <form className="ml-auto"><input name="q" defaultValue={q} placeholder="Search brand or email" className="rounded-lg border border-field bg-white p-2 text-sm" />{f && <input type="hidden" name="f" value={f} />}</form>
      </div>
      {shown.length === 0 ? <EmptyState>No vendors match.</EmptyState> : (
        <TableBox minWidth={980}>
          <thead><tr><th>Brand</th><th>Customers</th><th>Agents</th><th>Monthly fee</th><th>Billing</th><th>Unpaid</th><th>Since</th><th>Last active</th></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <th scope="row"><Link href={`/vendors/${r.id}`} className="font-semibold text-ink">{r.name}</Link><div className="text-xs font-normal text-muted">{r.contactEmail}</div></th>
                <td>{num(r.customerCount)}</td>
                <td>{r.agentCount}</td>
                <td>{taka(r.monthlyFee)}</td>
                <td><Chip style={BILLING_TONE_STYLE[r.billing.tone]}>{r.billing.label}</Chip>{r.billing.tone === "trial" && r.trialEndsAt && <div className="text-xs text-muted">until {shortDate(r.trialEndsAt)}</div>}</td>
                <td>{r.openTotal ? taka(r.openTotal) : "–"}</td>
                <td>{shortDate(r.activatedAt)}</td>
                <td>{r.lastActiveAt ? relative(r.lastActiveAt) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </TableBox>
      )}
    </>
  );
}
