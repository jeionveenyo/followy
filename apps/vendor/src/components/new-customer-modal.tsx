"use client";
/** New customer popup (UI canvas): the contact typed first becomes the ID; duplicates merge. */
import { useEffect, useState, useTransition } from "react";
import { Button, Field, Input, Modal, Notice, Select } from "@followy/ui";
import { checkDuplicate, createCustomer } from "@/app/(panel)/customers/actions";
import { DIVISIONS } from "./labels";
import type { Level } from "./update-modal";

type Dup = Awaited<ReturnType<typeof checkDuplicate>>;

export function NewCustomerModal({ levels, onClose, onSaved }: { levels: Array<Level & { isDefault?: boolean }>; onClose: () => void; onSaved: (message: string, id: string) => void }) {
  const [primary, setPrimary] = useState("");
  const [secondary, setSecondary] = useState("");
  const [name, setName] = useState("");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [levelId, setLevelId] = useState(levels.find((l) => l.isDefault)?.id ?? levels[0]?.id ?? "");
  const [dup, setDup] = useState<Dup>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const value = primary.trim();
    if (value.replace(/\D/g, "").length < 6 && !value.includes("@")) return setDup(null);
    const t = setTimeout(() => checkDuplicate(value).then(setDup), 300);
    return () => clearTimeout(t);
  }, [primary]);

  function save() {
    setError(null);
    start(async () => {
      const r = await createCustomer({ primary, secondary, name, division, district, address, priorityLevelId: levelId });
      if (r.ok) onSaved(r.message, r.id);
      else setError(r.error);
    });
  }

  return (
    <Modal title="New customer" onClose={onClose}>
      <p className="m-0 text-[13px] text-body">Whichever you enter first, phone or email, becomes the customer ID. The same phone or email never creates a second ID.</p>
      <label className="flex flex-col gap-1.5 font-semibold">Primary: phone or email
        <Input value={primary} onChange={(e) => setPrimary(e.target.value)} placeholder="e.g. 01711-234567" autoFocus />
      </label>
      {dup && (
        <div role="alert" className="rounded-[10px] border border-[#F5D58C] bg-[#FDF5E2] p-3 text-[13px] text-amber-text">
          A customer with this {dup.kind} already exists: {dup.name} ({dup.label}). No new ID will be created. Everything is added to the existing profile.
        </div>
      )}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 font-semibold">Name<Input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 font-semibold">Secondary (optional)<Input value={secondary} onChange={(e) => setSecondary(e.target.value)} placeholder="Email or phone" /></label>
        <label className="flex flex-col gap-1.5 font-semibold">Division
          <Select value={division} onChange={(e) => setDivision(e.target.value)}>{DIVISIONS.map((d) => <option key={d}>{d}</option>)}</Select>
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">District<Input value={district} onChange={(e) => setDistrict(e.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-1.5 font-semibold">Address<Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="As the customer wrote it" /></label>
      <Field label="Priority Level">
        <Select value={levelId} onChange={(e) => setLevelId(e.target.value)}>{levels.map((l) => <option key={l.id} value={l.id}>{l.name} customer</option>)}</Select>
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" onClick={save} disabled={pending}>{pending ? "Saving…" : dup ? "Add to existing profile" : "Create customer"}</Button>
      </div>
    </Modal>
  );
}
