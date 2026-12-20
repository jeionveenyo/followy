import type { Metadata } from "next";
import { checkOwnerSetupToken } from "@followy/auth";
import { AuthCard } from "@/components/auth-card";
import { SetupForm } from "@/components/setup-form";

export const metadata: Metadata = { title: "Set your password", robots: { index: false } };

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const email = await checkOwnerSetupToken(token);
  if (!email) {
    return (
      <AuthCard title="Link expired" subtitle="This password link has expired or was already used. Ask for a new one.">
        <a href="/login" className="font-semibold text-teal">Go to log in</a>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Set your password" subtitle={`Owner console login for ${email}. Only you will know this password.`}>
      <SetupForm token={token} />
    </AuthCard>
  );
}
