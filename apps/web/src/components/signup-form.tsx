"use client";
import { useActionState } from "react";
import { Button, Field, Input } from "@followy/ui";

type Props = { action: (prev: string | null, form: FormData) => Promise<string | null> };

export function SignupForm({ action }: Props) {
  const [error, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field label="Brand name"><Input name="brandName" required /></Field>
      <Field label="Your name"><Input name="adminName" required autoComplete="name" /></Field>
      <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
      <Field label="Mobile number (optional)"><Input name="phone" inputMode="tel" placeholder="01XXXXXXXXX" /></Field>
      <Field label="Password"><Input name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
      {error && <p role="alert" className="font-medium text-[#B42318]">{error}</p>}
      <Button disabled={pending}>{pending ? "Creating your account…" : "Start free trial"}</Button>
      <p className="text-center text-xs text-muted">14 days free. No card needed.</p>
    </form>
  );
}
