"use server";
import { revalidatePath } from "next/cache";
import { adminDb } from "@followy/db";
import { fromDhakaInput } from "@followy/ui";
import { requireOwner } from "@/lib/session";

export type NoteState = { error?: string; savedAt?: number };

/** Admin chat: write down what was said to a brand. The brand never sees it. */
export async function addOwnerNote(vendorId: string, _prev: NoteState, form: FormData): Promise<NoteState> {
  const owner = await requireOwner();
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write what you talked about." };
  if (body.length > 5000) return { error: "Keep it under 5,000 characters." };
  const talkedAt = fromDhakaInput(String(form.get("talkedAt") ?? "")) ?? new Date();
  if (talkedAt.getTime() > Date.now() + 5 * 60_000) return { error: "The time of the conversation can't be in the future." };
  await adminDb().ownerNote.create({ data: { vendorId, body, talkedAt, author: owner.name } });
  revalidatePath(`/vendors/${vendorId}`);
  return { savedAt: Date.now() };
}

export async function deleteOwnerNote(vendorId: string, noteId: string): Promise<void> {
  await requireOwner();
  await adminDb().ownerNote.deleteMany({ where: { id: noteId, vendorId } });
  revalidatePath(`/vendors/${vendorId}`);
}
