import type { Metadata } from "next";
import { checkPasswordLink } from "@followy/auth";
import { AuthCard } from "@/components/auth-card";
import { ResetForm } from "@/components/password-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** Opened from a forgot-password or new-agent email. */
export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const who = await checkPasswordLink(token);
  if (!who) {
    return (
      <AuthCard title="Link expired" subtitle="This password link has expired or was already used.">
        <a href="/forgot" className="font-semibold text-teal">Send me a new link</a>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Choose a new password" subtitle={`Followy login for ${who.email}.`}>
      <ResetForm token={token} />
    </AuthCard>
  );
}
