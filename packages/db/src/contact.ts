/** Helpers to clean up phone numbers and emails before saving or matching. */

/**
 * Bangladesh mobile numbers in one shape: 01XXXXXXXXX (11 digits).
 * Accepts +8801..., 8801..., 01..., with spaces or dashes.
 * Returns null when the input is not a valid BD mobile number.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("880")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

export function normalizeEmail(input: string | null | undefined): string | null {
  if (!input) return null;
  const email = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/**
 * The Facebook page or website a brand gives at signup, as a full link.
 * Accepts "facebook.com/mybrand", "www.mybrand.com" or a pasted https link.
 * Returns null for anything that can't be opened, including Facebook with no page.
 */
export function normalizeBusinessLink(input: string | null | undefined): string | null {
  const text = input?.trim();
  if (!text || text.length > 300 || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|web|l)\./, "");
  if (url.username || url.password || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(host)) return null;
  const social = ["facebook.com", "fb.com", "fb.me", "instagram.com"].includes(host);
  if (social && url.pathname === "/") return null;
  return url.toString();
}
