import Link from "next/link";
import { baseClient } from "@followy/db";
import { PriceCalculator } from "@/components/price-calculator";
import { SiteFooter, SiteHeader } from "@/components/site-header";

export const revalidate = 3600;

const FEATURES = [
  ["One customer, one ID", "IDs come from phone or email. Enter the same number again and the data joins the existing profile."],
  ["Priority Level", "Tag customers as Priority, Special, Regular, Alert or Fake and filter by it."],
  ["Orders and returns", "Total bill, deliveries, returns, cancels, and the date of every purchase."],
  ["Courier records", "Pathao, RedX and Steadfast consignment IDs and delivery dates on each customer."],
  ["Voice to notes", "Record the call in Bangla or English. AI saves a short summary, the mood and what to say next time."],
  ["Timers that turn red", "Set the time the customer asked for. When it comes, the button turns red. Birthdays included."],
  ["Today's call list", "One button shows who to call, SMS or email today, with an Update button on each."],
  ["Bulk assign", "Pick an agent, type a number, and that many customers land on their dashboard."],
  ["Team access control", "Decide what each agent can see, export or delete. Track calls, misses and orders."],
];

const PRIVACY = [
  ["Encrypted with your own key", "Customer records, notes and voice summaries are locked with a key that belongs to your brand."],
  ["No owner access", "Our admin panel shows only how many customers and agents you have, for billing."],
  ["Full access log", "See every sign-in and every export made in your account."],
  ["Leave any time", "Export everything to Excel, or delete it permanently with one request."],
];

async function plan() {
  try {
    const s = await baseClient("vendor").platformSettings.findUnique({ where: { id: 1 } });
    return { base: s?.baseFee ?? 1000, perAgent: s?.perAgentFee ?? 200, trialDays: s?.trialDays ?? 7 };
  } catch {
    return { base: 1000, perAgent: 200, trialDays: 7 };
  }
}

export default async function LandingPage() {
  const { base, perAgent, trialDays } = await plan();
  const FAQ = [
    ["Can Followy see my customers?", "No. Our side only sees how many customers and agents you have, so we can bill you. The records themselves are encrypted for your brand."],
    ["How do I bring in my existing customer list?", "Upload an Excel or CSV file. Matching phone numbers or emails are merged into one customer."],
    ["Does voice recording work in Bangla?", "Yes. Speak in Bangla or English and AI writes a short summary with the customer's mood."],
    ["Can agents see every customer?", "Only if you allow it. By default an agent sees just the customers assigned to them."],
    ["Does it work on a phone?", "Yes. Agents can log calls, record voice and update follow-ups from a mobile browser."],
    ["How do I pay?", `Your first ${trialDays} days are free. After that you get a monthly invoice, pay it by bank transfer and upload the screenshot in Billing.`],
  ];
  return (
    <div className="text-base leading-relaxed text-ink">
      <SiteHeader home />
      <main>
        <section className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-12 px-6 pt-[72px] pb-14">
          <div className="min-w-0 flex-[1_1_440px]">
            <div className="inline-block rounded-full bg-teal-soft px-3 py-1.5 text-sm font-semibold text-teal-dark">Customer retention for e-commerce brands</div>
            <h1 className="font-display mt-[18px] mb-0 text-[38px] leading-[1.1] font-extrabold tracking-[-0.02em] md:text-[54px]">Turn one-time buyers into repeat customers</h1>
            <p className="mt-[18px] mb-0 max-w-[540px] text-[19px] text-[#475569]">Every customer&apos;s orders, returns and courier records in one place. Your team just talks. AI turns Bangla or English speech into short notes and tells you who to call today.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/signup" className="rounded-xl bg-teal px-[22px] py-3.5 font-bold text-white no-underline hover:text-white">Start free trial</Link>
              <a href={`${process.env.NEXT_PUBLIC_VENDOR_URL}/login`} className="rounded-xl border border-[#D9D0C1] bg-white px-[22px] py-3.5 font-semibold text-ink no-underline">Log in to your brand</a>
            </div>
            <p className="mt-3.5 mb-0 text-sm text-muted">No card needed · Works on mobile · Your data stays yours</p>
          </div>
          <div role="img" aria-label="Dashboard preview" className="box-border min-w-0 flex-[1_1_440px] rounded-[18px] bg-ink p-[18px]">
            <div className="flex flex-col gap-3 rounded-xl bg-white p-4">
              <div className="flex items-center justify-between"><strong className="text-[15px]">Today&apos;s call list</strong><span className="rounded-lg bg-coral px-2 py-1 text-xs font-semibold text-ink">2 overdue</span></div>
              <div className="flex items-center justify-between rounded-[10px] border border-line p-2.5"><div><div className="text-sm font-semibold">Rakib Hasan</div><div className="text-xs text-muted">Priority · 12 delivered · 1 returned</div></div><span className="rounded-lg bg-coral px-2.5 py-1.5 text-xs font-semibold text-ink">Due now</span></div>
              <div className="flex items-center justify-between rounded-[10px] border border-line p-2.5"><div><div className="text-sm font-semibold">Sharmin Sultana</div><div className="text-xs text-muted">Special · no order for 71 days</div></div><span className="rounded-lg bg-teal-soft px-2.5 py-1.5 text-xs font-semibold text-teal-dark">Suggested: Call</span></div>
              <div className="flex items-start gap-2.5 rounded-[10px] bg-[#FBF8F3] p-3">
                <span className="flex size-7 flex-none items-center justify-center rounded-full bg-teal-soft text-[11px] font-bold text-teal-dark">AI</span>
                <div className="text-[13px] text-[#334155]"><strong>Voice summary · spoken in Bangla · Mood: happy</strong><br />Liked the shawl quality. Wants another for his brother when the winter collection arrives.</div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="border-y border-line bg-white">
          <div className="mx-auto max-w-[1200px] px-6 py-[72px]">
            <h2 className="font-display m-0 max-w-[640px] text-[30px] leading-tight font-bold md:text-4xl">Everything you need to bring customers back</h2>
            <div className="mt-9 grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))" }}>
              {FEATURES.map(([t, d]) => (
                <div key={t} className="rounded-[14px] border border-line p-[22px]"><h3 className="m-0 text-[19px] font-bold">{t}</h3><p className="mt-2 mb-0 text-[#475569]">{d}</p></div>
              ))}
            </div>
          </div>
        </section>

        <section id="privacy" className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-10 px-6 py-[72px]">
          <div className="min-w-0 flex-[1_1_420px]">
            <h2 className="font-display m-0 text-[30px] leading-tight font-bold md:text-4xl">Your customer list stays yours. Not even we can see it.</h2>
            <p className="mt-3.5 mb-0 text-lg text-[#475569]">Followy only collects your subscription fee. We never sell, share or look at your customers.</p>
          </div>
          <ul className="m-0 flex min-w-0 flex-[1_1_420px] list-none flex-col gap-3.5 p-0">
            {PRIVACY.map(([t, d]) => (
              <li key={t} className="rounded-xl border border-line bg-white p-4"><strong>{t}</strong><div className="text-[#475569]">{d}</div></li>
            ))}
          </ul>
        </section>

        <section id="pricing" className="bg-ink text-[#E9E3D8]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-10 px-6 py-[72px]">
            <div className="min-w-0 flex-[1_1_420px]">
              <h2 className="font-display m-0 text-[30px] font-bold text-white md:text-4xl">One simple plan</h2>
              <p className="mt-2.5 mb-0 text-lg text-[#94A3B8]">Every feature included. You only pay more when you add agents.</p>
              <div className="mt-7 flex flex-wrap items-center gap-6">
                <div><div className="font-display text-[44px] font-extrabold text-white">৳{base.toLocaleString("en-IN")}</div><div className="text-[#94A3B8]">per month, per brand</div></div>
                <div className="text-[44px] font-light text-[#64748B]">+</div>
                <div><div className="font-display text-[44px] font-extrabold text-[#6FD3BF]">৳{perAgent.toLocaleString("en-IN")}</div><div className="text-[#94A3B8]">per agent, per month</div></div>
              </div>
              <ul className="mt-6 mb-0 pl-5 leading-[1.9] text-[#CBD5E1]"><li>Unlimited customers</li><li>AI voice notes, mood and next-call suggestions</li><li>Today&apos;s call list and bulk assign</li><li>Team access control and reports</li><li>{trialDays}-day free trial, cancel any time</li><li>Pay by bank transfer, monthly</li></ul>
            </div>
            <PriceCalculator base={base} perAgent={perAgent} trialDays={trialDays} />
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-[820px] px-6 py-[72px]">
          <h2 className="font-display mt-0 mb-4 text-[30px] font-bold md:text-4xl">Questions</h2>
          {FAQ.map(([q, a]) => (
            <details key={q} className="border-b border-line"><summary className="cursor-pointer list-none py-4 font-semibold">{q}</summary><p className="mt-0 mb-4 text-[#475569]">{a}</p></details>
          ))}
        </section>

        <section className="mx-auto mb-[72px] max-w-[1200px] px-6">
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-[20px] bg-teal px-8 py-12 text-white">
            <div><h2 className="font-display m-0 text-[28px] leading-tight font-bold md:text-[32px]">Start bringing customers back today</h2><p className="mt-2 mb-0 text-teal-soft">{trialDays} days free. No card needed.</p></div>
            <Link href="/signup" className="rounded-xl bg-white px-6 py-3.5 font-bold text-teal no-underline">Start free trial</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
