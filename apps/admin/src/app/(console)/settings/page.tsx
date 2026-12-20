import { getSettings } from "@followy/core";
import { adminDb } from "@followy/db";
import { PageHeader } from "@followy/ui";
import { PasswordForm, SettingsForm } from "@/components/settings-forms";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireOwner();
  const s = await getSettings(adminDb());
  return (
    <>
      <PageHeader title="Settings" subtitle="Pricing, trial, payment rules and the bank account shown to vendors." />
      <SettingsForm s={s} />
      <PasswordForm />
    </>
  );
}
