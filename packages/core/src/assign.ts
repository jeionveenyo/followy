/**
 * Giving customers to agents.
 *
 * An agent with "Assigned only" access sees just the customers whose
 * `assignedToId` is theirs. Bulk assign comes from Today's call list (pick an
 * agent, a task type and how many) or from rows ticked in the table.
 */
import type { Channel, VendorDb } from "@followy/db";

export class AssignError extends Error {}

async function checkAgent(db: VendorDb, agentId: string | null) {
  if (agentId === null) return;
  const agent = await db.user.findUnique({ where: { id: agentId } });
  if (!agent || !agent.active) throw new AssignError("That agent is not active.");
}

/** Assign the given customers (and their open follow-ups) to one agent, or to nobody. */
export async function assignCustomers(db: VendorDb, customerIds: string[], agentId: string | null, channel: Channel | null = null) {
  await checkAgent(db, agentId);
  if (customerIds.length === 0) return 0;
  const result = await db.customer.updateMany({
    where: { id: { in: customerIds } },
    data: { assignedToId: agentId, assignedChannel: agentId ? channel : null },
  });
  await db.task.updateMany({ where: { customerId: { in: customerIds }, status: "OPEN" }, data: { assignedToId: agentId } });
  return result.count;
}
