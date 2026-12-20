"use client";
import { useActionState } from "react";
import { Button, Field, Input, Notice, Textarea, keepInputs } from "@followy/ui";
import { submitPayment, type PayState } from "@/app/(panel)/billing/actions";

export function PayForm({ invoiceId, today }: { invoiceId: string; today: string }) {
  const [state, action, pending] = useActionState<PayState, FormData>(submitPayment, {});
  if (state.ok) return <Notice>{state.ok}</Notice>;
  return (
    <form onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Field label="Transaction / reference no.">
        <Input name="reference" required maxLength={120} placeholder="e.g. FT2612200123" />
      </Field>
      <Field label="Paid on">
        <Input name="paidOn" type="date" defaultValue={today} max={today} required />
      </Field>
      <Field label="Payment screenshot (PNG, JPG or PDF, max 3 MB)" className="sm:col-span-2">
        <Input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required />
      </Field>
      <Field label="Note (optional)" className="sm:col-span-2">
        <Textarea name="note" rows={2} maxLength={500} />
      </Field>
      {state.error && <Notice tone="error" className="sm:col-span-2">{state.error}</Notice>}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Submit payment"}</Button>
      </div>
    </form>
  );
}
