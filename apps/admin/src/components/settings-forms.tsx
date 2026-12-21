"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button, Card, CardTitle, Field, Input, Notice, buttonClass, keepInputs } from "@followy/ui";
import { changePassword, saveSettings, type FormState } from "@/app/(console)/settings/actions";
import { disconnectGmail, saveGmailClient, sendTestEmail } from "@/app/(console)/settings/email-actions";

type S = {
  baseFee: number; perAgentFee: number; trialDays: number; payDays: number; autoSuspend: boolean; suspendAfterDays: number;
  bankAccountName: string | null; bankAccountNumber: string | null; bankName: string | null; bankBranch: string | null; bankRouting: string | null;
};

export function SettingsForm({ s }: { s: S }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, {});
  return (
    <form onSubmit={keepInputs(action)} className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <CardTitle>Plan and billing</CardTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Base fee per month (৳)"><Input name="baseFee" type="number" min={0} defaultValue={s.baseFee} required /></Field>
          <Field label="Fee per agent per month (৳)"><Input name="perAgentFee" type="number" min={0} defaultValue={s.perAgentFee} required /></Field>
          <Field label="Free trial days"><Input name="trialDays" type="number" min={0} max={90} defaultValue={s.trialDays} required /></Field>
          <Field label="Days to pay after an invoice"><Input name="payDays" type="number" min={1} max={60} defaultValue={s.payDays} required /></Field>
          <Field label="Suspend this many days after due date"><Input name="suspendAfterDays" type="number" min={0} max={90} defaultValue={s.suspendAfterDays} required /></Field>
          <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold"><input type="checkbox" name="autoSuspend" defaultChecked={s.autoSuspend} className="size-4 accent-teal" /> Suspend late payers automatically</label>
        </div>
      </Card>
      <Card className="flex flex-col gap-3">
        <CardTitle>Bank account vendors pay into</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Account name"><Input name="bankAccountName" defaultValue={s.bankAccountName ?? ""} /></Field>
          <Field label="Account number"><Input name="bankAccountNumber" defaultValue={s.bankAccountNumber ?? ""} /></Field>
          <Field label="Bank"><Input name="bankName" defaultValue={s.bankName ?? ""} /></Field>
          <Field label="Branch"><Input name="bankBranch" defaultValue={s.bankBranch ?? ""} /></Field>
          <Field label="Routing number"><Input name="bankRouting" defaultValue={s.bankRouting ?? ""} /></Field>
        </div>
      </Card>
      {state.ok && <Notice>{state.ok}</Notice>}
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button></div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Your password</CardTitle>
      <form ref={form} onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-3">
        <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
        <Field label="New password (10+ characters)"><Input name="next" type="password" autoComplete="new-password" minLength={10} required /></Field>
        <Field label="New password again"><Input name="confirm" type="password" autoComplete="new-password" minLength={10} required /></Field>
        {state.ok && <Notice className="sm:col-span-3">{state.ok}</Notice>}
        {state.error && <Notice tone="error" className="sm:col-span-3">{state.error}</Notice>}
        <div><Button type="submit" variant="dark" disabled={pending}>Change password</Button></div>
      </form>
    </Card>
  );
}

export type MailStatus = {
  clientId: string | null;
  hasSecret: boolean;
  gmailEmail: string | null;
  connectedAt: string | null;
  fromName: string;
  smtpUser: string | null;
  redirectUri: string;
  ownerEmail: string;
  result: string | null;
};

const RESULT: Record<string, { tone: "success" | "error"; text: string }> = {
  connected: { tone: "success", text: "Gmail is connected. Send a test email to check." },
  denied: { tone: "error", text: "Google access was not allowed, so Gmail is not connected." },
  expired: { tone: "error", text: "That attempt took too long. Click Connect Gmail again." },
  failed: { tone: "error", text: "Google refused the connection. Check the Client ID, secret and redirect URI, then try again." },
  "no-client": { tone: "error", text: "Save the Client ID and Client secret first." },
};

/** Settings → Email: Gmail API connection used for every email Followy sends. */
export function EmailSettings({ m }: { m: MailStatus }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveGmailClient, {});
  const [test, testAction, testing] = useActionState<FormState, FormData>(sendTestEmail, {});
  const result = m.result ? RESULT[m.result] : null;
  const connected = !!m.gmailEmail;
  return (
    <Card id="email" className="flex flex-col gap-3">
      <CardTitle>Email sending</CardTitle>
      <p className="m-0 text-body">
        Password links, email codes, approval, invoice and payment emails are sent from this Gmail account.
        {connected
          ? <> Now sending from <strong className="text-ink">{m.gmailEmail}</strong>.</>
          : m.smtpUser ? <> Now sending through SMTP as <strong className="text-ink">{m.smtpUser}</strong> (server settings).</> : <> <strong className="text-coral-text">Not set up yet: no emails are sent.</strong></>}
      </p>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}

      <form onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-2">
        <Field label="Google OAuth Client ID"><Input name="clientId" defaultValue={m.clientId ?? ""} placeholder="….apps.googleusercontent.com" required /></Field>
        <Field label={m.hasSecret ? "Client secret (saved; paste only to change it)" : "Client secret"}><Input name="clientSecret" type="password" autoComplete="off" placeholder={m.hasSecret ? "••••••••" : ""} /></Field>
        <Field label="Sender name"><Input name="fromName" defaultValue={m.fromName} /></Field>
        <Field label="Authorized redirect URI (add this in Google Cloud)"><Input readOnly value={m.redirectUri} onFocus={(e) => e.currentTarget.select()} /></Field>
        {state.ok && <Notice className="sm:col-span-2">{state.ok}</Notice>}
        {state.error && <Notice tone="error" className="sm:col-span-2">{state.error}</Notice>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
          {m.clientId && m.hasSecret && <a href="/email/connect" className={buttonClass("primary")}>{connected ? "Reconnect Gmail" : "Connect Gmail"}</a>}
          {connected && <Button type="button" variant="secondary" onClick={() => disconnectGmail()}>Disconnect</Button>}
        </div>
      </form>

      <form action={testAction} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <Field label="Send a test email to" className="min-w-[260px] flex-1"><Input name="to" type="email" defaultValue={m.ownerEmail} /></Field>
        <Button type="submit" variant="dark" disabled={testing}>{testing ? "Sending…" : "Send test email"}</Button>
        {test.ok && <Notice className="w-full">{test.ok}</Notice>}
        {test.error && <Notice tone="error" className="w-full">{test.error}</Notice>}
      </form>
    </Card>
  );
}
