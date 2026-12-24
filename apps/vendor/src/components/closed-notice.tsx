import { AuthBackdrop, FollowyLogo } from "@followy/ui";

/** Full-page message for a brand that can't open the panel (declined or on hold). */
export function ClosedNotice({ badge, title, signOut, children }: { badge: string; title: string; signOut: () => Promise<void>; children: React.ReactNode }) {
  return (
    <AuthBackdrop>
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
        <div className="flex w-full max-w-[480px] flex-col gap-3 auth-glass rounded-2xl p-8 text-center shadow-[0_30px_80px_rgba(0,0,0,.5)]">
          <div className="mx-auto"><FollowyLogo height={34} /></div>
          <div className="mx-auto rounded-full bg-coral-soft px-3 py-1 text-sm font-semibold text-coral-text">{badge}</div>
          <h1 className="m-0 text-2xl font-bold">{title}</h1>
          <p className="m-0 text-body">{children}</p>
          <form action={signOut}><button className="mt-2 cursor-pointer rounded-[10px] border border-field bg-white px-4 py-2.5 font-semibold">Log out</button></form>
        </div>
      </div>
    </AuthBackdrop>
  );
}
