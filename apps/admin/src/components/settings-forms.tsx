"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button, Card, CardTitle, Field, Input, Notice, keepInputs } from "@followy/ui";
import { changePassword, saveSettings, type FormState } from "@/app/(console)/settings/actions";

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
