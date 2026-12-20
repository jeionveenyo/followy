"use client";
import { useActionState, useState } from "react";
import { Button, Field, Input, Modal, Notice, keepInputs } from "@followy/ui";
import { addVendor, type AddVendorState } from "@/app/(console)/vendors/actions";

export function AddVendorButton({ trialDays, vendorUrl }: { trialDays: number; vendorUrl: string }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <Button onClick={() => { setKey((k) => k + 1); setOpen(true); }}>+ Give a vendor access</Button>
      {open && <AddVendorModal key={key} trialDays={trialDays} vendorUrl={vendorUrl} onClose={() => setOpen(false)} />}
    </>
  );
}

function AddVendorModal({ trialDays, vendorUrl, onClose }: { trialDays: number; vendorUrl: string; onClose: () => void }) {
  const [state, action, pending] = useActionState<AddVendorState, FormData>(addVendor, {});
  if (state.done) {
    return (
      <Modal title="Vendor added" subtitle="Share these login details with the brand. The password is shown only once." onClose={onClose}>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-lg bg-sand p-4">
          <dt className="text-body">Brand</dt><dd className="m-0 font-semibold">{state.done.name}</dd>
          <dt className="text-body">Login page</dt><dd className="m-0 font-semibold break-all">{vendorUrl}/login</dd>
          <dt className="text-body">Email</dt><dd className="m-0 font-semibold break-all">{state.done.email}</dd>
          <dt className="text-body">Temporary password</dt><dd className="m-0 font-mono text-base font-bold">{state.done.password}</dd>
        </dl>
        <Notice tone="info">Ask them to change the password from Settings → My account after logging in.</Notice>
        <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
      </Modal>
    );
  }
  return (
    <Modal title="Give a vendor access" subtitle={`The free trial starts today. Default ${trialDays} days.`} onClose={onClose}>
      <form onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-2">
        <Field label="Brand name" className="sm:col-span-2"><Input name="name" required maxLength={80} /></Field>
        <Field label="Admin's name"><Input name="adminName" required maxLength={80} /></Field>
        <Field label="Admin's email"><Input name="email" type="email" required /></Field>
        <Field label="Mobile number"><Input name="phone" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" required /></Field>
        <Field label="Free trial days"><Input name="trialDays" type="number" min={0} max={90} defaultValue={trialDays} /></Field>
        {state.error && <Notice tone="error" className="sm:col-span-2">{state.error}</Notice>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add vendor"}</Button>
        </div>
      </form>
    </Modal>
  );
}
