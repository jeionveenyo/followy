"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button, Card, CardTitle, Field, Input, Notice, keepInputs } from "@followy/ui";
import { changeMyPassword, saveBrand, type FormState } from "@/app/(panel)/settings/actions";

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeMyPassword, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>My account</CardTitle>
      <p className="m-0 text-body">Signed in as <strong className="text-ink">{email}</strong></p>
      <form ref={form} onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-3">
        <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
        <Field label="New password (8+ characters)"><Input name="next" type="password" autoComplete="new-password" minLength={8} required /></Field>
        <Field label="New password again"><Input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></Field>
        {state.ok && <Notice className="sm:col-span-3">{state.ok}</Notice>}
        {state.error && <Notice tone="error" className="sm:col-span-3">{state.error}</Notice>}
        <div><Button type="submit" disabled={pending}>Change password</Button></div>
      </form>
    </Card>
  );
}

type Brand = { name: string; contactEmail: string; contactPhone: string | null; address: string | null; website: string | null };

export function BrandForm({ brand }: { brand: Brand }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveBrand, {});
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Business profile</CardTitle>
      <form onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-2">
        <Field label="Brand name"><Input name="name" defaultValue={brand.name} required maxLength={80} /></Field>
        <Field label="Contact email"><Input name="contactEmail" type="email" defaultValue={brand.contactEmail} required /></Field>
        <Field label="Contact phone"><Input name="contactPhone" type="tel" defaultValue={brand.contactPhone ?? ""} /></Field>
        <Field label="Website or Facebook page"><Input name="website" defaultValue={brand.website ?? ""} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input name="address" defaultValue={brand.address ?? ""} /></Field>
        {state.ok && <Notice className="sm:col-span-2">{state.ok}</Notice>}
        {state.error && <Notice tone="error" className="sm:col-span-2">{state.error}</Notice>}
        <div><Button type="submit" disabled={pending}>Save</Button></div>
      </form>
    </Card>
  );
}
