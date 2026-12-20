/** Shared display formatting (Bangladesh conventions, English UI). */

export function taka(amount: number): string {
  return `৳${amount.toLocaleString("en-IN")}`;
}

export function shortDate(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
}

export function dateTime(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });
}

/** "3 days ago", "in 2 hours". */
export function relative(date: Date | null | undefined, now = new Date()): string {
  if (!date) return "—";
  const diff = date.getTime() - now.getTime();
  const abs = Math.abs(diff);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["day", 86_400_000],
    ["hour", 3_600_000],
    ["minute", 60_000],
  ];
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, ms] of units) if (abs >= ms) return rtf.format(Math.round(diff / ms), unit);
  return "just now";
}
