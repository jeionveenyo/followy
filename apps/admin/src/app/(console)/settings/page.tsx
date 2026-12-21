import { getSettings } from "@followy/core";
import { adminDb } from "@followy/db";
import { PageHeader } from "@followy/ui";
import { EmailSettings, PasswordForm, SettingsForm } from "@/components/settings-forms";
import { gmailCallbackUrl } from "@/lib/gmail-connect";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string }> }) {
  const owner = await requireOwner();
  const { gmail } = await searchParams;
  const s = await getSettings(adminDb());
  const mail = await adminDb().mailSettings.findUnique({ where: { id: 1 } });
  return (
    <>
      <PageHeader title="Settings" subtitle="Pricing, trial, payment rules, the bank account shown to vendors, and email sending." />
      <SettingsForm s={s} />
      <EmailSettings
        m={{
          clientId: mail?.gmailClientId ?? null,
          hasSecret: !!mail?.gmailClientSecretEnc,
          gmailEmail: mail?.gmailEmail ?? null,
          connectedAt: mail?.connectedAt?.toISOString() ?? null,
          fromName: mail?.fromName ?? "Followy",
          smtpUser: process.env.SMTP_PASS ? (process.env.SMTP_USER ?? null) : null,
          redirectUri: gmailCallbackUrl(),
          ownerEmail: owner.email,
          result: gmail ?? null,
        }}
      />
      <PasswordForm />
    </>
  );
}
