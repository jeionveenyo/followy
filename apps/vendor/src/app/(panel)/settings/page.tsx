import { EmptyState, PageHeader } from "@followy/ui";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await adminContext();
  return (
    <>
      <PageHeader title="Settings" subtitle="Business profile, Priority Levels, couriers, import/export and privacy." />
      <EmptyState>This page is coming in a later step.</EmptyState>
    </>
  );
}
