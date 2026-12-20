import type { Metadata } from "next";
import Link from "next/link";
import { AuthBackdrop } from "@followy/ui";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

export default function SignupThanksPage() {
  return (
    <AuthBackdrop>
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-4 py-10">
        <Link href="/" aria-label="Followy home" className="no-underline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/followy-on-dark.svg" alt="Followy" className="h-9 w-auto" />
        </Link>
        <div className="flex w-full max-w-[520px] flex-col gap-4 rounded-2xl border border-white/40 bg-white/50 p-8 text-center shadow-[0_30px_80px_rgba(0,0,0,.5)]">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-teal-soft text-2xl text-teal-dark" aria-hidden="true">✓</div>
          <h1 className="font-display m-0 text-2xl font-bold">Thank you for signing up!</h1>
          <p className="m-0 text-base text-body">
            Your account is waiting for approval. Our team will review it and let you know as soon as it&apos;s approved. Your free trial starts on the day of approval.
          </p>
          <p className="m-0 text-sm text-muted">You can log in with your email and password any time to check the status.</p>
          <a href={`${process.env.NEXT_PUBLIC_VENDOR_URL}/login`} className="mx-auto rounded-xl bg-teal px-6 py-3 font-semibold text-white no-underline hover:text-white">Go to log in</a>
        </div>
      </main>
    </AuthBackdrop>
  );
}
