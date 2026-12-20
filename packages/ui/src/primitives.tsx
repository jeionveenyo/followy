/** Small building blocks shared by every page. Server-safe (no hooks). */
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-xl border border-line bg-white p-5", className)} {...props} />;
}

export function StatTile({ label, value, hint, tone = "default" }: { label: string; value: ReactNode; hint?: string; tone?: "default" | "alert" }) {
  return (
    <Card className="flex flex-col gap-1">
      <span className="text-sm text-muted">{label}</span>
      <strong className={cn("text-2xl", tone === "alert" && "text-coral")}>{value}</strong>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </Card>
  );
}

type ButtonProps = ComponentProps<"button"> & { variant?: "primary" | "secondary" | "danger" };

export function Button({ variant = "primary", className, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-semibold disabled:opacity-60",
        variant === "primary" && "bg-teal text-white hover:bg-teal-dark",
        variant === "secondary" && "border border-slate-300 bg-white text-ink hover:bg-sand",
        variant === "danger" && "border border-[#FFB3A9] bg-white text-[#B42318]",
        className,
      )}
      {...props}
    />
  );
}

export function Badge({ color, children }: { color?: string; children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={color ? { background: `${color}22`, color: `color-mix(in srgb, ${color} 75%, #13212E)` } : undefined}
    >
      {children}
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
      {label}
      {children}
    </label>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn("min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-ink focus:border-teal focus:outline-none", className)}
      {...props}
    />
  );
}

/**
 * Scrollable table box: header row stays on top while scrolling, and the
 * horizontal scrollbar is always visible at the bottom of the box.
 */
export function TableBox({ children, minWidth }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="max-h-[calc(100vh-180px)] overflow-auto rounded-xl border border-line bg-white [scrollbar-gutter:stable]">
      <table className="data-table w-full border-collapse text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line bg-white p-8 text-center text-muted">{children}</p>;
}
