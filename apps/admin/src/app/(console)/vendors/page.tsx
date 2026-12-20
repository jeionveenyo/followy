import { EmptyState, PageHeader } from "@followy/ui";
import { listVendorsWithUsage } from "@/lib/vendors";
import { VendorTable } from "@/components/vendor-table";

export const metadata = { title: "Vendors" };

export default async function VendorsPage() {
  const vendors = await listVendorsWithUsage();
  return (
    <>
      <PageHeader title="Vendors" subtitle={`${vendors.length} brands use Followy`} />
      {vendors.length === 0 ? <EmptyState>No vendors yet.</EmptyState> : <VendorTable vendors={vendors} />}
    </>
  );
}
