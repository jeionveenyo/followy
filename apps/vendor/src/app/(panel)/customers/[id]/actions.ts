"use server";
/** Customer profile actions. Each one checks the user may see this customer. */
import { revalidatePath } from "next/cache";
import { can } from "@followy/auth";
import {
  addOrder, addTask, assignCustomers, CustomerInputError, customerLabel, decideOrder, logFollowUp, logOutreach, OrderInputError, OutreachError, sendCustomerEmail,
  PERMISSIONS, refreshNextFollowUp, saveLogistics, startOutreach, updateCustomerDetails,
} from "@followy/core";
import type { OrderStatus } from "@followy/db";
import { fromDhakaInput } from "@followy/ui";
import { customerScope, vendorContext } from "@/lib/session";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function ctxFor(customerId: string) {
  const ctx = await vendorContext();
  const customer = await ctx.db.customer.findFirst({ where: { id: customerId, ...customerScope(ctx.user) } });
  return { ...ctx, customer };
}

function done(customerId: string) {
  revalidatePath(`/customers/${customerId}`);
  revalidatePath("/customers");
}

export async function setPriority(customerId: string, levelId: string): Promise<Result> {
  const { db, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  if (!(await db.priorityLevel.findUnique({ where: { id: levelId } }))) return { ok: false, error: "Unknown Priority Level." };
  await db.customer.update({ where: { id: customer.id }, data: { priorityLevelId: levelId } });
  done(customer.id);
  return { ok: true };
}

export async function setAssignee(customerId: string, agentId: string | null): Promise<Result> {
  const { db, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  if (!can(user, PERMISSIONS.assign)) return { ok: false, error: "You don't have permission to assign customers." };
  await assignCustomers(db, [customer.id], agentId, agentId ? "CALL" : null);
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "customers_assigned", detail: customerLabel(customer.number) } });
  done(customer.id);
  return { ok: true };
}

export async function saveDetails(customerId: string, form: { name: string; phone: string; email: string; address: string; division: string; district: string }): Promise<Result> {
  const { db, key, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  try {
    await updateCustomerDetails(db, key, customer.id, form);
  } catch (error) {
    if (error instanceof CustomerInputError) return { ok: false, error: error.message };
    throw error;
  }
  done(customer.id);
  return { ok: true };
}

/** "Log a conversation": a typed note and/or the voice transcript. */
export async function logConversation(customerId: string, note: string, transcript: string): Promise<Result> {
  const { db, key, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  if (!note.trim() && !transcript.trim()) return { ok: false, error: "Type a note or record your voice first." };
  await logFollowUp(db, key, user.vendorId, {
    customerId: customer.id,
    agentId: user.id,
    channel: "CALL",
    outcome: transcript.trim() ? "TALKED" : "NOTE",
    note: note.trim() || null,
    transcript: transcript.trim() || null,
  });
  done(customer.id);
  return { ok: true };
}

/** The Call, WhatsApp or SMS button was pressed: on the timeline at once, under this user's name. */
export async function startContact(customerId: string, channel: string): Promise<Result> {
  const { db, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  try {
    await startOutreach(db, user.vendorId, { customerId: customer.id, agentId: user.id, channel });
  } catch (error) {
    if (error instanceof OutreachError) return { ok: false, error: error.message };
    throw error;
  }
  done(customer.id);
  return { ok: true };
}

/** After the Call, WhatsApp or SMS button: what the agent says happened. */
export async function logContact(customerId: string, result: string, note: string): Promise<Result> {
  const { db, key, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  try {
    await logOutreach(db, key, user.vendorId, { customerId: customer.id, agentId: user.id, result, note });
  } catch (error) {
    if (error instanceof OutreachError) return { ok: false, error: error.message };
    throw error;
  }
  done(customer.id);
  revalidatePath("/");
  return { ok: true };
}

/** "Send email": goes out from Followy's own account, then lands on the timeline. */
export async function emailCustomer(customerId: string, subject: string, message: string): Promise<Result> {
  const { db, key, user, vendor, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  try {
    await sendCustomerEmail(db, key, vendor, { customer, agentId: user.id, subject, message });
  } catch (error) {
    if (error instanceof OutreachError) return { ok: false, error: error.message };
    throw error;
  }
  done(customer.id);
  return { ok: true };
}

export async function addReminder(customerId: string, kind: string, when: string, text: string): Promise<Result> {
  const { db, key, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  const at = fromDhakaInput(when);
  if (!at) return { ok: false, error: "Pick a date and time." };
  if (kind === "bday" || kind === "special") {
    const label = kind === "bday" ? "Birthday" : text.trim() || "Special date";
    const d = new Date(at.getTime() + 6 * 3_600_000);
    await db.specialDate.create({ data: { vendorId: user.vendorId, customerId: customer.id, label, month: d.getUTCMonth() + 1, day: d.getUTCDate() } });
  } else {
    if (at.getTime() < Date.now() - 60_000) return { ok: false, error: "Pick a time in the future." };
    await addTask(db, user.vendorId, customer.id, { reason: "MANUAL", dueAt: at, note: text.trim() || "Call reminder", key });
  }
  done(customer.id);
  return { ok: true };
}

export async function completeReminder(customerId: string, taskId: string): Promise<Result> {
  const { db, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  await db.task.updateMany({ where: { id: taskId, customerId: customer.id }, data: { status: "DONE", completedAt: new Date() } });
  await refreshNextFollowUp(db, customer.id);
  done(customer.id);
  return { ok: true };
}

export async function removeSpecialDate(customerId: string, id: string): Promise<Result> {
  const { db, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  await db.specialDate.deleteMany({ where: { id, customerId: customer.id } });
  done(customer.id);
  return { ok: true };
}

export async function addPendingOrder(customerId: string, amount: number, products: string, courierId: string): Promise<Result> {
  const { db, key, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  try {
    await addOrder(db, key, user.vendorId, { customerId: customer.id, amount, products: products.trim() || null, courierId: courierId || null, createdById: user.id });
  } catch (error) {
    if (error instanceof OrderInputError) return { ok: false, error: error.message };
    throw error;
  }
  done(customer.id);
  return { ok: true };
}

export async function setOrderStatus(customerId: string, orderId: string, status: string): Promise<Result> {
  const { db, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  if (!["PENDING", "DELIVERED", "RETURNED", "CANCELLED"].includes(status)) return { ok: false, error: "Unknown status." };
  const order = await db.order.findFirst({ where: { id: orderId, customerId: customer.id } });
  if (!order) return { ok: false, error: "Order not found." };
  await decideOrder(db, user.vendorId, order.id, status as OrderStatus);
  done(customer.id);
  return { ok: true };
}

export async function saveDeliveryEntry(
  customerId: string,
  form: { orderId: string; courierId: string; consignmentId: string; sentOn: string; deliveredOn: string },
): Promise<Result> {
  const { db, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  const order = await db.order.findFirst({ where: { id: form.orderId, customerId: customer.id } });
  if (!order) return { ok: false, error: "Pick an order." };
  const date = (v: string) => (v ? new Date(`${v}T12:00:00+06:00`) : null);
  await saveLogistics(db, order.id, {
    courierId: form.courierId || null,
    consignmentId: form.consignmentId.trim() || null,
    sentAt: date(form.sentOn),
    deliveryDate: date(form.deliveredOn),
    userId: user.id,
  });
  done(customer.id);
  return { ok: true };
}

export async function deleteCustomer(customerId: string): Promise<Result> {
  const { db, user, customer } = await ctxFor(customerId);
  if (!customer) return { ok: false, error: "Customer not found." };
  if (!can(user, PERMISSIONS.delete)) return { ok: false, error: "You don't have permission to delete customers." };
  await db.customer.delete({ where: { id: customer.id } });
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "customer_deleted", detail: customerLabel(customer.number) } });
  revalidatePath("/customers");
  return { ok: true };
}
