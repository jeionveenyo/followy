import Link from "next/link";
import { Badge, TableBox, shortDate, taka } from "@followy/ui";
import type { VendorRow } from "@/lib/vendors";

const STATUS_COLOR: Record<string, string> = { TRIAL: "#B7791F", ACTIVE: "#0E7C6B", SUSPENDED: "#E0483A", CANCELLED: "#64748B" };

export function VendorTable({ vendors }: { vendors: VendorRow[] }) {
  return (
    <TableBox minWidth={960}>
      <thead>
        <tr><th>Vendor</th><th>Status</th><th>Customers</th><th>Agents</th><th>Monthly fee</th><th>Last invoice</th><th>Joined</th></tr>
      </thead>
      <tbody>
        {vendors.map((v) => (
          <tr key={v.id}>
            <th scope="row">
              <Link href={`/vendors/${v.id}`} className="flex flex-col">
                <strong className="text-teal">{v.name}</strong>
                <span className="text-xs font-normal text-muted">{v.contactEmail}</span>
              </Link>
            </th>
            <td><Badge color={STATUS_COLOR[v.status]}>{v.status.toLowerCase()}</Badge></td>
            <td>{v.customerCount.toLocaleString("en-IN")}</td>
            <td>{v.agentCount}</td>
            <td>{taka(v.monthlyFee)}</td>
            <td>{v.lastInvoice ? `${v.lastInvoice.number} · ${v.lastInvoice.status.toLowerCase()}` : "—"}</td>
            <td>{shortDate(v.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </TableBox>
  );
}
