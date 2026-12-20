import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Followy Owner", template: "%s · Followy Owner" },
  description: "Followy owner console.",
};

export const viewport: Viewport = { themeColor: "#13212E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${inter.className}`}>
      <body className="min-h-screen text-sm antialiased">{children}</body>
    </html>
  );
}
