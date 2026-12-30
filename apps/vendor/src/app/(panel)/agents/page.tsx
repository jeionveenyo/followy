import { endOfTodayDhaka, getSettingsForVendor } from "@/lib/data/agents";
import { adminContext } from "@/lib/require-admin";
import { AgentsView } from "@/components/agents-view";

export const metadata = { title: "Agents" };

export default async function AgentsPage() {
  const { db } = await adminContext();
  const now = new Date();
  const dayStart = new Date(endOfTodayDhaka(now).getTime() - 86_400_000 + 1);
  const [agents, settings, calls, orders, missed, assigned, moods] = await Promise.all([
    db.user.findMany({ where: { role: "AGENT" }, orderBy: [{ active: "desc" }, { name: "asc" }] }),
    getSettingsForVendor(db),
    db.followUp.groupBy({ by: ["agentId"], where: { createdAt: { gte: dayStart }, outcome: { notIn: ["NOTE", "HISTORY", "LEVEL", "STARTED"] } }, _count: true }),
    db.order.groupBy({ by: ["createdById"], where: { createdAt: { gte: dayStart } }, _count: true }),
    db.task.groupBy({ by: ["assignedToId"], where: { status: "OPEN", dueAt: { lte: now } }, _count: true }),
    db.customer.groupBy({ by: ["assignedToId"], _count: true }),
    db.followUp.groupBy({ by: ["agentId", "mood"], where: { createdAt: { gte: new Date(now.getTime() - 7 * 86_400_000) }, mood: { not: null } }, _count: true }),
  ]);
  const count = (rows: Array<{ _count: number } & Record<string, unknown>>, field: string, id: string) => rows.find((r) => r[field] === id)?._count ?? 0;
  const moodOf = (id: string) => {
    const mine = moods.filter((m) => m.agentId === id).sort((a, b) => b._count - a._count);
    if (!mine.length) return "—";
    const top = mine[0]!.mood!;
    return top === "HAPPY" ? "Mostly happy" : top === "NEUTRAL" ? "Mixed" : "Often upset";
  };
  return (
    <AgentsView
      baseFee={settings.baseFee}
      perAgent={settings.perAgentFee}
      agents={agents.map((a) => ({
        id: a.id, name: a.name, email: a.email, active: a.active, permissions: a.permissions,
        assigned: count(assigned, "assignedToId", a.id),
        calls: count(calls, "agentId", a.id),
        missed: count(missed, "assignedToId", a.id),
        orders: count(orders, "createdById", a.id),
        mood: moodOf(a.id),
      }))}
    />
  );
}
