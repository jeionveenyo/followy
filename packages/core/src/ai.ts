/**
 * "AI" helpers for call notes: a short summary, the customer's mood and what
 * to say on the next call. Works on the text the browser's speech recognition
 * produced (Bangla or English) or on a typed note.
 *
 * These are fast, private, rule-based helpers that run on our own server, so
 * no customer words leave Followy. A language model can replace
 * `summarizeConversation` later without changing any page.
 */
import type { Mood } from "@followy/db";

const HAPPY = [
  "happy", "good", "great", "thanks", "thank you", "love", "liked", "like it", "satisfied", "nice", "excellent", "perfect",
  "will order", "interested", "awesome", "fine",
  "ভালো", "ভাল", "ধন্যবাদ", "খুশি", "পছন্দ", "সুন্দর", "অর্ডার করব", "অর্ডার দিব", "দারুণ", "চমৎকার", "ঠিক আছে", "আবার নিব", "আগ্রহী",
];
const UPSET = [
  "problem", "late", "delay", "bad", "broken", "damaged", "refund", "complain", "complaint", "return", "not happy", "unhappy",
  "wrong", "missing", "expensive", "not interested", "disappointed",
  "সমস্যা", "দেরি", "খারাপ", "নষ্ট", "রিফান্ড", "অভিযোগ", "ফেরত", "ভাঙা", "ভুল", "দাম বেশি", "আগ্রহ নেই", "হতাশ", "পাইনি",
];
const ANGRY = ["angry", "scam", "fraud", "worst", "never again", "cheat", "রাগ", "প্রতারণা", "ফালতু", "বাটপার", "আর কখনো", "জঘন্য"];

function count(text: string, words: string[]) {
  const t = text.toLowerCase();
  return words.reduce((n, w) => (t.includes(w) ? n + 1 : n), 0);
}

export function detectMood(text: string | null | undefined): Mood | null {
  if (!text?.trim()) return null;
  const angry = count(text, ANGRY);
  const upset = count(text, UPSET);
  const happy = count(text, HAPPY);
  if (angry > 0 && angry + upset > happy) return "ANGRY";
  if (upset > happy) return "UPSET";
  if (happy > upset) return "HAPPY";
  return "NEUTRAL";
}

/** True when the text is mostly Bangla script. */
export function isBangla(text: string): boolean {
  const bn = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return bn > latin;
}

/** First two or three sentences, at most ~240 characters. */
export function shortSummary(text: string, max = 240): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.split(/(?<=[.!?।])\s+/);
  let out = "";
  for (const s of sentences) {
    if ((out + " " + s).trim().length > max) break;
    out = (out + " " + s).trim();
  }
  return out || `${clean.slice(0, max - 1).trimEnd()}…`;
}

export type CustomerSnapshot = {
  pendingOrders: number;
  totalOrders: number;
  daysSinceLastPurchase: number | null;
  returned: number;
  delivered: number;
  upcomingSpecialDate?: string | null;
};

/** What to say on the next call, in one or two short sentences. */
export function nextCallSuggestion(mood: Mood | null, c: CustomerSnapshot): string {
  const parts: string[] = [];
  if (mood === "ANGRY" || mood === "UPSET") parts.push("Open with an apology and check that the last problem is solved.");
  if (c.pendingOrders > 0) parts.push(`Confirm the delivery of ${c.pendingOrders === 1 ? "the pending order" : `the ${c.pendingOrders} pending orders`}.`);
  if (c.upcomingSpecialDate) parts.push(`${c.upcomingSpecialDate} is coming up: send wishes and a small coupon.`);
  if (c.totalOrders <= 1 && c.pendingOrders === 0) parts.push("Bought once so far: offer free delivery on a second order.");
  else if ((c.daysSinceLastPurchase ?? 0) >= 60) parts.push(`No order for ${c.daysSinceLastPurchase} days: offer a small discount to bring them back.`);
  else if (mood === "HAPPY") parts.push("They were happy last time: mention new arrivals and ask for a review.");
  if (c.returned >= 2 && c.returned >= c.delivered / 2) parts.push("Many returns: confirm size, colour and address before the next order.");
  if (parts.length === 0) parts.push("Ask how the last order was and share this week's new arrivals.");
  return parts.slice(0, 2).join(" ");
}

export function summarizeConversation(text: string | null | undefined, c: CustomerSnapshot) {
  const body = text?.trim() ?? "";
  const mood = detectMood(body);
  return {
    summary: body ? shortSummary(body) : null,
    mood,
    language: body ? (isBangla(body) ? "Bangla" : "English") : null,
    suggestion: nextCallSuggestion(mood, c),
  };
}
