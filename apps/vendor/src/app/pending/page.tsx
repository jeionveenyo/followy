import { redirect } from "next/navigation";
import { AuthBackdrop, FollowyLogo } from "@followy/ui";
import { loadContext } from "@/lib/session";
import { signOut } from "../(panel)/actions";

export const metadata = { title: "Account under review" };

/** A brand that signed up on the website waits here until the Followy owner approves it. */
export default async function PendingPage() {
  const { vendor, user } = await loadContext();
  if (vendor.status !== "PENDING") redirect("/");
  return (
    <AuthBackdrop>
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <div className="flex w-full max-w-[480px] flex-col gap-3 rounded-2xl border border-white/40 bg-white/50 p-8 text-center shadow-[0_30px_80px_rgba(0,0,0,.5)]">
        <div className="mx-auto"><FollowyLogo height={34} /></div>
        <div className="mx-auto rounded-full bg-amber-soft px-3 py-1 text-sm font-semibold text-amber-text">Under review</div>
        <h1 className="m-0 text-2xl font-bold">Thank you, {user.name.split(" ")[0]}!</h1>
        <p className="m-0 text-body">
          We&apos;ve received the sign-up for <strong className="text-ink">{vendor.name}</strong>. Our team is reviewing it and will let you know once your account is approved.
          Your free trial starts on the day of approval.
        </p>
        <p className="m-0 text-sm text-muted">You can log in again any time to check. This page changes to your dashboard as soon as you&apos;re approved.</p>
        <form action={signOut}><button className="mt-2 cursor-pointer rounded-[10px] border border-field bg-white px-4 py-2.5 font-semibold">Log out</button></form>
      </div>
    </div>
    </AuthBackdrop>
  );
}
