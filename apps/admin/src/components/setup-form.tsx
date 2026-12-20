"use client";
import { useActionState } from "react";
import { Button, Field, Input, keepInputs } from "@followy/ui";
import { setupPassword } from "@/app/setup/actions";

export function SetupForm({ token }: { token: string }) {
  const [error, action, pending] = useActionState(setupPassword, null);
  return (
    <form onSubmit={keepInputs(action)} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Field label="New password (at least 10 characters)"><Input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <Field label="Type it again"><Input name="confirm" type="password" autoComplete="new-password" minLength={10} required /></Field>
      {error && <p role="alert" className="m-0 text-sm font-medium text-coral-text">{error}</p>}
      <Button disabled={pending}>{pending ? "Saving…" : "Save password and log in"}</Button>
    </form>
  );
}
