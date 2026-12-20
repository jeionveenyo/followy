import Link from "next/link";

const VENDOR_URL = process.env.NEXT_PUBLIC_VENDOR_URL;

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="text-xl font-extrabold text-teal">followy</Link>
        <nav className="flex items-center gap-5 font-medium">
          <a href="#features" className="hidden sm:inline">Features</a>
          <a href="#pricing" className="hidden sm:inline">Pricing</a>
          <a href={`${VENDOR_URL}/login`}>Log in</a>
          <Link href="/signup" className="rounded-lg bg-teal px-4 py-2.5 font-semibold text-white">Start free trial</Link>
        </nav>
      </div>
    </header>
  );
}
