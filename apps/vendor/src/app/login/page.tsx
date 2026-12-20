import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-2xl border border-line bg-white p-8">
        <div>
          <p className="text-xl font-extrabold text-teal">followy</p>
          <h1 className="mt-3 text-2xl font-bold">Log in to your brand</h1>
          <p className="mt-1 text-slate-600">For brand admins and agents.</p>
        </div>
        {welcome && <p role="status" className="rounded-lg bg-teal-soft px-4 py-3 font-medium text-teal-dark">Your account is ready. Log in to start.</p>}
        <LoginForm action={signIn} />
        <p className="text-center text-slate-600">
          New to Followy? <a className="font-semibold text-teal" href={`${process.env.NEXT_PUBLIC_WEB_URL}/signup`}>Start a free trial</a>
        </p>
      </div>
    </div>
  );
}
