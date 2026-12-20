import type { Metadata } from "next";
import Link from "next/link";
import { AuthBackdrop } from "@followy/ui";
import { SignupForm } from "@/components/signup-form";
import { signUp } from "./actions";

export const metadata: Metadata = { title: "Start free trial" };

export default function SignupPage() {
  return (
    <AuthBackdrop>
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-4 py-10">
        <Link href="/" aria-label="Followy home" className="no-underline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/followy-on-dark.svg" alt="Followy" className="h-9 w-auto" />
        </Link>
        <div className="flex w-full max-w-[520px] flex-col gap-5 rounded-2xl border border-white/40 bg-white/50 p-8 shadow-[0_30px_80px_rgba(0,0,0,.5)]">
          <div>
            <h1 className="text-2xl font-bold">Start your free trial</h1>
            <p className="mt-1 text-body">Set up your brand in a minute. You&apos;ll be the brand admin and can add agents later.</p>
          </div>
          <SignupForm action={signUp} />
        </div>
        <p className="text-sm text-[#AEBAB8]">Already have an account? <a href={`${process.env.NEXT_PUBLIC_VENDOR_URL}/login`} className="font-semibold text-[#8EE0CF]">Log in</a></p>
      </main>
    </AuthBackdrop>
  );
}
