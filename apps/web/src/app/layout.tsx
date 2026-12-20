import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter" });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-montserrat" });

export const metadata: Metadata = {
  title: { default: "Followy: turn one-time buyers into repeat customers", template: "%s · Followy" },
  description: "Repeat-customer CRM for e-commerce brands in Bangladesh. Know who to call today, log every call in Bangla or English, and bring buyers back.",
};

export const viewport: Viewport = { themeColor: "#13212E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${montserrat.variable} ${inter.className}`}>
      <body className="min-h-screen bg-sand text-sm antialiased">{children}</body>
    </html>
  );
}
