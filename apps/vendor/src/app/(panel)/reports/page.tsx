import { EmptyState, PageHeader } from "@followy/ui";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  await adminContext();
  return (
    <>
      <PageHeader title="Reports" subtitle="Repeat rate, returns by courier and agent performance." />
      <EmptyState>This page is coming in a later step.</EmptyState>
    </>
  );
}
