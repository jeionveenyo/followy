"use client";
import { useEffect, type ReactNode } from "react";
import { cn } from "./cn.ts";

/** Dialog over a dark backdrop (canvas style). Escape or × closes it. */
export function Modal({ title, subtitle, onClose, children, width = 520 }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(19,33,46,.55)] p-4">
      <div role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className={cn("flex max-h-[94vh] w-full flex-col gap-4 overflow-auto rounded-[14px] bg-white p-6 text-[14px]")} style={{ maxWidth: width }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="m-0 text-xl font-bold">{title}</h2>
            {subtitle && <div className="mt-0.5 text-[13px] text-muted">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="min-h-11 min-w-11 cursor-pointer border-0 bg-transparent text-[22px]">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}
