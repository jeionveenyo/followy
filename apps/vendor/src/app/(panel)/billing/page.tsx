import { BILLING_TONE_STYLE, billingState, monthlyFee } from "@followy/core";
import Link from "next/link";
import { Card, CardTitle, Chip, EmptyState, Notice, PageHeader, RowLink, StatGrid, StatTile, TableBox, shortDate, taka } from "@followy/ui";
import { PayForm } from "@/components/pay-form";
import { adminContext } from "@/lib/require-admin";

export const metadata = { title: "Billing" };

const INVOICE_STYLE: Record<string, { bg: string; fg: string }> = {
  PAID: BILLING_TONE_STYLE.paid,
  DUE: BILLING_TONE_STYLE.due,
  OVERDUE: BILLING_TONE_STYLE.overdue,
  VOID: BILLING_TONE_STYLE.trial,
};
const REVIEW_LABEL = { SUBMITTED: "Pending review", APPROVED: "Approved", REJECTED: "Rejected" } as const;
const REVIEW_STYLE = { SUBMITTED: BILLING_TONE_STYLE.review, APPROVED: BILLING_TONE_STYLE.paid, REJECTED: BILLING_TONE_STYLE.overdue };

export default async function BillingPage() {
  const { db, vendor } = await adminContext({ allowSuspended: true });
  const [settings, agentCount, invoices, submissions] = await Promise.all([
    db.platformSettings.findUnique({ where: { id: 1 } }),
    db.user.count({ where: { role: "AGENT", active: true } }),
    db.invoice.findMany({ orderBy: { periodStart: "desc" } }),
    db.paymentSubmission.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, invoiceId: true, status: true, reference: true, amount: true, paidOn: true, reviewNote: true, createdAt: true },
    }),
  ]);
  const fees = { baseFee: settings?.baseFee ?? 1000, perAgentFee: settings?.perAgentFee ?? 200 };
  const state = billingState(vendor, invoices, submissions);
  const open = invoices.filter((i) => i.status === "DUE" || i.status === "OVERDUE");
  const waiting = new Set(submissions.filter((s) => s.status === "SUBMITTED").map((s) => s.invoiceId));
  const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
  const number = new Map(invoices.map((i) => [i.id, i.number]));

  return (
    <>
      <PageHeader title="Billing" subtitle={`One plan: ${taka(fees.baseFee)} a month plus ${taka(fees.perAgentFee)} for each active agent.`} />
      {vendor.status === "SUSPENDED" && (
        <Notice tone="error">Your account is paused because an invoice is overdue. Pay below and your team gets access again once the payment is approved.</Notice>
      )}
      <StatGrid>
        <StatTile label="Status" value={<Chip style={BILLING_TONE_STYLE[state.tone]}>{state.label}</Chip>} hint={vendor.trialEndsAt && state.tone === "trial" ? `Free until ${shortDate(vendor.trialEndsAt)}` : undefined} />
        <StatTile label="Active agents" value={agentCount} />
        <StatTile label="Monthly bill" value={taka(monthlyFee(fees, agentCount))} hint={`${taka(fees.baseFee)} + ${agentCount} × ${taka(fees.perAgentFee)}`} />
        <StatTile label="To pay now" value={taka(open.reduce((s, i) => s + i.total, 0))} color={open.some((i) => i.status === "OVERDUE") ? "#E0483A" : undefined} />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          {open.map((inv) => (
            <Card key={inv.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Pay {inv.number}: {taka(inv.total)}</CardTitle>
                <Chip style={INVOICE_STYLE[inv.status]}>{inv.status === "OVERDUE" ? "Overdue" : `Due ${shortDate(inv.dueAt)}`}</Chip>
              </div>
              <p className="m-0 text-sm text-body">
                Period {shortDate(inv.periodStart)} to {shortDate(inv.periodEnd)}. {taka(inv.baseFee)} + {inv.agentCount} agent{inv.agentCount === 1 ? "" : "s"} × {taka(inv.perAgentFee)}.
                Transfer the amount to the bank account on the right, then send the screenshot here.
              </p>
              {waiting.has(inv.id) ? (
                <Notice tone="info">Your payment is pending. Followy will check it and mark this invoice paid.</Notice>
              ) : (
                <PayForm invoiceId={inv.id} today={today} />
              )}
            </Card>
          ))}
          <Card className="flex flex-col gap-3">
            <CardTitle>Invoices</CardTitle>
            {invoices.length === 0 ? (
              <EmptyState>No invoices yet. Your first invoice comes when the free trial ends{vendor.trialEndsAt ? ` on ${shortDate(vendor.trialEndsAt)}` : ""}.</EmptyState>
            ) : (
              <TableBox minWidth={640}>
                <thead><tr><th>Invoice</th><th>Period</th><th>Agents</th><th>Total</th><th>Due</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {invoices.map((i) => (
                    <RowLink key={i.id} href={`/billing/${i.id}`}>
                      <th scope="row"><Link href={`/billing/${i.id}`} className="font-semibold text-ink">{i.number}</Link></th>
                      <td>{shortDate(i.periodStart)} to {shortDate(i.periodEnd)}</td>
                      <td>{i.agentCount}</td>
                      <td>{taka(i.total)}</td>
                      <td>{shortDate(i.dueAt)}</td>
                      <td><Chip style={INVOICE_STYLE[i.status]}>{i.status === "PAID" ? "Paid" : waiting.has(i.id) ? "Pending" : i.status === "OVERDUE" ? "Overdue" : i.status === "VOID" ? "Void" : "Due"}</Chip></td>
                      <td className="text-right"><Link href={`/billing/${i.id}`} className="font-semibold text-teal">View</Link></td>
                    </RowLink>
                  ))}
                </tbody>
              </TableBox>
            )}
          </Card>
          {submissions.length > 0 && (
            <Card className="flex flex-col gap-3">
              <CardTitle>Payments you sent</CardTitle>
              <TableBox minWidth={600}>
                <thead><tr><th>Sent</th><th>Invoice</th><th>Reference</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {submissions.map((s) => (
                    <RowLink key={s.id} href={`/billing/${s.invoiceId}`}>
                      <td>{shortDate(s.createdAt)}</td>
                      <td>{number.get(s.invoiceId)}</td>
                      <td>{s.reference}</td>
                      <td>{taka(s.amount)}</td>
                      <td>
                        <Chip style={REVIEW_STYLE[s.status]}>{REVIEW_LABEL[s.status]}</Chip>
                        {s.status === "REJECTED" && s.reviewNote && <div className="mt-1 text-xs text-coral-text">{s.reviewNote}</div>}
                      </td>
                    </RowLink>
                  ))}
                </tbody>
              </TableBox>
            </Card>
          )}
        </div>
        <Card className="flex h-fit flex-col gap-2">
          <CardTitle>Pay by bank transfer</CardTitle>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-body">Account name</dt><dd className="m-0 font-semibold">{settings?.bankAccountName ?? "OHARASUL JANNAT"}</dd>
            <dt className="text-body">Account no.</dt><dd className="m-0 font-semibold tabular-nums">{settings?.bankAccountNumber ?? "20503800200756806"}</dd>
            <dt className="text-body">Bank</dt><dd className="m-0 font-semibold">{settings?.bankName ?? "Islamic Bank Bangladesh PLC"}</dd>
            <dt className="text-body">Branch</dt><dd className="m-0 font-semibold">{settings?.bankBranch ?? "Kalurghat Branch"}</dd>
            <dt className="text-body">Routing no.</dt><dd className="m-0 font-semibold tabular-nums">{settings?.bankRouting ?? "125153911"}</dd>
          </dl>
          <p className="m-0 mt-2 text-xs text-muted">Write your brand name ({vendor.name}) in the transfer note. After you upload the screenshot the payment shows as Pending until we confirm it, usually within one working day.</p>
        </Card>
      </div>
    </>
  );
}
