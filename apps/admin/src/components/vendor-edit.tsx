"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Modal, Notice, keepInputs } from "@followy/ui";
import { approveVendor, updateVendorDetails, type EditVendorState } from "@/app/(console)/vendors/actions";

type V = { id: string; name: string; contactEmail: string; contactPhone: string | null; loginEmail: string | null };

export function EditVendorButton({ v }: { v: V }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Edit details</Button>
      {open && <EditVendorModal v={v} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditVendorModal({ v, onClose }: { v: V; onClose: () => void }) {
  const [state, action, pending] = useActionState<EditVendorState, FormData>(updateVendorDetails.bind(null, v.id), {});
  return (
    <Modal title="Edit brand details" subtitle="These are the brand's account details. Customer data can't be seen or changed here." onClose={onClose}>
      <form onSubmit={keepInputs(action)} className="flex flex-col gap-3">
        <Field label="Brand name"><Input name="name" defaultValue={v.name} required maxLength={80} /></Field>
        <Field label="Contact email"><Input name="contactEmail" type="email" defaultValue={v.contactEmail} required /></Field>
        <Field label="Mobile number"><Input name="contactPhone" type="tel" defaultValue={v.contactPhone ?? ""} placeholder="01XXXXXXXXX" required /></Field>
        {v.loginEmail && <p className="m-0 text-sm text-muted">The admin still logs in with {v.loginEmail}. To give them a new password, use Reset admin password.</p>}
        {state.error && <Notice tone="error">{state.error}</Notice>}
        {state.saved && <Notice>Saved.</Notice>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{state.saved ? "Close" : "Cancel"}</Button>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Approve button for a sign-up, right in the vendor list. */
export function ApproveInline({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button size="sm" disabled={pending} aria-label={`Approve ${name}`} onClick={() => start(async () => { await approveVendor(id); router.refresh(); })}>
      {pending ? "Approving…" : "Approve"}
    </Button>
  );
}
