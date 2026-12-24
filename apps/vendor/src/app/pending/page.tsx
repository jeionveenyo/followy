import { redirect } from "next/navigation";
import { AuthBackdrop, FollowyLogo, VerifyCodeForm } from "@followy/ui";
import { ClosedNotice } from "@/components/closed-notice";
import { loadContext } from "@/lib/session";
import { signOut } from "../(panel)/actions";
import { confirmMyEmail, resendMyCode } from "./actions";

export const metadata = { title: "Account under review" };

/** A brand that signed up on the website waits here until the Followy owner approves or declines it. */
export default async function PendingPage() {
  const { vendor, user, db } = await loadContext();
  if (vendor.status === "REJECTED") {
    return (
      <ClosedNotice badge="Not approved" title="Your sign-up was not approved" signOut={signOut}>
        We reviewed the sign-up for <strong className="text-ink">{vendor.name}</strong> and could not approve it. If you think this is a mistake, please contact Followy.
      </ClosedNotice>
    );
  }
  if (vendor.status !== "PENDING") redirect("/");
  const me = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { emailVerifiedAt: true } });
  const confirmed = <p role="status" className="m-0 rounded-lg bg-teal-soft px-4 py-3 font-medium text-teal-dark">Email confirmed. Thank you!</p>;
  return (
    <AuthBackdrop>
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <div className="flex w-full max-w-[480px] flex-col gap-3 auth-glass rounded-2xl p-8 text-center shadow-[0_30px_80px_rgba(0,0,0,.5)]">
        <div className="mx-auto"><FollowyLogo height={34} /></div>
        <div className="mx-auto rounded-full bg-amber-soft px-3 py-1 text-sm font-semibold text-amber-text">Under review</div>
        <h1 className="m-0 text-2xl font-bold">Thank you, {user.name.split(" ")[0]}!</h1>
        <p className="m-0 text-body">
          We&apos;ve received the sign-up for <strong className="text-ink">{vendor.name}</strong>. Our team is reviewing it and will let you know once your account is approved.
          Your free trial starts on the day of approval.
        </p>
        {!me.emailVerifiedAt && (
          <div className="mt-2 flex flex-col gap-2 rounded-xl border border-field bg-white/70 p-4 text-left">
            <p className="m-0 font-semibold text-ink">Please confirm your email</p>
            <p className="m-0 text-sm text-body">We emailed a 6-digit code to {user.email}. No email? Use &quot;Send a new code&quot; and check your spam folder.</p>
            <VerifyCodeForm email={user.email} confirm={confirmMyEmail} resend={resendMyCode} done={confirmed} />
          </div>
        )}
        <p className="m-0 text-sm text-muted">You can log in again any time to check. This page changes to your dashboard as soon as you&apos;re approved.</p>
        <form action={signOut}><button className="mt-2 cursor-pointer rounded-[10px] border border-field bg-white px-4 py-2.5 font-semibold">Log out</button></form>
      </div>
    </div>
    </AuthBackdrop>
  );
}
