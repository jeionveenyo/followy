"use client";
import Link from "next/link";
import { useState } from "react";

const f = (n: number) => n.toLocaleString("en-IN");

export function PriceCalculator({ base, perAgent, trialDays }: { base: number; perAgent: number; trialDays: number }) {
  const [agents, setAgents] = useState(3);
  return (
    <div className="box-border flex min-w-0 flex-[1_1_380px] flex-col gap-[18px] rounded-[18px] bg-white p-7 text-ink">
      <h3 className="m-0 text-xl font-bold">Work out your price</h3>
      <label className="flex flex-col gap-2.5 font-semibold">
        How many agents? <span className="text-[28px] font-extrabold">{agents}</span>
        <input type="range" min={0} max={30} value={agents} onChange={(e) => setAgents(parseInt(e.target.value, 10) || 0)} className="accent-teal" />
      </label>
      <div className="flex flex-col gap-1.5 rounded-xl bg-[#FBF8F3] p-4">
        <div className="flex justify-between text-[#475569]"><span>Base plan</span><span>৳{f(base)}</span></div>
        <div className="flex justify-between text-[#475569]"><span>{agents} agents × ৳{f(perAgent)}</span><span>৳{f(agents * perAgent)}</span></div>
        <div className="mt-1 flex justify-between border-t border-line pt-2 text-xl font-extrabold"><span>Monthly total</span><span>৳{f(base + agents * perAgent)}</span></div>
      </div>
      <Link href="/signup" className="rounded-xl bg-teal p-3.5 text-center font-bold text-white no-underline hover:text-white">Start {trialDays}-day free trial</Link>
    </div>
  );
}
