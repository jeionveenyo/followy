/** Small building blocks shared by every page (UI canvas styles). Server-safe (no hooks). */
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="m-0 text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-body">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("min-w-0 rounded-xl border border-line bg-white p-5", className)} {...props} />;
}

export function CardTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn("m-0 text-base font-bold", className)}>{children}</h2>;
}

export function StatGrid({ children, min = 180 }: { children: ReactNode; min?: number }) {
  return <section aria-label="Summary" className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit,minmax(${min}px,1fr))` }}>{children}</section>;
}

export function StatTile({ label, value, hint, color }: { label: string; value: ReactNode; hint?: ReactNode; color?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="text-[13px] text-body">{label}</div>
      <div className="mt-1.5 text-[28px] leading-tight font-bold" style={color ? { color } : undefined}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

type Variant = "primary" | "secondary" | "dark" | "coral" | "soft" | "danger";

export function buttonClass(variant: Variant = "primary", size: "md" | "sm" = "md") {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-60",
    size === "md" ? "min-h-11 px-4 py-[11px]" : "px-3.5 py-[9px]",
    variant === "primary" && "border-0 bg-teal text-white hover:bg-teal-dark hover:text-white",
    variant === "secondary" && "border border-field bg-white text-ink hover:bg-sand-2 hover:text-ink",
    variant === "dark" && "border-0 bg-ink text-white hover:bg-ink-2 hover:text-white",
    variant === "coral" && "border-0 bg-coral font-bold text-ink hover:text-ink",
    variant === "soft" && "border border-teal bg-teal-mist text-teal-dark hover:text-teal-dark",
    variant === "danger" && "border border-[#FFB3A9] bg-white text-[#B42318] hover:bg-coral-soft hover:text-[#B42318]",
  );
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: "md" | "sm" };

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return <button className={cn(buttonClass(variant, size), className)} {...props} />;
}

export function Chip({ style, className, children }: { style?: string | { bg: string; fg: string }; className?: string; children: ReactNode }) {
  const s = typeof style === "string" ? undefined : style;
  return (
    <span
      className={cn("inline-block rounded-full px-[9px] py-0.5 text-xs font-semibold whitespace-nowrap", className)}
      style={s ? { background: s.bg, color: s.fg } : undefined}
    >
      {children}
    </span>
  );
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-xs font-semibold text-body", className)}>
      {label}
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-field bg-white p-2.5 text-sm font-normal text-ink focus:border-teal focus:outline-2 focus:outline-teal/30";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "resize-y", className)} {...props} />;
}

/**
 * Scrollable table box: header row stays on top while scrolling, and the
 * horizontal scrollbar is always visible at the bottom of the box.
 */
export function TableBox({ children, minWidth, className }: { children: ReactNode; minWidth?: number; className?: string }) {
  return (
    <div className={cn("table-box max-h-[calc(100vh-48px)] rounded-[10px] border border-line bg-white", className)}>
      <table className="data-table" style={{ minWidth }}>{children}</table>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-xl border border-dashed border-line bg-white p-8 text-center text-muted">{children}</p>;
}

export function Notice({ tone = "success", children, className }: { tone?: "success" | "warning" | "error" | "info"; children: ReactNode; className?: string }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-[10px] border px-4 py-3",
        tone === "success" && "border-[#A9DCD2] bg-[#E6F4F1] text-teal-dark",
        tone === "info" && "border-line bg-sand-2 text-body",
        tone === "warning" && "border-[#F5D58C] bg-[#FDF5E2] text-amber-text",
        tone === "error" && "border-[#FFB3A9] bg-coral-soft text-coral-text",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Horizontal bar list used in dashboards and reports (canvas style). */
export function BarList({ rows, color = "#0E7C6B", labelWidth = 110 }: { rows: Array<{ label: string; value: number; display?: string }>; color?: string; labelWidth?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="m-0 text-muted">No data yet.</p>;
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <div key={r.label} title={`${r.label}: ${r.display ?? r.value}`} className="grid items-center gap-2.5" style={{ gridTemplateColumns: `${labelWidth}px minmax(0,1fr) 64px` }}>
          <span className="truncate text-[#334155]">{r.label}</span>
          <div className="h-3.5 rounded bg-sand-3">
            <div className="h-3.5 rounded-r" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
          <span className="text-right font-semibold tabular-nums">{r.display ?? r.value.toLocaleString("en-IN")}</span>
        </div>
      ))}
    </div>
  );
}

/** Vertical bar chart by month (canvas style). */
export function ColumnChart({ rows, color = "#0E7C6B", height = 200 }: { rows: Array<{ label: string; value: number; display?: string }>; color?: string; height?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <div className="grid items-end gap-2.5 border-b border-field pt-5" style={{ gridTemplateColumns: `repeat(${rows.length},minmax(0,1fr))`, height }}>
        {rows.map((r) => (
          <div key={r.label} title={`${r.label}: ${r.display ?? r.value}`} className="flex h-full flex-col items-center justify-end gap-1">
            <span className="text-xs font-semibold tabular-nums">{r.display ?? r.value.toLocaleString("en-IN")}</span>
            <div className="w-[60%] max-w-11 rounded-t" style={{ height: `${Math.max(2, (r.value / max) * (height - 40))}px`, background: color }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 grid gap-2.5" style={{ gridTemplateColumns: `repeat(${rows.length},minmax(0,1fr))` }}>
        {rows.map((r) => <span key={r.label} className="text-center text-xs text-muted">{r.label}</span>)}
      </div>
    </div>
  );
}
