import { courierOverview, courierPageData } from "@followy/core/courier";
import type { CourierKind } from "@followy/db";
import { CourierCenter, PageHeader } from "@followy/ui";
import { adminContext } from "@/lib/require-admin";
import { connect, disconnect, setAuto, sync, upload } from "./actions";

export const metadata = { title: "Courier data" };

/** Courier files and API connections of this brand. Brand admins only. */
export default async function CouriersPage() {
  const { db, key, user } = await adminContext();
  const [overview, secrets, inbox, ai] = await Promise.all([
    courierOverview(db, user.vendorId),
    db.courierConnection.findMany({ select: { kind: true, webhookSecretEnc: true } }),
    db.courierInbox.groupBy({ by: ["kind"], where: { checkedAt: { not: null } }, _count: true }),
    db.aiSettings.findUnique({ where: { id: 1 }, select: { pausedUntil: true } }),
  ]);
  const base = process.env.NEXT_PUBLIC_VENDOR_URL ?? "http://localhost:3001";
  const data = courierPageData(overview, {
    webhookUrls: Object.fromEntries(secrets.map((s) => [s.kind, `${base}/hooks/courier/${user.vendorId}/${key.decrypt(s.webhookSecretEnc)}`])) as Partial<Record<CourierKind, string>>,
    waiting: Object.fromEntries(inbox.map((i) => [i.kind, i._count])) as Partial<Record<CourierKind, number>>,
  });
  return (
    <>
      <PageHeader title="Courier data" subtitle="Bring in your customers' delivery history from Pathao, RedX, Steadfast and other couriers." />
      <CourierCenter {...data} aiReady={!!ai && !(ai.pausedUntil && ai.pausedUntil > new Date())} upload={upload} connect={connect} sync={sync} setAuto={setAuto} disconnect={disconnect} />
    </>
  );
}
