import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink p-4">
      <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-2xl bg-white p-8">
        <div>
          <p className="text-xl font-extrabold text-teal">followy <span className="text-sm font-semibold text-muted">owner</span></p>
          <h1 className="mt-3 text-2xl font-bold">Owner console</h1>
          <p className="mt-1 text-slate-600">Vendors, counts and billing. No customer data is shown here.</p>
        </div>
        <LoginForm action={signIn} />
      </div>
    </div>
  );
}
