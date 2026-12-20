import type { Metadata, Viewport } from "next";
import { baseClient } from "@followy/db";
import { Landing } from "@/components/landing";

export const revalidate = 3600;
export const metadata: Metadata = { title: { absolute: "Followy: smart follow-ups for repeat customers" } };
export const viewport: Viewport = { themeColor: "#0A1118" };

async function plan() {
  try {
    const s = await baseClient("vendor").platformSettings.findUnique({ where: { id: 1 } });
    return { base: s?.baseFee ?? 1000, perAgent: s?.perAgentFee ?? 200, trialDays: s?.trialDays ?? 7 };
  } catch {
    return { base: 1000, perAgent: 200, trialDays: 7 };
  }
}

export default async function LandingPage() {
  const p = await plan();
  return <Landing {...p} vendorUrl={process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001"} />;
}
