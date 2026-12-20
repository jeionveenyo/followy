import { FollowyLogo } from "@followy/ui";
import { loadContext } from "@/lib/session";
import { signOut } from "../(panel)/actions";

export const metadata = { title: "Account paused" };

/** Agents of a suspended vendor land here; the brand admin pays on Billing. */
export default async function SuspendedPage() {
  const { vendor } = await loadContext();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <FollowyLogo height={36} />
      <div className="flex w-full max-w-[460px] flex-col gap-3 rounded-2xl border border-line bg-white p-8 text-center">
        <h1 className="m-0 text-2xl font-bold">{vendor.name} is paused</h1>
        <p className="m-0 text-body">The subscription payment is overdue. Ask your brand admin to pay the invoice on the Billing page. Everything comes back as soon as the payment is approved.</p>
        <form action={signOut}><button className="mt-2 cursor-pointer rounded-[10px] border border-field bg-white px-4 py-2.5 font-semibold">Log out</button></form>
      </div>
    </div>
  );
}
