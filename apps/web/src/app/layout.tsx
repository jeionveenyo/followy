import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import { SEO_DESCRIPTION, TAGLINE } from "@followy/ui/brand";
import { MetaPixel } from "@/components/meta-pixel";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter" });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-montserrat" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000"),
  title: { default: `Followy · ${TAGLINE}`, template: "%s · Followy" },
  description: SEO_DESCRIPTION,
  applicationName: "Followy",
  keywords: ["Followy", TAGLINE, "customer retention CRM", "AI CRM", "repeat customers", "e-commerce CRM Bangladesh", "customer follow-up", "Pathao", "RedX", "Steadfast"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Followy", title: `Followy · ${TAGLINE}`, description: SEO_DESCRIPTION, url: "/", locale: "en_US" },
  twitter: { card: "summary_large_image", title: `Followy · ${TAGLINE}`, description: SEO_DESCRIPTION },
};

export const viewport: Viewport = { themeColor: "#13212E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${montserrat.variable} ${inter.className}`}>
      <body className="min-h-screen bg-sand text-sm antialiased">
        {children}
        <MetaPixel />
      </body>
    </html>
  );
}
