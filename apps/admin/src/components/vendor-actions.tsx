"use client";
import { useState, useTransition } from "react";
import { Button, Card, CardTitle, Field, Input, Modal, Notice } from "@followy/ui";
import { approveVendor, declineVendor, deleteVendor, extendTrial, resetVendorPassword, setVendorStatus } from "@/app/(console)/vendors/actions";

type Props = { id: string; name: string; status: string; canExtend: boolean };

export function VendorActions({ id, name, status, canExtend }: Props) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [reset, setReset] = useState<{ email: string; password: string } | null>(null);
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [delError, setDelError] = useState("");

  if (status === "PENDING") {
    return (
      <Card className="flex flex-col gap-3 border-amber">
        <CardTitle>New sign-up waiting for your approval</CardTitle>
        <p className="m-0 text-body">This brand signed up on the website. Approve it to give them access; their free trial starts the moment you approve.</p>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending} onClick={() => start(async () => { await approveVendor(id); setMsg({ tone: "success", text: "Approved. The brand can log in and their free trial has started." }); })}>Approve</Button>
          <Button variant="danger" disabled={pending} onClick={() => { if (window.confirm(`Decline ${name}? The sign-up and its login are removed.`)) start(async () => { const e = await declineVendor(id); if (e) setMsg({ tone: "error", text: e }); }); }}>Decline</Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Manage access</CardTitle>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="flex flex-wrap gap-2">
        {status === "SUSPENDED" || status === "CANCELLED" ? (
          <Button disabled={pending} onClick={() => start(async () => { await setVendorStatus(id, "ACTIVE"); setMsg({ tone: "success", text: "Access turned back on. Unpaid invoices get a fresh payment window before the account can be paused again." }); })}>Turn access on</Button>
        ) : (
          <Button variant="secondary" disabled={pending} onClick={() => start(async () => { await setVendorStatus(id, "SUSPENDED"); setMsg({ tone: "success", text: "Vendor suspended. Their team can only open Billing." }); })}>Suspend</Button>
        )}
        {canExtend && (
          <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const e = await extendTrial(id, 7); setMsg(e ? { tone: "error", text: e } : { tone: "success", text: "Trial extended by 7 days." }); })}>Extend trial 7 days</Button>
        )}
        <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await resetVendorPassword(id); if (r) setReset(r); else setMsg({ tone: "error", text: "This vendor has no admin login." }); })}>Reset admin password</Button>
        <Button variant="danger" onClick={() => { setConfirm(""); setDelError(""); setDel(true); }}>Delete vendor</Button>
      </div>
      {reset && (
        <Notice tone="info">
          New temporary password for {reset.email}: <strong className="font-mono text-base">{reset.password}</strong>. It is shown only once; share it with the brand admin.
        </Notice>
      )}
      {del && (
        <Modal title={`Delete ${name}?`} subtitle="This removes the brand, its agents, customers, orders and invoices for good. It can't be undone." onClose={() => setDel(false)}>
          <Field label={<>Type <strong>{name}</strong> to confirm</>}>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
          </Field>
          {delError && <Notice tone="error">{delError}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDel(false)}>Cancel</Button>
            <Button variant="danger" disabled={pending || confirm.trim() !== name} onClick={() => start(async () => { const e = await deleteVendor(id, confirm); if (e) setDelError(e); })}>Delete for good</Button>
          </div>
        </Modal>
      )}
    </Card>
  );
}
