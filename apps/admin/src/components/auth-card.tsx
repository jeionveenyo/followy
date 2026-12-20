import type { ReactNode } from "react";
import { AuthBackdrop, FollowyLogo } from "@followy/ui";

/** Dark full-screen card used by the owner login and password setup pages. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <AuthBackdrop>
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-2xl border border-white/40 bg-white/50 p-8 shadow-[0_30px_80px_rgba(0,0,0,.5)]">
        <div>
          <FollowyLogo height={34} />
          <h1 className="mt-5 text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-body">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
    </AuthBackdrop>
  );
}
