"use client";
import { useState, useTransition } from "react";
import { Button, Input } from "@followy/ui";
import { approve, markPaid, reject, voidInvoice } from "@/app/(console)/invoices/actions";

export function ReviewButtons({ submissionId }: { submissionId: string }) {
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  if (rejecting) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? (the vendor sees this)" className="min-w-[220px] flex-1" />
        <Button size="sm" variant="danger" disabled={pending} onClick={() => start(() => reject(submissionId, reason))}>Reject</Button>
        <Button size="sm" variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={pending} onClick={() => start(() => approve(submissionId))}>{pending ? "Saving…" : "Approve"}</Button>
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => setRejecting(true)}>Reject</Button>
    </div>
  );
}

export function InvoiceButtons({ invoiceId }: { invoiceId: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-1.5">
      <Button size="sm" variant="soft" disabled={pending} onClick={() => start(() => markPaid(invoiceId, ""))}>Mark paid</Button>
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(() => voidInvoice(invoiceId))}>Void</Button>
    </div>
  );
}
