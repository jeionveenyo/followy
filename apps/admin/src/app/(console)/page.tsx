import { EmptyState, PageHeader, StatTile, taka } from "@followy/ui";
import { listVendorsWithUsage } from "@/lib/vendors";
import { VendorTable } from "@/components/vendor-table";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const vendors = await listVendorsWithUsage();
  const paying = vendors.filter((v) => v.status === "ACTIVE");
  const sum = (f: (v: (typeof vendors)[number]) => number, list = vendors) => list.reduce((s, v) => s + f(v), 0);

  return (
    <>
      <PageHeader title="Overview" subtitle="Your vendors and income. Customer details stay private to each vendor." />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatTile label="Vendors" value={vendors.length} hint={`${paying.length} paying · ${vendors.filter((v) => v.status === "TRIAL").length} on trial`} />
        <StatTile label="Monthly income (paying)" value={taka(sum((v) => v.monthlyFee, paying))} />
        <StatTile label="Agents across vendors" value={sum((v) => v.agentCount)} />
        <StatTile label="Customers across vendors" value={sum((v) => v.customerCount).toLocaleString("en-IN")} hint="Count only" />
      </div>
      {vendors.length === 0 ? <EmptyState>No vendors yet.</EmptyState> : <VendorTable vendors={vendors.slice(0, 10)} />}
    </>
  );
}
