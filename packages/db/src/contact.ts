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
