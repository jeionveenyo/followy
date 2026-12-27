"use server";
/** Courier data page. Every action re-checks that a brand admin is signed in. */
import { revalidatePath } from "next/cache";
import { asCourierKind, connectFromForm, COURIER_NAME, disconnectCourier, requestSync, setAutoSync, uploadFromForm } from "@followy/core/courier";
import type { CourierState } from "@followy/ui";
import { adminContext } from "@/lib/require-admin";

async function brandContext() {
  const { db, key, user } = await adminContext();
  const log = (action: string, detail: string) => db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action, detail } });
  return { brand: { db, key, vendorId: user.vendorId, byOwner: false }, log };
}

export async function upload(_prev: CourierState, form: FormData): Promise<CourierState> {
  const { brand, log } = await brandContext();
  const result = await uploadFromForm(brand, form, (name) => log("courier_file_uploaded", name));
  revalidatePath("/couriers");
  return result;
}

export async function connect(_prev: CourierState, form: FormData): Promise<CourierState> {
  const { brand, log } = await brandContext();
  const result = await connectFromForm(brand, form, (name) => log("courier_connected", name));
  revalidatePath("/couriers");
  return result;
}

export async function sync(kind: string | null): Promise<void> {
  const { brand } = await brandContext();
  await requestSync(brand, asCourierKind(kind));
  revalidatePath("/couriers");
}

export async function setAuto(kind: string, on: boolean): Promise<void> {
  const { brand } = await brandContext();
  const k = asCourierKind(kind);
  if (k) await setAutoSync(brand, k, on === true);
  revalidatePath("/couriers");
}

export async function disconnect(kind: string): Promise<void> {
  const { brand, log } = await brandContext();
  const k = asCourierKind(kind);
  if (k) {
    await disconnectCourier(brand, k);
    await log("courier_disconnected", COURIER_NAME[k]);
  }
  revalidatePath("/couriers");
}
