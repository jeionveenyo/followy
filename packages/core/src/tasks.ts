/**
 * Scheduled follow-ups (the per-customer timers).
 */
import type { Channel, TaskReason, VendorDb } from "@followy/db";

export async function scheduleTask(
  db: VendorDb,
  vendorId: string,
  customerId: string,
  rule: { reason: TaskReason; after: number },
  options: { channel?: Channel; assignedToId?: string | null } = {},
) {
  const dueAt = new Date(Date.now() + rule.after);
  const task = await db.task.create({
    data: { vendorId, customerId, reason: rule.reason, dueAt, ...options },
  });
  await refreshNextFollowUp(db, customerId);
  return task;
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

/**
 * Give an agent the next `count` customers from a list (Today's call list →
 * Assign). Returns how many tasks were assigned.
 */
export async function assignTasks(db: VendorDb, taskIds: string[], agentId: string, count: number) {
  const ids = taskIds.slice(0, Math.max(0, count));
  const result = await db.task.updateMany({ where: { id: { in: ids }, status: "OPEN" }, data: { assignedToId: agentId } });
  return result.count;
}
