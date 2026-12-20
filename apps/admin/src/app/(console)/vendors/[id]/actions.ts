"use server";
import { revalidatePath } from "next/cache";
import { adminDb, type VendorStatus } from "@followy/db";
import { requireOwner } from "@/lib/session";

export async function setVendorStatus(vendorId: string, status: VendorStatus) {
  await requireOwner();
  await adminDb().vendor.update({ where: { id: vendorId }, data: { status } });
  revalidatePath(`/vendors/${vendorId}`);
}
