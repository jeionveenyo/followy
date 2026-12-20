import { EmptyState, PageHeader } from "@followy/ui";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Settings" subtitle="Pricing, payment methods and your owner account." />
      <EmptyState>This page is coming in a later step.</EmptyState>
    </>
  );
}
