/** Human words for database values, so pages show friendly text. */
export const TASK_REASON: Record<string, string> = {
  DELIVERY_CHECK: "Check delivery",
  FEEDBACK: "Ask for feedback",
  ASK_WHY: "Ask why returned/cancelled",
  RETRY: "Call again",
  SPECIAL_DATE: "Special date",
  WIN_BACK: "Win back",
  MANUAL: "Follow-up",
};

export const MOOD: Record<string, string> = { HAPPY: "😊 Happy", NEUTRAL: "😐 Neutral", UPSET: "😟 Upset", ANGRY: "😠 Angry" };

export const OUTCOME: Record<string, string> = {
  TALKED: "Talked",
  NO_ANSWER: "No answer",
  BUSY: "Busy",
  WRONG_NUMBER: "Wrong number",
  CALL_BACK_LATER: "Call back later",
};

export const RATING: Record<string, { label: string; color: string }> = {
  AWESOME: { label: "Awesome", color: "#0E7C6B" },
  AVERAGE: { label: "Average", color: "#B7791F" },
  ALERT: { label: "Alert", color: "#E0483A" },
  NEW: { label: "New", color: "#64748B" },
};

export const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: "Pending", color: "#B7791F" },
  DELIVERED: { label: "Delivered", color: "#0E7C6B" },
  RETURNED: { label: "Returned", color: "#E0483A" },
  CANCELLED: { label: "Cancelled", color: "#64748B" },
};
