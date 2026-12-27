import { courierOverview, courierPageData } from "@followy/core/courier";
import { adminDb } from "@followy/db";
import { CourierCenter, EmptyState, Notice, PageHeader } from "@followy/ui";
import { VendorPicker } from "@/components/vendor-picker";
import { requireOwner } from "@/lib/session";
import { connect, disconnect, setAuto, sync, upload } from "./actions";
import { COURIER_BRANDS } from "./brands";

export const metadata = { title: "Courier data" };

/** Put courier data into a brand's panel. The owner sees the counts, never the customers. */
export default async function CouriersPage({ searchParams }: { searchParams: Promise<{ vendor?: string }> }) {
  await requireOwner();
  const { vendor } = await searchParams;
  const db = adminDb();
  const [brands, ai] = await Promise.all([
    db.vendor.findMany({ where: { status: { in: COURIER_BRANDS } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.aiSettings.findUnique({ where: { id: 1 }, select: { pausedUntil: true } }),
  ]);
  const picked = brands.find((b) => b.id === vendor);
  return (
    <>
      <PageHeader title="Courier data" subtitle="Choose a brand, then upload its courier file or connect its courier APIs. The data goes into that brand's panel." />
      {brands.length ? <VendorPicker brands={brands} value={picked?.id ?? ""} /> : <EmptyState>No active brands yet.</EmptyState>}
      {picked && (
        <>
          <Notice tone="info">Everything here is added to <strong>{picked.name}</strong>. You see only the counts: customers and orders open in the brand&apos;s own panel.</Notice>
          <CourierCenter
            key={picked.id}
            {...courierPageData(await courierOverview(db, picked.id))}
            aiReady={!!ai && !(ai.pausedUntil && ai.pausedUntil > new Date())}
            owner
            upload={upload.bind(null, picked.id)}
            connect={connect.bind(null, picked.id)}
            sync={sync.bind(null, picked.id)}
            setAuto={setAuto.bind(null, picked.id)}
            disconnect={disconnect.bind(null, picked.id)}
          />
        </>
      )}
    </>
  );
}
