import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { SignupForm } from "@/components/signup-form";
import { signUp } from "./actions";

export const metadata: Metadata = { title: "Start free trial" };

export default function SignupPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex justify-center p-4 py-12">
        <div className="flex w-full max-w-[520px] flex-col gap-5 rounded-2xl border border-line bg-white p-8">
          <div>
            <h1 className="text-2xl font-bold">Start your free trial</h1>
            <p className="mt-1 text-body">Set up your brand in a minute. You&apos;ll be the brand admin and can add agents later.</p>
          </div>
          <SignupForm action={signUp} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
