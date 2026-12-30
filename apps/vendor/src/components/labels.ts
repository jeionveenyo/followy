/** Human words and canvas colours for database values. */
import type { Channel, Mood, OrderStatus, Outcome } from "@followy/db";

export type Tone = { bg: string; fg: string };

export const TASK_REASON: Record<string, string> = {
  DELIVERY_CHECK: "Delivery check",
  FEEDBACK: "Feedback call",
  ASK_WHY: "Ask why returned/cancelled",
  RETRY: "Try again",
  SPECIAL_DATE: "Special date",
  WIN_BACK: "Win back",
  MANUAL: "Call reminder",
};

export const MOOD: Record<Mood, { label: string; color: string; chip: Tone }> = {
  HAPPY: { label: "Happy", color: "#0A5F52", chip: { bg: "#D7EFEA", fg: "#0A5F52" } },
  NEUTRAL: { label: "Mixed", color: "#7A5410", chip: { bg: "#FCEBC2", fg: "#7A5410" } },
  UPSET: { label: "Upset", color: "#B4382A", chip: { bg: "#FFE1DC", fg: "#9A2E22" } },
  ANGRY: { label: "Angry", color: "#B4382A", chip: { bg: "#FFE1DC", fg: "#9A2E22" } },
};

/** Outcomes offered in the Update popup, in canvas order. */
export const OUTCOME_OPTIONS: Array<{ value: Outcome; label: string }> = [
  { value: "TALKED", label: "Talked to customer" },
  { value: "ORDERED", label: "Placed an order" },
  { value: "NO_ANSWER", label: "No answer" },
  { value: "CALL_BACK_LATER", label: "Asked to call later" },
  { value: "SENT", label: "SMS / email sent" },
  { value: "NOT_INTERESTED", label: "Not interested" },
  { value: "COMPLAINT", label: "Has a complaint" },
];

export const OUTCOME: Record<Outcome, string> = {
  TALKED: "Talked",
  ORDERED: "Placed an order",
  NO_ANSWER: "No answer",
  BUSY: "Busy",
  WRONG_NUMBER: "Wrong number",
  CALL_BACK_LATER: "Call later",
  SENT: "Message sent",
  NOT_INTERESTED: "Not interested",
  COMPLAINT: "Complaint",
  NOTE: "Note",
  HISTORY: "First history",
  LEVEL: "Priority Level changed",
  STARTED: "Opened",
};

export const CHANNEL: Record<Channel, { label: string; suggested: string; style: Tone }> = {
  CALL: { label: "Call", suggested: "Suggested: Call", style: { bg: "#D7EFEA", fg: "#0A5F52" } },
  SMS: { label: "SMS", suggested: "Suggested: SMS", style: { bg: "#FCEBC2", fg: "#7A5410" } },
  EMAIL: { label: "Email", suggested: "Suggested: Email", style: { bg: "#E4E7EB", fg: "#13212E" } },
  WHATSAPP: { label: "WhatsApp", suggested: "Suggested: WhatsApp", style: { bg: "#D7EFEA", fg: "#0A5F52" } },
};

/** Timeline sentence for a contact made from the customer page, or null for other entries. */
export function contactText(f: { agent: string; channel: Channel; outcome: Outcome }, customer: string): string | null {
  if (f.outcome === "STARTED") {
    if (f.channel === "CALL") return `${f.agent} started a call to ${customer}.`;
    return f.channel === "WHATSAPP" ? `${f.agent} opened the WhatsApp chat with ${customer}.` : `${f.agent} opened an SMS to ${customer}.`;
  }
  if (f.outcome !== "SENT") return null;
  const what = { CALL: "a message", SMS: "an SMS", EMAIL: "an email", WHATSAPP: "a WhatsApp message" }[f.channel];
  return `${f.agent} sent ${what} to ${customer}.`;
}

export const RATING: Record<string, { label: string; style: Tone }> = {
  AWESOME: { label: "Awesome", style: { bg: "#0E7C6B", fg: "#FFFFFF" } },
  AVERAGE: { label: "Average", style: { bg: "#F5B841", fg: "#13212E" } },
  ALERT: { label: "Alert", style: { bg: "#FF6B5B", fg: "#13212E" } },
  NEW: { label: "New", style: { bg: "#F1ECE3", fg: "#475569" } },
};

export const ORDER_STATUS: Record<OrderStatus, { label: string; style: Tone }> = {
  PENDING: { label: "Pending", style: { bg: "#FCEBC2", fg: "#7A5410" } },
  DELIVERED: { label: "Delivered", style: { bg: "#D7EFEA", fg: "#0A5F52" } },
  RETURNED: { label: "Returned", style: { bg: "#FDF5E2", fg: "#8A5F0D" } },
  CANCELLED: { label: "Cancelled", style: { bg: "#FFE1DC", fg: "#9A2E22" } },
};

/** Priority Level chip colours by name (canvas); custom levels use their own colour. */
export function levelStyle(level: { name: string; color: string } | null | undefined): Tone {
  switch (level?.name) {
    case "Priority": return { bg: "#F5B841", fg: "#13212E" };
    case "Special": return { bg: "#D7EFEA", fg: "#0A5F52" };
    case "Regular": return { bg: "#F1ECE3", fg: "#334155" };
    case "Alert": return { bg: "#FFE1DC", fg: "#9A2E22" };
    case "Fake": return { bg: "#13212E", fg: "#F7F3EC" };
    case undefined: return { bg: "#F1ECE3", fg: "#334155" };
    default: return { bg: `${level!.color}26`, fg: "#13212E" };
  }
}

export const DIVISIONS = ["Dhaka", "Chattogram", "Rajshahi", "Khulna", "Sylhet", "Rangpur", "Barishal", "Mymensingh"];
