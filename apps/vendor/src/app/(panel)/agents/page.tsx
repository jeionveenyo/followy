import { EmptyState, PageHeader, TableBox, relative } from "@followy/ui";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Agents" };

export default async function AgentsPage() {
  const { db } = await adminContext();
  const agents = await db.user.findMany({
    where: { role: "AGENT" },
    orderBy: { name: "asc" },
    include: { _count: { select: { tasksAssigned: { where: { status: "OPEN" } }, followUps: true } } },
  });
  return (
    <>
      <PageHeader title="Agents" subtitle="Your team, their open follow-ups and access. Each active agent adds ৳200 a month." />
      {agents.length === 0 ? (
        <EmptyState>No agents yet.</EmptyState>
      ) : (
        <TableBox minWidth={760}>
          <thead><tr><th>Name</th><th>Email</th><th>Open follow-ups</th><th>Logged contacts</th><th>Last login</th><th>Status</th></tr></thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.id}>
                <th scope="row">{a.name}</th>
                <td>{a.email}</td>
                <td>{a._count.tasksAssigned}</td>
                <td>{a._count.followUps}</td>
                <td>{relative(a.lastLoginAt)}</td>
                <td>{a.active ? "Active" : "Disabled"}</td>
              </tr>
            ))}
          </tbody>
        </TableBox>
      )}
      <p className="text-xs text-muted">Inviting agents and editing their access comes in a later step.</p>
    </>
  );
}
