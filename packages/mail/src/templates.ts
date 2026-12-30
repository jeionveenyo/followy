/**
 * Every email Followy sends. English text, brand colours, times in Asia/Dhaka.
 * Each template returns a subject, an HTML body and a plain-text body.
 */

export type Email = { subject: string; html: string; text: string };

const TEAL = "#0E7C6B";
const INK = "#13212E";
const SAND = "#F7F3EC";
const MUTED = "#5B6670";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function webUrl() {
  return process.env.NEXT_PUBLIC_WEB_URL || "https://followy.veenyo.com";
}

function money(taka: number) {
  return `৳${taka.toLocaleString("en-IN")}`;
}

function day(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
}

type Block = { p: string } | { button: { label: string; href: string } } | { code: string } | { small: string };

/** One email from paragraphs, an optional button and an optional big code. */
function layout(subject: string, greeting: string, blocks: Block[]): Email {
  const html: string[] = [];
  const text: string[] = [greeting, ""];
  for (const b of blocks) {
    if ("p" in b) {
      html.push(`<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${INK}">${esc(b.p)}</p>`);
      text.push(b.p, "");
    } else if ("button" in b) {
      html.push(
        `<p style="margin:8px 0 24px"><a href="${esc(b.button.href)}" style="display:inline-block;background:${TEAL};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:10px">${esc(b.button.label)}</a></p>`,
        `<p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:${MUTED}">If the button doesn't work, copy this link into your browser:<br><a href="${esc(b.button.href)}" style="color:${TEAL};word-break:break-all">${esc(b.button.href)}</a></p>`,
      );
      text.push(`${b.button.label}: ${b.button.href}`, "");
    } else if ("code" in b) {
      html.push(`<p style="margin:8px 0 24px;font-size:32px;font-weight:800;letter-spacing:8px;color:${INK};font-family:Menlo,Consolas,monospace">${esc(b.code)}</p>`);
      text.push(b.code, "");
    } else {
      html.push(`<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:${MUTED}">${esc(b.small)}</p>`);
      text.push(b.small, "");
    }
  }
  text.push("— Followy · AI-powered Customer Retention CRM", webUrl());

  const body = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${SAND};font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SAND}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 20px"><a href="${esc(webUrl())}"><img src="${esc(webUrl())}/brand/followy-email.png" width="152" height="30" alt="Followy" style="display:block;border:0"></a></td></tr>
<tr><td style="background:#ffffff;border-radius:16px;padding:32px 28px">
<p style="margin:0 0 16px;font-size:17px;font-weight:700;color:${INK}">${esc(greeting)}</p>
${html.join("\n")}
</td></tr>
<tr><td style="padding:20px 4px;font-size:12px;line-height:1.5;color:${MUTED}">Followy · AI-powered Customer Retention CRM<br>You got this email because of your Followy account. Please don't reply to it.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html: body, text: text.join("\n") };
}

const hello = (name: string) => `Hi ${name.trim().split(/\s+/)[0] || "there"},`;

export const emails = {
  /** A brand writes to its own customer from the customer page. */
  customerMessage(brand: string, subject: string, message: string): Email {
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${SAND};font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SAND}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px;font-size:20px;font-weight:800;color:${INK}">${esc(brand)}</td></tr>
<tr><td style="background:#ffffff;border-radius:16px;padding:28px;font-size:15px;line-height:1.6;color:${INK}">${esc(message).replace(/\r?\n/g, "<br>")}</td></tr>
<tr><td style="padding:16px 4px;font-size:12px;line-height:1.5;color:${MUTED}">Sent by ${esc(brand)} with Followy. Your reply goes to ${esc(brand)}.</td></tr>
</table></td></tr></table></body></html>`;
    return { subject, html, text: `${message}\n\n-- \nSent by ${brand} with Followy. Your reply goes to ${brand}.` };
  },

  /** 6-digit code after signing up. */
  verifyCode(name: string, code: string): Email {
    return layout(`${code} is your Followy code`, hello(name), [
      { p: "Use this code to confirm your email address on Followy:" },
      { code },
      { small: "The code works for 30 minutes. If you didn't sign up for Followy, you can ignore this email." },
    ]);
  },

  /** Forgot password (brand admins and agents). */
  passwordReset(name: string, link: string): Email {
    return layout("Reset your Followy password", hello(name), [
      { p: "We got a request to reset the password for your Followy login. Click the button to choose a new one." },
      { button: { label: "Choose a new password", href: link } },
      { small: "This link works once, for 1 hour. If you didn't ask for it, ignore this email and your password stays the same." },
    ]);
  },

  /** A brand admin added a new agent. */
  agentInvite(name: string, brand: string, invitedBy: string, link: string): Email {
    return layout(`You've been added to ${brand} on Followy`, hello(name), [
      { p: `${invitedBy} added you as an agent for ${brand} on Followy. Set your password to log in.` },
      { button: { label: "Set your password", href: link } },
      { small: "This link works once, for 7 days. After that, use \"Forgot password?\" on the login page." },
    ]);
  },

  /** A brand admin reset an agent's password. */
  agentPasswordReset(name: string, brand: string, link: string): Email {
    return layout("Set a new Followy password", hello(name), [
      { p: `Your admin at ${brand} reset your Followy password. Click the button to choose a new one.` },
      { button: { label: "Choose a new password", href: link } },
      { small: "This link works once, for 7 days." },
    ]);
  },

  /** The owner approved a website signup. */
  vendorApproved(brand: string, loginUrl: string, trialEndsAt: Date | null): Email {
    return layout("Your Followy account is approved", `Welcome to Followy, ${brand}!`, [
      { p: "Good news: your Followy account has been approved and you can start using it now." },
      ...(trialEndsAt ? [{ p: `Your free trial runs until ${day(trialEndsAt)}.` }] : []),
      { button: { label: "Log in to Followy", href: loginUrl } },
    ]);
  },

  /** A new monthly invoice. */
  invoiceIssued(brand: string, number: string, total: number, dueAt: Date, link: string): Email {
    return layout(`Followy invoice ${number}: ${money(total)} due ${day(dueAt)}`, `Hi ${brand},`, [
      { p: `Your Followy invoice ${number} for ${money(total)} is ready. Please pay by ${day(dueAt)}.` },
      { p: "Pay by bank transfer, then upload the payment screenshot on the Billing page. We'll confirm it once we check it." },
      { button: { label: "View invoice and pay", href: link } },
    ]);
  },

  paymentApproved(brand: string, number: string, amount: number): Email {
    return layout(`Payment received for invoice ${number}`, `Hi ${brand},`, [
      { p: `We've confirmed your payment of ${money(amount)} for invoice ${number}. Thank you!` },
    ]);
  },

  paymentRejected(brand: string, number: string, reason: string, link: string): Email {
    return layout(`We couldn't confirm your payment for invoice ${number}`, `Hi ${brand},`, [
      { p: `We couldn't confirm the payment you sent for invoice ${number}.` },
      { p: `Reason: ${reason}` },
      { p: "Please check the details and upload the payment again." },
      { button: { label: "Open billing", href: link } },
    ]);
  },

  /** Owner console: forgot password. */
  ownerPasswordReset(link: string): Email {
    return layout("Reset your Followy owner console password", "Hi,", [
      { p: "Someone asked to reset the password for the Followy owner console. Click the button to choose a new one." },
      { button: { label: "Choose a new password", href: link } },
      { small: "This link works once, for 1 hour. If you didn't ask for it, ignore this email." },
    ]);
  },

  /** "Send test email" in the owner console. */
  test(): Email {
    return layout("Followy test email", "It works!", [
      { p: "This test email from the Followy owner console means email sending is set up correctly." },
    ]);
  },
};
