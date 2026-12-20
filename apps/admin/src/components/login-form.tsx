"use client";
import { useActionState } from "react";
import { Button, Field, Input, keepInputs } from "@followy/ui";

type Props = { action: (prev: string | null, form: FormData) => Promise<string | null> };

/** Email + password form shared look for vendor sign-in. */
export function LoginForm({ action }: Props) {
  const [error, formAction, pending] = useActionState(action, null);
  return (
    <form onSubmit={keepInputs(formAction)} className="flex flex-col gap-4">
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-coral-text">{error}</p>}
      <Button disabled={pending}>{pending ? "Signing in…" : "Log in"}</Button>
    </form>
  );
}
