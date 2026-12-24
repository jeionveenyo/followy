"use client";
import { useActionState } from "react";
import { Button, Field, Input, keepInputs } from "@followy/ui";

type Props = { action: (prev: string | null, form: FormData) => Promise<string | null> };

export function SignupForm({ action }: Props) {
  const [error, formAction, pending] = useActionState(action, null);
  return (
    <form onSubmit={keepInputs(formAction)} className="flex flex-col gap-4">
      <Field label="Brand name"><Input name="brandName" required /></Field>
      <Field label="Your name"><Input name="adminName" required autoComplete="name" /></Field>
      <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
      <Field label="Mobile number"><Input name="phone" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" autoComplete="tel" required /></Field>
      <Field label="Facebook page or website link">
        <Input name="website" inputMode="url" autoCapitalize="none" placeholder="facebook.com/yourbrand" maxLength={300} required />
        <span className="text-xs font-normal text-muted">We check this link before approving your account.</span>
      </Field>
      <Field label="Password"><Input name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
      <label className="flex items-start gap-2 text-sm text-body"><input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-teal" /> <span>I agree to the <a href="/terms" target="_blank">Terms</a> and <a href="/privacy" target="_blank">Privacy policy</a>.</span></label>
      {error && <p role="alert" className="m-0 font-medium text-coral-text">{error}</p>}
      <Button disabled={pending}>{pending ? "Creating your account…" : "Start free trial"}</Button>
      <p className="m-0 text-center text-xs text-muted">7 days free. No card needed. Then pay monthly by bank transfer.</p>
    </form>
  );
}
