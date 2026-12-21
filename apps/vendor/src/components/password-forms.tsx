"use client";
import { useActionState } from "react";
import { Button, Field, Input, Notice, keepInputs } from "@followy/ui";
import { forgotPassword, type ForgotState } from "@/app/forgot/actions";
import { resetPassword } from "@/app/reset/actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPassword, {});
  if (state.sentTo) {
    return (
      <Notice>
        If <strong>{state.sentTo}</strong> has a Followy login, a link to choose a new password is on its way. It works for 1 hour.
        Check your spam folder if you don&apos;t see it in a few minutes.
      </Notice>
    );
  }
  return (
    <form onSubmit={keepInputs(action)} className="flex flex-col gap-4">
      <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
      {state.error && <p role="alert" className="m-0 text-sm font-medium text-coral-text">{state.error}</p>}
      <Button disabled={pending}>{pending ? "Sending…" : "Email me a link"}</Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [error, action, pending] = useActionState(resetPassword, null);
  return (
    <form onSubmit={keepInputs(action)} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Field label="New password (at least 8 characters)"><Input name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
      <Field label="Type it again"><Input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></Field>
      {error && <p role="alert" className="m-0 text-sm font-medium text-coral-text">{error}</p>}
      <Button disabled={pending}>{pending ? "Saving…" : "Save password and log in"}</Button>
    </form>
  );
}
