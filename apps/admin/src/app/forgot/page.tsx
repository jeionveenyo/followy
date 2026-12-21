import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { ForgotForm } from "@/components/forgot-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthCard title="Forgot your password?" subtitle="We'll email the owner a link to choose a new password.">
      <ForgotForm />
      <p className="m-0 text-center text-body"><a className="font-semibold text-teal" href="/login">Back to log in</a></p>
    </AuthCard>
  );
}
