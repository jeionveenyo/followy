"use server";
/**
 * The owner adds courier data for one brand. This login can add files and keys
 * (encrypted with the brand's key) but can't read them back, and it has no
 * rights on customers or orders.
 */
import { revalidatePath } from "next/cache";
import { asCourierKind, connectFromForm, COURIER_NAME, disconnectCourier, requestSync, setAutoSync, uploadFromForm } from "@followy/core/courier";
import { adminDb, VendorKey } from "@followy/db";
import type { CourierState } from "@followy/ui";
import { logVendorEvent } from "@/lib/activity";
import { requireOwner } from "@/lib/session";
import { COURIER_BRANDS } from "./brands";

async function brandOf(vendorId: string) {
  await requireOwner();
  const db = adminDb();
  const v = await db.vendor.findFirst({ where: { id: String(vendorId), status: { in: COURIER_BRANDS } }, select: { id: true, wrappedDataKey: true } });
  if (!v) throw new Error("Unknown brand");
  return { db, key: new VendorKey(v.wrappedDataKey), vendorId: v.id, byOwner: true };
}

export async function upload(vendorId: string, _prev: CourierState, form: FormData): Promise<CourierState> {
  const brand = await brandOf(vendorId);
  const result = await uploadFromForm(brand, form, (name) => logVendorEvent(brand.vendorId, "owner_courier_file", name));
  revalidatePath("/couriers");
  return result;
}

export async function connect(vendorId: string, _prev: CourierState, form: FormData): Promise<CourierState> {
  const brand = await brandOf(vendorId);
  const result = await connectFromForm(brand, form, (name) => logVendorEvent(brand.vendorId, "owner_courier_connected", name));
  revalidatePath("/couriers");
  return result;
}

export async function sync(vendorId: string, kind: string | null): Promise<void> {
  await requestSync(await brandOf(vendorId), asCourierKind(kind));
  revalidatePath("/couriers");
}

export async function setAuto(vendorId: string, kind: string, on: boolean): Promise<void> {
  const k = asCourierKind(kind);
  if (k) await setAutoSync(await brandOf(vendorId), k, on === true);
  revalidatePath("/couriers");
}

export async function disconnect(vendorId: string, kind: string): Promise<void> {
  const brand = await brandOf(vendorId);
  const k = asCourierKind(kind);
  if (k) {
    await disconnectCourier(brand, k);
    await logVendorEvent(brand.vendorId, "owner_courier_disconnected", COURIER_NAME[k]);
  }
  revalidatePath("/couriers");
}
