"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Button, Card, CardTitle, EmptyState, Field, Input, Notice, Textarea, keepInputs } from "@followy/ui";
import { addOwnerNote, deleteOwnerNote, type NoteState } from "@/app/(console)/vendors/note-actions";

type Note = { id: string; body: string; author: string; when: string; ago: string };

/** Admin chat: the owner's own timeline of conversations with a brand. Never shown to the brand. */
export function AdminChat({ vendorId, notes, now }: { vendorId: string; notes: Note[]; now: string }) {
  const [state, action, pending] = useActionState<NoteState, FormData>(addOwnerNote.bind(null, vendorId), {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.savedAt) form.current?.reset(); }, [state.savedAt]);
  return (
    <Card id="admin-chat" className="flex flex-col gap-4">
      <div>
        <CardTitle>Admin chat{notes.length > 0 && ` (${notes.length})`}</CardTitle>
        <p className="m-0 mt-1 text-sm text-muted">Keep a record of every conversation with this brand. Only you can see this.</p>
      </div>
      <form ref={form} onSubmit={keepInputs(action)} className="flex flex-col gap-3">
        <Field label="What did you talk about?"><Textarea name="body" rows={3} maxLength={5000} required /></Field>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="When (Dhaka time)"><Input key={now} name="talkedAt" type="datetime-local" defaultValue={now} max={now} required /></Field>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Add to timeline"}</Button>
        </div>
        {state.error && <Notice tone="error">{state.error}</Notice>}
      </form>
      {notes.length === 0 ? <EmptyState>No conversations yet.</EmptyState> : (
        <ol className="m-0 ml-1.5 flex list-none flex-col gap-5 border-l-2 border-line p-0">
          {notes.map((n) => (
            <li key={n.id} className="relative pl-5">
              <span className="absolute -left-[7px] top-1.5 size-3 rounded-full bg-teal" aria-hidden="true" />
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <strong>{n.when}</strong><span className="text-muted">{n.ago} · {n.author}</span>
                <DeleteNote vendorId={vendorId} id={n.id} />
              </div>
              <p className="m-0 mt-1 whitespace-pre-wrap break-words">{n.body}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function DeleteNote({ vendorId, id }: { vendorId: string; id: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const link = "cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold";
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={`${link} ml-auto text-muted`}>Delete</button>;
  return (
    <span className="ml-auto flex gap-3">
      <button type="button" disabled={pending} onClick={() => start(() => deleteOwnerNote(vendorId, id))} className={`${link} text-coral-text`}>{pending ? "Deleting…" : "Delete for good"}</button>
      <button type="button" onClick={() => setAsking(false)} className={`${link} text-muted`}>Keep</button>
    </span>
  );
}
