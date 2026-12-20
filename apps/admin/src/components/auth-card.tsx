import type { ReactNode } from "react";
import { FollowyLogo } from "@followy/ui";

/** Dark full-screen card used by the owner login and password setup pages. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink p-4">
      <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-2xl bg-white p-8">
        <div>
          <FollowyLogo height={34} />
          <h1 className="mt-5 text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-body">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
