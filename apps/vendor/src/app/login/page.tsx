import type { Metadata } from "next";
import { AuthBackdrop, FollowyLogo, TAGLINE } from "@followy/ui";
import { LoginForm } from "@/components/login-form";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  return (
    <AuthBackdrop>
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="flex w-full max-w-[420px] flex-col gap-5 auth-glass rounded-2xl p-8 shadow-[0_30px_80px_rgba(0,0,0,.5)]">
        <div>
          <FollowyLogo height={34} />
          <p className="mt-1.5 text-xs font-semibold tracking-wide text-teal-dark">{TAGLINE}</p>
          <h1 className="mt-5 text-2xl font-bold">Log in to your brand</h1>
          <p className="mt-1 text-body">For brand admins and agents.</p>
        </div>
        {welcome && <p role="status" className="rounded-lg bg-teal-soft px-4 py-3 font-medium text-teal-dark">Your account is ready. Log in to start.</p>}
        <LoginForm action={signIn} />
        <p className="-mt-2 text-right text-sm"><a className="font-semibold text-teal" href="/forgot">Forgot password?</a></p>
        <p className="text-center text-body">
          New to Followy? <a className="font-semibold text-teal" href={`${process.env.NEXT_PUBLIC_WEB_URL}/signup`}>Start a free trial</a>
        </p>
      </div>
    </div>
    </AuthBackdrop>
  );
}
