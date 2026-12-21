"use client";
import { useActionState } from "react";
import { Button, Field, Input, Notice, keepInputs } from "@followy/ui";
import { forgotPassword, type ForgotState } from "@/app/forgot/actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPassword, {});
  if (state.sent) return <Notice>If that is the owner email, a link to choose a new password is on its way. It works for 1 hour.</Notice>;
  return (
    <form onSubmit={keepInputs(action)} className="flex flex-col gap-4">
      <Field label="Owner email"><Input name="email" type="email" autoComplete="email" required /></Field>
      {state.error && <p role="alert" className="m-0 text-sm font-medium text-coral-text">{state.error}</p>}
      <Button disabled={pending}>{pending ? "Sending…" : "Email me a link"}</Button>
    </form>
  );
}
