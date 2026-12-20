import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "Followy: bring your customers back", template: "%s · Followy" },
  description: "Repeat-customer CRM for Bangladeshi e-commerce brands. Know who to call today, log every call, and bring buyers back.",
};

export const viewport: Viewport = { themeColor: "#13212E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.className}>
      <body className="min-h-screen text-sm antialiased">{children}</body>
    </html>
  );
}
