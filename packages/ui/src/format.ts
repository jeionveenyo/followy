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

const TZ = "Asia/Dhaka";

export function num(n: number): string {
  return n.toLocaleString("en-IN");
}

/** "3:20 PM" in Dhaka time. */
export function timeOnly(date: Date): string {
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}

/** "22 Dec" in Dhaka time. */
export function dayMonth(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TZ });
}

/** "Dec 2025". */
export function monthYear(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: TZ });
}

/** "December 2026". */
export function longMonth(date: Date): string {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: TZ });
}

/** "Sunday, 20 December 2026". */
export function longDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
}

function dhakaDayNumber(date: Date): number {
  return Math.floor((date.getTime() + 6 * 3_600_000) / 86_400_000);
}

/** "Today", "Yesterday", "12 days ago" (by calendar day in Dhaka). */
export function daysAgo(date: Date | null | undefined, now = new Date()): string {
  if (!date) return "—";
  const d = dhakaDayNumber(now) - dhakaDayNumber(date);
  if (d <= 0) return "Today";
  if (d === 1) return "Yesterday";
  return `${d} days ago`;
}

/** Follow-up timer label and whether it's due (red). */
export function dueLabel(date: Date | null | undefined, now = new Date()): { label: string; due: boolean; today: boolean } {
  if (!date) return { label: "—", due: false, today: false };
  if (date <= now) return { label: `Due now · ${timeOnly(date)}`, due: true, today: true };
  if (dhakaDayNumber(date) === dhakaDayNumber(now)) return { label: `Today ${timeOnly(date)}`, due: false, today: true };
  return { label: `${dayMonth(date)}, ${timeOnly(date)}`, due: false, today: false };
}

/** Value for <input type="datetime-local"> in Dhaka time. */
export function toDhakaInput(date: Date): string {
  return new Date(date.getTime() + 6 * 3_600_000).toISOString().slice(0, 16);
}

/** Parse an <input type="datetime-local"> value typed in Dhaka time. */
export function fromDhakaInput(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(`${value}:00+06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Greeting by Dhaka hour. */
export function greeting(now = new Date()): string {
  const h = Number(now.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ }));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
