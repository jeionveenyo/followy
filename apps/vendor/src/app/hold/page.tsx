import { redirect } from "next/navigation";
import { ClosedNotice } from "@/components/closed-notice";
import { loadContext } from "@/lib/session";
import { signOut } from "../(panel)/actions";

export const metadata = { title: "Account on hold" };

/** Everyone at a brand the Followy owner put on hold lands here. */
export default async function HoldPage() {
  const { vendor } = await loadContext();
  if (vendor.status !== "ON_HOLD") redirect("/");
  return (
    <ClosedNotice badge="On hold" title="Your account is on hold" signOut={signOut}>
      <strong className="text-ink">{vendor.name}</strong> can&apos;t use Followy right now. Your data is safe, and everything comes back when the hold is lifted. Please contact Followy to find out more.
    </ClosedNotice>
  );
}
