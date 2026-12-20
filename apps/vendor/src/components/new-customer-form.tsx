"use client";
import { useActionState, useRef } from "react";
import { Button, Field, Input } from "@followy/ui";

type Props = {
  action: (prev: string | null, form: FormData) => Promise<string | null>;
  levels: Array<{ id: string; name: string; isDefault: boolean }>;
};

const DIVISIONS = ["Dhaka", "Chattogram", "Khulna", "Rajshahi", "Barishal", "Sylhet", "Rangpur", "Mymensingh"];

export function NewCustomerForm({ action, levels }: Props) {
  const [error, formAction, pending] = useActionState(action, null);
  // The customer ID is based on whichever contact the agent fills in first.
  const enteredFirst = useRef<"PHONE" | "EMAIL" | "">("");
  const mark = (kind: "PHONE" | "EMAIL") => () => {
    if (!enteredFirst.current) enteredFirst.current = kind;
  };

  return (
    <form
      action={(form) => {
        form.set("enteredFirst", enteredFirst.current || "PHONE");
        return formAction(form);
      }}
      className="grid gap-4 md:grid-cols-2"
    >
      <Field label="Name"><Input name="name" required /></Field>
      <Field label="Priority Level">
        <select name="priorityLevelId" defaultValue={levels.find((l) => l.isDefault)?.id} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal">
          {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </Field>
      <Field label="Phone"><Input name="phone" inputMode="tel" placeholder="01XXXXXXXXX" onInput={mark("PHONE")} /></Field>
      <Field label="Email"><Input name="email" type="email" onInput={mark("EMAIL")} /></Field>
      <Field label="Division">
        <select name="division" defaultValue="" className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal">
          <option value="">Choose…</option>
          {DIVISIONS.map((d) => <option key={d}>{d}</option>)}
        </select>
      </Field>
      <Field label="District"><Input name="district" /></Field>
      <div className="md:col-span-2"><Field label="Address"><Input name="address" /></Field></div>
      {error && <p role="alert" className="font-medium text-[#B42318] md:col-span-2">{error}</p>}
      <p className="text-xs text-muted md:col-span-2">If this phone or email is already saved, the details go to that customer. No new ID is made.</p>
      <div><Button disabled={pending}>{pending ? "Saving…" : "Save customer"}</Button></div>
    </form>
  );
}
