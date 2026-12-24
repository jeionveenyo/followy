import { getSettings, metaStatus } from "@followy/core";
import { adminDb } from "@followy/db";
import { PageHeader } from "@followy/ui";
import { MetaSettings } from "@/components/meta-settings";
import { EmailSettings, PasswordForm, SettingsForm } from "@/components/settings-forms";
import { gmailCallbackUrl } from "@/lib/gmail-connect";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string }> }) {
  const owner = await requireOwner();
  const { gmail } = await searchParams;
  const s = await getSettings(adminDb());
  const mail = await adminDb().mailSettings.findUnique({ where: { id: 1 } });
  const meta = await metaStatus(adminDb());
  return (
    <>
      <PageHeader title="Settings" subtitle="Pricing, trial, payment rules, the bank account shown to vendors, email sending and Meta ads." />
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
      <MetaSettings m={{ ...meta, datasetId: meta.datasetId ?? process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "" }} />
      <PasswordForm />
    </>
  );
}
