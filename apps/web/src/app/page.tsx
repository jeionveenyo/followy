import type { Metadata, Viewport } from "next";
import { baseClient } from "@followy/db";
import { SEO_DESCRIPTION, TAGLINE } from "@followy/ui/brand";
import { Landing } from "@/components/landing";

export const revalidate = 3600;
export const metadata: Metadata = { title: { absolute: `Followy · ${TAGLINE}` } };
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
  // Structured data so search engines show Followy as a software product with its tagline and price.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Followy",
    alternateName: `Followy · ${TAGLINE}`,
    slogan: TAGLINE,
    description: SEO_DESCRIPTION,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: process.env.NEXT_PUBLIC_WEB_URL,
    offers: { "@type": "Offer", price: p.base, priceCurrency: "BDT", description: `৳${p.base} a month plus ৳${p.perAgent} per agent, ${p.trialDays}-day free trial` },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Landing {...p} vendorUrl={process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001"} />
    </>
  );
}
