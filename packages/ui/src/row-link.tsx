"use client";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

/** A table row that opens `href` when clicked (buttons and links inside keep working). */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <tr
      className="cursor-pointer transition-colors hover:bg-sand"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a,button,input,select,textarea,label")) return;
        if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
        else router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
