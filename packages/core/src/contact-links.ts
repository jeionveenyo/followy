/**
 * Links that open the customer's chat, SMS or dialer on the agent's device.
 * Pure functions, safe to use in the browser. Phones are saved as 01XXXXXXXXX.
 */
function international(phone: string | null | undefined): string | null {
  return phone && /^01[3-9]\d{8}$/.test(phone) ? `88${phone}` : null;
}

export function contactLinks(phone: string | null | undefined) {
  const n = international(phone);
  if (!n) return null;
  return { CALL: `tel:+${n}`, WHATSAPP: `https://wa.me/${n}`, SMS: `sms:+${n}` };
}
