import Link from "next/link";
import { FollowyLogo } from "@followy/ui";

const VENDOR_URL = process.env.NEXT_PUBLIC_VENDOR_URL;

export function SiteHeader({ home = false }: { home?: boolean }) {
  const p = home ? "" : "/";
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-4">
        <Link href="/" aria-label="Followy home"><FollowyLogo height={34} /></Link>
        <nav aria-label="Page menu" className="flex flex-wrap items-center gap-5">
          <a href={`${p}#features`} className="hidden text-[#334155] no-underline sm:inline">Features</a>
          <a href={`${p}#privacy`} className="hidden text-[#334155] no-underline sm:inline">Privacy</a>
          <a href={`${p}#pricing`} className="hidden text-[#334155] no-underline sm:inline">Pricing</a>
          <a href={`${p}#faq`} className="hidden text-[#334155] no-underline md:inline">FAQ</a>
          <a href={`${VENDOR_URL}/login`} className="font-semibold text-ink no-underline">Log in</a>
          <Link href="/signup" className="rounded-[10px] bg-ink px-4 py-2.5 font-semibold text-white no-underline hover:text-white">Start free trial</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-4 p-6 text-sm text-muted">
        <span>© 2026 Followy</span>
        <span className="flex gap-4"><Link href="/terms" className="text-muted">Terms</Link><Link href="/privacy" className="text-muted">Privacy</Link></span>
      </div>
    </footer>
  );
}
