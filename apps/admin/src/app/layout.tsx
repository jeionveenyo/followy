import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TAGLINE } from "@followy/ui/brand";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Followy Owner", template: "%s · Followy Owner" },
  description: `Owner console of Followy, the ${TAGLINE}.`,
  applicationName: "Followy",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#13212E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${inter.className}`}>
      <body className="min-h-screen text-sm antialiased">{children}</body>
    </html>
  );
}
