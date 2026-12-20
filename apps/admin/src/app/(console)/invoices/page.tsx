import { EmptyState, PageHeader } from "@followy/ui";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Invoices" subtitle="Monthly bills for every vendor." />
      <EmptyState>This page is coming in a later step.</EmptyState>
    </>
  );
}
