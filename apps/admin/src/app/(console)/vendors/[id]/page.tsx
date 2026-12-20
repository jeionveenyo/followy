import { notFound } from "next/navigation";
import { Badge, Card, PageHeader, StatTile, shortDate, taka } from "@followy/ui";
import { listVendorsWithUsage } from "@/lib/vendors";
import { setVendorStatus } from "./actions";

export const metadata = { title: "Vendor" };

export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = (await listVendorsWithUsage()).find((x) => x.id === id);
  if (!v) notFound();

  return (
    <>
      <PageHeader title={v.name} subtitle={[v.contactEmail, v.contactPhone].filter(Boolean).join(" · ")} actions={<Badge>{v.status.toLowerCase()}</Badge>} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatTile label="Customers" value={v.customerCount.toLocaleString("en-IN")} hint="Count only" />
        <StatTile label="Agents" value={v.agentCount} />
        <StatTile label="Monthly fee" value={taka(v.monthlyFee)} />
        <StatTile label="Joined" value={shortDate(v.createdAt)} hint={v.trialEndsAt ? `Trial ends ${shortDate(v.trialEndsAt)}` : undefined} />
      </div>
      <Card className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">Account</span>
        {(["ACTIVE", "SUSPENDED"] as const).map((s) => (
          <form key={s} action={setVendorStatus.bind(null, v.id, s)}>
            <button disabled={v.status === s} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 font-semibold disabled:opacity-50">
              {s === "ACTIVE" ? "Activate" : "Suspend"}
            </button>
          </form>
        ))}
      </Card>
      <p className="text-xs text-muted">This vendor&apos;s customers, orders and calls are encrypted with the vendor&apos;s own key and are not visible to you.</p>
    </>
  );
}
