import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-header";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-[760px] px-6 py-10 text-base leading-relaxed text-ink [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_p]:text-[#475569] [&_li]:text-[#475569]">
        <h1 className="font-display m-0 text-4xl font-extrabold">{title}</h1>
        <p className="text-sm">Last updated 20 December 2026</p>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
