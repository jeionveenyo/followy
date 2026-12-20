/**
 * Logging a call / SMS / email with a customer (the "Update" popup).
 */
import type { Channel, Mood, Outcome, VendorDb, VendorKey } from "@followy/db";
import { followUpForOutcome } from "./rules.ts";
import { refreshNextFollowUp, scheduleTask } from "./tasks.ts";

export type FollowUpInput = {
  customerId: string;
  agentId: string;
  channel: Channel;
  outcome: Outcome;
  mood?: Mood | null;
  note?: string | null;
  /** When the agent picks the next follow-up by hand. */
  nextFollowUpAt?: Date | null;
};

export async function logFollowUp(db: VendorDb, key: VendorKey, vendorId: string, input: FollowUpInput) {
  const followUp = await db.followUp.create({
    data: {
      vendorId,
      customerId: input.customerId,
      agentId: input.agentId,
      channel: input.channel,
      outcome: input.outcome,
      mood: input.mood ?? null,
      noteEnc: key.encrypt(input.note),
    },
  });

  // Anything that was due for this customer is now done.
  await db.task.updateMany({
    where: { customerId: input.customerId, status: "OPEN", dueAt: { lte: new Date() } },
    data: { status: "DONE", completedAt: new Date() },
  });

  await db.customer.update({
    where: { id: input.customerId },
    data: { lastFollowUpAt: followUp.createdAt, ...(input.mood ? { lastMood: input.mood } : {}) },
  });

  if (input.nextFollowUpAt) {
    await db.task.create({
      data: { vendorId, customerId: input.customerId, reason: "MANUAL", dueAt: input.nextFollowUpAt, assignedToId: input.agentId },
    });
    await refreshNextFollowUp(db, input.customerId);
  } else {
    const auto = followUpForOutcome(input.outcome);
    if (auto) await scheduleTask(db, vendorId, input.customerId, auto, { assignedToId: input.agentId });
    else await refreshNextFollowUp(db, input.customerId);
  }

  return followUp;
}
