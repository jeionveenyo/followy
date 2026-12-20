import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

const FEATURES = [
  { title: "Today's call list", text: "One button shows who to call, SMS or email today. Assign them to agents in bulk." },
  { title: "Every order, every courier", text: "Delivered, returned, cancelled and Pathao / RedX / Steadfast records on each customer." },
  { title: "Voice notes to summaries", text: "Talk in Bangla or English. Followy writes a short summary, reads the mood and suggests the next call." },
  { title: "Timers that turn red", text: "Delivery checks, feedback calls and birthdays are scheduled for you, and turn red when due." },
  { title: "One phone, one customer", text: "Same phone or email never creates a second ID. History always stays together." },
  { title: "Works on any phone", text: "Agents log calls from their mobile browser. No app to install." },
];

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="bg-ink text-white">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-20">
            <h1 className="max-w-[820px] text-4xl leading-tight font-extrabold md:text-5xl">Bring your customers back. Again and again.</h1>
            <p className="max-w-[640px] text-lg text-[#CBD5E1]">Followy is the repeat-customer CRM for Bangladeshi e-commerce brands. Know who to call today, log every call, and turn one-time buyers into regulars.</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className="rounded-lg bg-teal px-6 py-3.5 text-base font-semibold">Start 14-day free trial</Link>
              <a href="#pricing" className="rounded-lg border border-white/30 px-6 py-3.5 text-base font-semibold">See pricing</a>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-16">
          <h2 className="max-w-[640px] text-3xl font-bold">Everything you need to bring customers back</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-line bg-white p-6">
                <h3 className="text-lg font-bold">{f.title}</h3>
                <p className="mt-2 text-slate-600">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-5 py-14">
            <h2 className="text-3xl font-bold">Your customers stay yours</h2>
            <p className="max-w-[820px] text-lg text-slate-600">Each brand&apos;s customer data is encrypted with its own key and walled off in the database. Not even Followy&apos;s owner can see your customers, only how many you have, for billing.</p>
          </div>
        </section>

        <section id="pricing" className="mx-auto flex max-w-[1200px] flex-col items-start gap-6 px-5 py-16">
          <h2 className="text-3xl font-bold">One simple plan</h2>
          <div className="w-full max-w-[540px] rounded-2xl border-2 border-teal bg-white p-8">
            <p className="text-4xl font-extrabold">৳1,000<span className="text-base font-medium text-muted"> / month</span></p>
            <p className="mt-1 text-lg">+ ৳200 per agent per month</p>
            <ul className="mt-5 flex flex-col gap-2 text-slate-700">
              <li>✓ Every feature included</li>
              <li>✓ Unlimited customers</li>
              <li>✓ Pay with bKash, Nagad or card</li>
              <li>✓ 14-day free trial, no card needed</li>
            </ul>
            <Link href="/signup" className="mt-6 inline-flex rounded-lg bg-teal px-6 py-3.5 font-semibold text-white">Start free trial</Link>
          </div>
        </section>
      </main>
      <footer className="border-t border-line py-8 text-center text-muted">© {new Date().getFullYear()} Followy · followy.cc</footer>
    </>
  );
}
