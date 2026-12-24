"use client";
import { useState, useTransition } from "react";
import { Button, Card, CardTitle, Field, Input, Modal, Notice } from "@followy/ui";
import { approveVendor, declineVendor, deleteVendor, extendTrial, holdVendor, resetVendorPassword, resumeVendor, type DeleteVendorResult } from "@/app/(console)/vendors/actions";

type Props = { id: string; name: string; status: string; canExtend: boolean };

export function VendorActions({ id, name, status, canExtend }: Props) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [reset, setReset] = useState<{ email: string; password: string } | null>(null);
  const [del, setDel] = useState(false);

  if (status === "PENDING" || status === "REJECTED") {
    const rejected = status === "REJECTED";
    return (
      <Card className={`flex flex-col gap-3 ${rejected ? "" : "border-amber"}`}>
        <CardTitle>{rejected ? "You declined this sign-up" : "New sign-up waiting for your approval"}</CardTitle>
        <p className="m-0 text-body">
          {rejected
            ? "It is kept here as rejected and the brand can't use Followy. You can still approve it, or delete it for good."
            : "This brand signed up on the website. Approve it to give them access; their free trial starts the moment you approve. Decline keeps the sign-up here as rejected. Delete removes it from the database for good."}
        </p>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending} onClick={() => start(async () => { await approveVendor(id); setMsg({ tone: "success", text: "Approved. The brand can log in and their free trial has started." }); })}>{rejected ? "Approve after all" : "Approve"}</Button>
          {!rejected && <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const e = await declineVendor(id); setMsg(e ? { tone: "error", text: e } : null); })}>Decline</Button>}
          <Button variant="danger" disabled={pending} onClick={() => setDel(true)}>Delete</Button>
        </div>
        {del && <DeleteModal id={id} name={name} signup onClose={() => setDel(false)} />}
      </Card>
    );
  }

  const paused = status === "SUSPENDED" || status === "ON_HOLD" || status === "CANCELLED";
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Manage access</CardTitle>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="flex flex-wrap gap-2">
        {paused && (
          <Button disabled={pending} onClick={() => start(async () => { await resumeVendor(id); setMsg({ tone: "success", text: "Access turned back on. Late invoices get a fresh payment window before the account can be paused again." }); })}>Turn access on</Button>
        )}
        {status !== "ON_HOLD" && status !== "CANCELLED" && (
          <Button variant="secondary" disabled={pending} onClick={() => start(async () => { await holdVendor(id); setMsg({ tone: "success", text: "On hold. When anyone from this brand logs in, they see that the account is on hold. No new invoices are issued until you turn access on." }); })}>Put on hold</Button>
        )}
        {canExtend && !paused && (
          <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const e = await extendTrial(id, 7); setMsg(e ? { tone: "error", text: e } : { tone: "success", text: "Trial extended by 7 days." }); })}>Extend trial 7 days</Button>
        )}
        <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await resetVendorPassword(id); if (r) setReset(r); else setMsg({ tone: "error", text: "This vendor has no admin login." }); })}>Reset admin password</Button>
        <Button variant="danger" onClick={() => setDel(true)}>Delete vendor</Button>
      </div>
      {reset && (
        <Notice tone="info">
          New temporary password for {reset.email}: <strong className="font-mono text-base">{reset.password}</strong>. It is shown only once; share it with the brand admin.
        </Notice>
      )}
      {del && <DeleteModal id={id} name={name} onClose={() => setDel(false)} />}
    </Card>
  );
}

/** Confirms a permanent delete. A real brand's name must be typed; a sign-up only needs the click. */
function DeleteModal({ id, name, signup = false, onClose }: { id: string; name: string; signup?: boolean; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState("");
  const [failed, setFailed] = useState<DeleteVendorResult | null>(null);
  // On success the server action redirects to the vendor list.
  const remove = (skipMeta: boolean) => start(async () => { const r = await deleteVendor(id, confirm, skipMeta); if (r) setFailed(r); });
  return (
    <Modal
      title={`Delete ${name}?`}
      subtitle={signup ? "This removes the sign-up and its login from the database for good. It can't be undone." : "This removes the brand, its agents, customers, orders and invoices for good. It can't be undone."}
      onClose={onClose}
    >
      {!signup && (
        <Field label={<>Type <strong>{name}</strong> to confirm</>}>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
        </Field>
      )}
      {failed && <Notice tone="error">{failed.error}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        {failed?.metaFailed && <Button variant="secondary" disabled={pending} onClick={() => remove(true)}>Delete without telling Meta</Button>}
        <Button variant="danger" disabled={pending || (!signup && confirm.trim() !== name)} onClick={() => remove(false)}>{pending ? "Deleting…" : failed?.metaFailed ? "Try again" : "Delete for good"}</Button>
      </div>
    </Modal>
  );
}
