import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TAGLINE } from "@followy/ui/brand";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001"),
  title: { default: `Followy · ${TAGLINE}`, template: "%s · Followy" },
  description: `Log in to Followy, the ${TAGLINE} for e-commerce brands. For brand admins and agents.`,
  applicationName: "Followy",
  openGraph: { type: "website", siteName: "Followy", title: `Followy · ${TAGLINE}`, description: `Log in to Followy, the ${TAGLINE}.` },
};

export const viewport: Viewport = { themeColor: "#13212E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${inter.className}`}>
      <body className="min-h-screen text-sm antialiased">{children}</body>
    </html>
  );
}
