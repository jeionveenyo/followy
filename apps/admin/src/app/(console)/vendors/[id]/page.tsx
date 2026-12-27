import Link from "next/link";
import { notFound } from "next/navigation";
import { activityLabel } from "@followy/core";
import { Card, CardTitle, Chip, EmptyState, PageHeader, StatGrid, StatTile, TableBox, buttonClass, dateTime, num, relative, shortDate, taka, timeOnly, toDhakaInput, RowLink } from "@followy/ui";
import { AdminChat } from "@/components/admin-chat";
import { BrandLink } from "@/components/brand-link";
import { VendorActions } from "@/components/vendor-actions";
import { EditVendorButton } from "@/components/vendor-edit";
import { BILLING_TONE_STYLE, INVOICE_STYLE, VENDOR_STATUS_STYLE, loadVendorDetail } from "@/lib/vendors";

export const metadata = { title: "Vendor" };

const STATUS_LABEL: Record<string, string> = { PENDING: "Waiting for approval", REJECTED: "Rejected", TRIAL: "Free trial", ACTIVE: "Active", SUSPENDED: "Suspended", ON_HOLD: "On hold", CANCELLED: "Cancelled" };
const PAYMENT_STYLE: Record<string, { bg: string; fg: string }> = {
  SUBMITTED: BILLING_TONE_STYLE.review, APPROVED: BILLING_TONE_STYLE.paid, REJECTED: BILLING_TONE_STYLE.overdue,
};
const PAYMENT_LABEL: Record<string, string> = { SUBMITTED: "Waiting for review", APPROVED: "Approved", REJECTED: "Rejected" };

type Event = { at: Date; who: string; what: string; detail?: string | null; href?: string };

export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await loadVendorDetail(id);
  if (!d) notFound();
  const { v, team, activity, stats, profile, notes, invoices, submissions } = d;
  const admin = team.find((t) => t.role === "VENDOR_ADMIN");
  /** A website sign-up that is not approved (yet, or declined). */
  const signup = v.status === "PENDING" || v.status === "REJECTED";
  const number = new Map(invoices.map((i) => [i.id, i.number]));

  // One timeline: the brand's own log, plus sign-up, invoices and payments.
  const events: Event[] = [
    { at: v.createdAt, who: admin?.name ?? v.name, what: signup || activity.some((a) => a.action === "owner_approved") ? "Signed up on the website" : "Account created by Followy" },
    ...activity.map((a) => ({
      at: a.createdAt,
      who: a.action.startsWith("owner_") ? "Followy" : a.userName ? `${a.userName}${a.role === "VENDOR_ADMIN" ? " (admin)" : " (agent)"}` : "Removed user",
      what: a.action.startsWith("owner_") ? activityLabel(a.action).replace(/^Followy (\w)/, (_, c: string) => c.toUpperCase()) : activityLabel(a.action),
      detail: [a.detail, a.ip && a.action === "signed_in" ? `IP ${a.ip}` : null].filter(Boolean).join(" · ") || null,
    })),
    ...invoices.map((i) => ({ at: i.createdAt, who: "Followy", what: `Invoice ${i.number} issued`, detail: taka(i.total), href: `/invoices/${i.id}` })),
    ...submissions.map((s) => ({ at: s.createdAt, who: v.name, what: `Sent a payment for ${number.get(s.invoiceId) ?? "an invoice"}`, detail: `${taka(s.amount)} · ref ${s.reference}`, href: `/invoices/${s.invoiceId}` })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 80);

  return (
    <>
      <PageHeader
        title={v.name}
        subtitle={<><Link href="/vendors" className="text-teal">Vendors</Link> · {v.contactEmail}{v.contactPhone ? ` · ${v.contactPhone}` : ""}</>}
        actions={<div className="flex items-center gap-2">{!signup && v.status !== "CANCELLED" && <Link href={`/couriers?vendor=${v.id}`} className={buttonClass("secondary", "sm")}>Courier data</Link>}<Chip style={VENDOR_STATUS_STYLE[v.status]}>{STATUS_LABEL[v.status] ?? v.status}</Chip><EditVendorButton v={{ id: v.id, name: v.name, contactEmail: v.contactEmail, contactPhone: v.contactPhone, loginEmail: admin?.email ?? null }} /></div>}
      />
      {signup && <VendorActions id={v.id} name={v.name} status={v.status} canExtend={false} />}
      <StatGrid>
        <StatTile label="Customers" value={num(v.customerCount)} hint={`+${num(stats?.customersAdded ?? 0)} in 30 days`} />
        <StatTile label="Agents" value={v.agentCount} hint={`${team.length} login${team.length === 1 ? "" : "s"} in total`} />
        <StatTile label="Monthly fee" value={taka(v.monthlyFee)} />
        <StatTile label="Billing" value={<Chip style={BILLING_TONE_STYLE[v.billing.tone]}>{v.billing.label}</Chip>} hint={v.trialEndsAt ? `Trial ${v.trialEndsAt > new Date() ? "ends" : "ended"} ${shortDate(v.trialEndsAt)}` : undefined} />
        <StatTile label="Paid so far" value={taka(v.paidTotal)} hint={v.openTotal ? `${taka(v.openTotal)} unpaid` : "Nothing unpaid"} />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <CardTitle>Account details</CardTitle>
          <dl className="m-0 grid grid-cols-[150px_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted">Brand</dt><dd className="m-0 font-semibold">{v.name}</dd>
            <dt className="text-muted">Admin</dt><dd className="m-0">{admin ? <>{admin.name}<div className="text-muted">Logs in with {admin.email}</div></> : "–"}</dd>
            <dt className="text-muted">Contact email</dt><dd className="m-0">{v.contactEmail} {v.contactVerifiedAt ? <span className="text-sm font-semibold text-teal-dark">✓ confirmed</span> : <span className="text-sm font-semibold text-amber-text">not confirmed yet</span>}</dd>
            <dt className="text-muted">Phone</dt><dd className="m-0">{v.contactPhone ?? admin?.phone ?? "–"}</dd>
            <dt className="text-muted">Page or website</dt><dd className="m-0 break-all">{profile?.website ? <BrandLink link={profile.website} /> : "–"}</dd>
            <dt className="text-muted">Address</dt><dd className="m-0">{profile?.address ?? "–"}</dd>
            <dt className="text-muted">Signed up</dt><dd className="m-0">{dateTime(v.createdAt)}</dd>
            <dt className="text-muted">{signup ? "Approved" : "Access since"}</dt><dd className="m-0">{v.status === "REJECTED" ? "No, declined" : v.status === "PENDING" ? "Not yet" : dateTime(v.activatedAt)}</dd>
            <dt className="text-muted">Free trial</dt><dd className="m-0">{v.trialEndsAt ? `Until ${shortDate(v.trialEndsAt)}` : v.status === "PENDING" ? "Starts when you approve" : "–"}</dd>
            <dt className="text-muted">Last active</dt><dd className="m-0">{v.lastActiveAt ? relative(v.lastActiveAt) : "Never"}</dd>
          </dl>
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>Last 30 days</CardTitle>
          <StatGrid min={130}>
            <StatTile label="Sign-ins" value={num(stats?.signIns ?? 0)} />
            <StatTile label="Customers added" value={num(stats?.customersAdded ?? 0)} />
            <StatTile label="Orders logged" value={num(stats?.ordersAdded ?? 0)} />
            <StatTile label="Follow-ups" value={num(stats?.followUps ?? 0)} />
          </StatGrid>
          <p className="m-0 text-xs text-muted">Counts only. Customer names, phones and notes stay private to the brand.</p>
        </Card>
      </div>

      <AdminChat vendorId={v.id} now={toDhakaInput(new Date())} notes={notes.map((n) => ({ id: n.id, body: n.body, author: n.author, when: `${shortDate(n.talkedAt)}, ${timeOnly(n.talkedAt)}`, ago: relative(n.talkedAt) }))} />

      <Card className="flex flex-col gap-3">
        <CardTitle>Team ({team.length})</CardTitle>
        {team.length === 0 ? <EmptyState>No logins.</EmptyState> : (
          <TableBox minWidth={640}>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th>Added</th></tr></thead>
            <tbody>
              {team.map((t) => (
                <tr key={t.email}><th scope="row">{t.name}</th><td>{t.email}</td><td>{t.role === "VENDOR_ADMIN" ? "Admin" : "Agent"}</td><td>{t.active ? "Active" : "Paused"}</td><td>{t.lastLoginAt ? relative(t.lastLoginAt) : "Never"}</td><td>{shortDate(t.createdAt)}</td></tr>
              ))}
            </tbody>
          </TableBox>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Invoices</CardTitle>
        {invoices.length === 0 ? <EmptyState>No invoices yet{v.status === "TRIAL" || v.status === "PENDING" ? " (free trial)" : ""}.</EmptyState> : (
          <TableBox minWidth={720}>
            <thead><tr><th>Invoice</th><th>Period</th><th>Agents</th><th>Total</th><th>Due</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {invoices.map((i) => (
                <RowLink key={i.id} href={`/invoices/${i.id}`}>
                  <th scope="row"><Link href={`/invoices/${i.id}`} className="font-semibold text-ink">{i.number}</Link></th><td>{shortDate(i.periodStart)} to {shortDate(i.periodEnd)}</td><td>{i.agentCount}</td><td>{taka(i.total)}</td><td>{shortDate(i.dueAt)}</td>
                  <td><Chip style={INVOICE_STYLE[i.status]}>{submissions.some((s) => s.invoiceId === i.id && s.status === "SUBMITTED") ? "pending review" : i.status.toLowerCase()}</Chip></td>
                  <td className="text-right"><Link href={`/invoices/${i.id}`} className="font-semibold text-teal">View</Link></td>
                </RowLink>
              ))}
            </tbody>
          </TableBox>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Payments sent</CardTitle>
        {submissions.length === 0 ? <EmptyState>No payments sent yet.</EmptyState> : (
          <TableBox minWidth={760}>
            <thead><tr><th>Sent</th><th>Invoice</th><th>Amount</th><th>Reference</th><th>Paid on</th><th>Result</th><th></th></tr></thead>
            <tbody>
              {submissions.map((s) => (
                <RowLink key={s.id} href={`/invoices/${s.invoiceId}`}>
                  <td>{dateTime(s.createdAt)}</td><td>{number.get(s.invoiceId)}</td><td>{taka(s.amount)}</td><td>{s.reference}</td><td>{shortDate(s.paidOn)}</td>
                  <td><Chip style={PAYMENT_STYLE[s.status]}>{PAYMENT_LABEL[s.status] ?? s.status}</Chip>{s.reviewNote && <div className="text-xs text-muted">{s.reviewNote}</div>}</td>
                  <td className="text-right"><Link href={`/invoices/${s.invoiceId}`} className="font-semibold text-teal">See screenshot</Link></td>
                </RowLink>
              ))}
            </tbody>
          </TableBox>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Activity</CardTitle>
        <ul className="m-0 flex list-none flex-col p-0">
          {events.map((e, n) => (
            <li key={n} className="grid gap-1 border-b border-line py-2.5 text-sm last:border-0 sm:grid-cols-[170px_1fr]">
              <span className="text-muted">{dateTime(e.at)}</span>
              <span><strong>{e.who}</strong> · {e.href ? <Link href={e.href} className="text-teal">{e.what}</Link> : e.what}{e.detail && <span className="text-muted"> · {e.detail}</span>}</span>
            </li>
          ))}
        </ul>
      </Card>

      {!signup && <VendorActions id={v.id} name={v.name} status={v.status} canExtend={invoices.length === 0} />}
    </>
  );
}
