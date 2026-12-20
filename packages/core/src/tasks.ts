/**
 * Scheduled follow-ups and reminders (the per-customer timers).
 */
import type { Channel, TaskReason, VendorDb, VendorKey } from "@followy/db";

export async function scheduleTask(
  db: VendorDb,
  vendorId: string,
  customerId: string,
  rule: { reason: TaskReason; after: number },
  options: { channel?: Channel; assignedToId?: string | null; note?: string | null; key?: VendorKey } = {},
) {
  const dueAt = new Date(Date.now() + rule.after);
  return addTask(db, vendorId, customerId, { reason: rule.reason, dueAt, ...options });
}

export async function addTask(
  db: VendorDb,
  vendorId: string,
  customerId: string,
  input: { reason: TaskReason; dueAt: Date; channel?: Channel; assignedToId?: string | null; note?: string | null; key?: VendorKey },
) {
  // New tasks go to the customer's agent unless someone else is named.
  const assignedToId =
    input.assignedToId !== undefined
      ? input.assignedToId
      : ((await db.customer.findUnique({ where: { id: customerId }, select: { assignedToId: true } }))?.assignedToId ?? null);
  const task = await db.task.create({
    data: {
      vendorId,
      customerId,
      reason: input.reason,
      dueAt: input.dueAt,
      channel: input.channel ?? "CALL",
      assignedToId,
      noteEnc: input.key && input.note ? input.key.encrypt(input.note) : null,
    },
  });
  await refreshNextFollowUp(db, customerId);
  return task;
}

/** Close every open task due by `until` (the agent just handled the customer). */
export async function completeDueTasks(db: VendorDb, customerId: string, until: Date) {
  await db.task.updateMany({
    where: { customerId, status: "OPEN", dueAt: { lte: until } },
    data: { status: "DONE", completedAt: new Date() },
  });
}

/** Keep Customer.nextFollowUpAt equal to its earliest open task. */
export async function refreshNextFollowUp(db: VendorDb, customerId: string) {
  const next = await db.task.findFirst({
    where: { customerId, status: "OPEN" },
    orderBy: { dueAt: "asc" },
    select: { dueAt: true },
  });
  await db.customer.update({ where: { id: customerId }, data: { nextFollowUpAt: next?.dueAt ?? null } });
}

/** End of today in Bangladesh time (UTC+6), as a UTC Date. */
export function endOfTodayDhaka(now = new Date()): Date {
  const dhaka = new Date(now.getTime() + 6 * 3_600_000);
  dhaka.setUTCHours(23, 59, 59, 999);
  return new Date(dhaka.getTime() - 6 * 3_600_000);
}
