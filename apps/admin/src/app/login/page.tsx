import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { LoginForm } from "@/components/login-form";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthCard title="Owner console" subtitle="Vendors, counts and billing. No customer data is shown here.">
      <LoginForm action={signIn} />
      <p className="-mt-2 text-right text-sm"><a className="font-semibold text-teal" href="/forgot">Forgot password?</a></p>
    </AuthCard>
  );
}
