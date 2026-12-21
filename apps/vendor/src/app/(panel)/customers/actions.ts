"use server";
/**
 * Customers page actions: Update popup, bulk assign, new customer, CSV import.
 * Every action re-checks who is signed in and what they may see.
 */
import { revalidatePath } from "next/cache";
import { can } from "@followy/auth";
import {
  addOrMergeCustomer, assignCustomers, IMPORT_MAX_BYTES, ImportFileError, importCustomers, readImportCsv, type ImportReport, AssignError, customerLabel, CustomerInputError, customerSnapshot, deliveryRating,
  nextCallSuggestion, nextFollowUpAfterUpdate, orderLabel, OrderInputError, PERMISSIONS, saveCustomerUpdate, suggestPriority,
} from "@followy/core";
import { normalizeEmail, normalizePhone, type Channel, type OrderStatus, type Outcome } from "@followy/db";
import { dayMonth, fromDhakaInput, timeOnly } from "@followy/ui";
import { customerScope, vendorContext } from "@/lib/session";
import { todayPool } from "@/lib/data/customers";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const OUTCOMES: Outcome[] = ["TALKED", "ORDERED", "NO_ANSWER", "CALL_BACK_LATER", "SENT", "NOT_INTERESTED", "COMPLAINT", "NOTE"];
const STATUSES: OrderStatus[] = ["PENDING", "DELIVERED", "RETURNED", "CANCELLED"];
const CHANNELS: Channel[] = ["CALL", "SMS", "EMAIL"];

async function visibleCustomer(customerId: string) {
  const ctx = await vendorContext();
  const customer = await ctx.db.customer.findFirst({ where: { id: customerId, ...customerScope(ctx.user) }, include: { priorityLevel: true } });
  return { ...ctx, customer };
}

/** Everything the Update popup needs for one customer. */
export async function loadUpdateData(customerId: string) {
  const { db, key, customer } = await visibleCustomer(customerId);
  if (!customer) return null;
  const [pending, lastFollowUp, snapshot] = await Promise.all([
    db.order.findMany({ where: { customerId, status: "PENDING" }, orderBy: { orderedAt: "asc" } }),
    db.followUp.findFirst({ where: { customerId, suggestionEnc: { not: null } }, orderBy: { createdAt: "desc" } }),
    customerSnapshot(db, customerId),
  ]);
  const hint = suggestPriority({
    delivered: customer.deliveredOrders,
    returned: customer.returnedOrders,
    cancelled: customer.cancelledOrders,
    deliveredAmount: customer.deliveredAmount,
  });
  return {
    reason: (lastFollowUp && key.decrypt(lastFollowUp.suggestionEnc)) || nextCallSuggestion(customer.lastMood, snapshot),
    priorityHint: hint,
    pending: pending.map((o) => ({ id: o.id, label: orderLabel(o.number), amount: o.amount, orderedAt: o.orderedAt.toISOString(), courierId: o.courierId, products: key.decrypt(o.productsEnc) })),
    summary: `${customer.totalOrders} ${customer.totalOrders === 1 ? "order" : "orders"} · ${customer.deliveredOrders} delivered · ${customer.returnedOrders} returned · ${customer.cancelledOrders} cancelled · Delivery rating: ${
      { AWESOME: "Awesome", AVERAGE: "Average", ALERT: "Alert", NEW: "New" }[deliveryRating(customer.deliveredOrders, customer.returnedOrders)]
    }`,
  };
}

export type UpdatePayload = {
  customerId: string;
  priorityLevelId: string | null;
  decisions: Array<{ orderId: string; status: string; courierId: string | null }>;
  newOrders: Array<{ amount: number; courierId: string | null; products: string | null }>;
  outcome: string;
  note: string;
  transcript: string;
  /** datetime-local value in Dhaka time, or "" for automatic. */
  next: string;
};

export async function saveUpdate(p: UpdatePayload): Promise<Result<{ message: string }>> {
  const { db, key, user, customer } = await visibleCustomer(p.customerId);
  if (!customer) return { ok: false, error: "You can't update this customer." };
  if (!OUTCOMES.includes(p.outcome as Outcome)) return { ok: false, error: "Pick an outcome." };
  if (p.priorityLevelId && !(await db.priorityLevel.findUnique({ where: { id: p.priorityLevelId } }))) return { ok: false, error: "Unknown Priority Level." };
  for (const o of p.newOrders) if (!Number.isInteger(o.amount) || o.amount <= 0) return { ok: false, error: "New order amount must be a whole number above 0." };
  const next = p.next ? fromDhakaInput(p.next) : null;
  if (p.next && !next) return { ok: false, error: "The next follow-up date doesn't look right." };

  try {
    const { next: scheduled } = await saveCustomerUpdate(db, key, user.vendorId, {
      customerId: customer.id,
      agentId: user.id,
      priorityLevelId: p.priorityLevelId,
      decisions: p.decisions.filter((d) => STATUSES.includes(d.status as OrderStatus)).map((d) => ({ orderId: d.orderId, status: d.status as OrderStatus, courierId: d.courierId })),
      newOrders: p.newOrders.map((o) => ({ amount: o.amount, courierId: o.courierId, products: o.products?.trim() || null })),
      channel: p.outcome === "SENT" ? (customer.phoneHash ? "SMS" : "EMAIL") : "CALL",
      outcome: p.outcome as Outcome,
      note: p.note.trim() || null,
      transcript: p.transcript.trim() || null,
      nextFollowUpAt: next,
    });
    await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "customer_updated", detail: customerLabel(customer.number) } });
    revalidatePath("/customers");
    revalidatePath(`/customers/${customer.id}`);
    revalidatePath("/");
    const name = key.decrypt(customer.nameEnc);
    const fu = scheduled ? ` Next follow-up: ${scheduled.label.toLowerCase()}, ${dayMonth(scheduled.dueAt)}, ${timeOnly(scheduled.dueAt)}.` : "";
    return { ok: true, message: `Saved to ${name}'s timeline.${fu}` };
  } catch (error) {
    if (error instanceof OrderInputError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Preview text for "Next follow-up" when the agent leaves the date empty. */
export async function previewAutoFollowUp(decided: string[], addedOrders: number, outcome: string) {
  const rule = nextFollowUpAfterUpdate({
    decided: decided.filter((s): s is "DELIVERED" | "RETURNED" | "CANCELLED" => s === "DELIVERED" || s === "RETURNED" || s === "CANCELLED"),
    addedOrders,
    outcome: (OUTCOMES.includes(outcome as Outcome) ? outcome : "TALKED") as Outcome,
  });
  if (!rule) return null;
  const at = new Date(Date.now() + rule.after);
  return `${rule.label}" on ${dayMonth(at)}, ${timeOnly(at)}`;
}

async function assignContext() {
  const ctx = await vendorContext();
  if (!can(ctx.user, PERMISSIONS.assign)) return null;
  return ctx;
}

async function agentName(agentId: string | null) {
  if (!agentId) return "nobody";
  const { db } = await vendorContext();
  return (await db.user.findUnique({ where: { id: agentId }, select: { name: true } }))?.name ?? "the agent";
}

export async function assignSelected(customerIds: string[], agentId: string | null): Promise<Result<{ message: string }>> {
  const ctx = await assignContext();
  if (!ctx) return { ok: false, error: "You don't have permission to assign customers." };
  const visible = await ctx.db.customer.findMany({ where: { id: { in: customerIds }, ...customerScope(ctx.user) }, select: { id: true } });
  try {
    const n = await assignCustomers(ctx.db, visible.map((c) => c.id), agentId, agentId ? "CALL" : null);
    await ctx.db.auditLog.create({ data: { vendorId: ctx.user.vendorId, userId: ctx.user.id, action: "customers_assigned", detail: `${n} customers` } });
    revalidatePath("/customers");
    revalidatePath("/");
    return { ok: true, message: agentId ? `${n} customers assigned to ${await agentName(agentId)}. They now show on their dashboard.` : `${n} customers unassigned.` };
  } catch (error) {
    if (error instanceof AssignError) return { ok: false, error: error.message };
    throw error;
  }
}

export async function assignPool(agentId: string, channel: string, count: number): Promise<Result<{ message: string }>> {
  const ctx = await assignContext();
  if (!ctx) return { ok: false, error: "You don't have permission to assign customers." };
  if (!CHANNELS.includes(channel as Channel)) return { ok: false, error: "Pick a task." };
  if (!Number.isInteger(count) || count < 1) return { ok: false, error: "Enter how many customers." };
  const ids = (await todayPool(channel as Channel)).slice(0, count);
  if (ids.length === 0) return { ok: false, error: "No unassigned customers left for this task today." };
  try {
    const n = await assignCustomers(ctx.db, ids, agentId, channel as Channel);
    await ctx.db.auditLog.create({ data: { vendorId: ctx.user.vendorId, userId: ctx.user.id, action: "customers_assigned", detail: `${n} customers (${channel.toLowerCase()})` } });
    revalidatePath("/customers");
    revalidatePath("/");
    return { ok: true, message: `${n} customers assigned to ${await agentName(agentId)}. They now show on their dashboard.` };
  } catch (error) {
    if (error instanceof AssignError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Live duplicate check while typing the primary phone or email. */
export async function checkDuplicate(contact: string) {
  const { db, key } = await vendorContext();
  const phone = normalizePhone(contact);
  const email = phone ? null : normalizeEmail(contact);
  if (!phone && !email) return null;
  const c = await db.customer.findFirst({
    where: phone ? { phoneHash: key.hash("phone", phone) } : { emailHash: key.hash("email", email) },
  });
  if (!c) return null;
  return { id: c.id, kind: phone ? "phone number" : "email", name: key.decrypt(c.nameEnc), label: customerLabel(c.number) };
}

export type NewCustomerPayload = {
  primary: string;
  secondary: string;
  name: string;
  division: string;
  district: string;
  address: string;
  priorityLevelId: string;
};

export async function createCustomer(p: NewCustomerPayload): Promise<Result<{ message: string; id: string }>> {
  const { db, key, user } = await vendorContext();
  const primary = p.primary.trim();
  const secondary = p.secondary.trim();
  const primaryIsEmail = primary.includes("@");
  if (!primary) return { ok: false, error: "Enter a phone number or an email." };
  if (!p.name.trim() && !(await checkDuplicate(primary))) return { ok: false, error: "Enter the customer's name." };
  try {
    const { customer, merged } = await addOrMergeCustomer(db, key, user.vendorId, {
      name: p.name.trim() || "Customer",
      phone: primaryIsEmail ? secondary || null : primary,
      email: primaryIsEmail ? primary : secondary || null,
      enteredFirst: primaryIsEmail ? "EMAIL" : "PHONE",
      division: p.division || null,
      district: p.district.trim() || null,
      address: p.address.trim() || null,
      priorityLevelId: p.priorityLevelId || null,
    });
    // An agent who adds a customer looks after them.
    if (!merged && user.role === "AGENT") await assignCustomers(db, [customer.id], user.id, "CALL");
    await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: merged ? "customer_merged" : "customer_created", detail: customerLabel(customer.number) } });
    revalidatePath("/customers");
    const label = customerLabel(customer.number);
    return {
      ok: true,
      id: customer.id,
      message: merged ? `Added to ${key.decrypt(customer.nameEnc)} (${label}). No new ID was created.` : `New customer ${label} created.`,
    };
  } catch (error) {
    if (error instanceof CustomerInputError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Bulk import (brand admins only): the CSV text the browser read from the chosen file. */
export async function importCsv(text: string): Promise<Result<{ report: Omit<ImportReport, "createdIds"> }>> {
  const { db, key, user } = await vendorContext();
  if (user.role !== "VENDOR_ADMIN") return { ok: false, error: "Only the brand admin can import customers." };
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "The file is empty." };
  if (text.length > IMPORT_MAX_BYTES) return { ok: false, error: "The file is too big. Keep it under 2 MB (about 5,000 customers)." };
  try {
    const { createdIds, ...report } = await importCustomers(db, key, user.vendorId, readImportCsv(text));
    if (report.created || report.merged) {
      await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "customers_imported", detail: `${report.created} new, ${report.merged} merged, ${report.skipped} skipped` } });
      revalidatePath("/customers");
      revalidatePath("/");
    }
    return { ok: true, report };
  } catch (error) {
    if (error instanceof ImportFileError) return { ok: false, error: error.message };
    console.error("CSV import failed", error);
    return { ok: false, error: "The import stopped part way. Customers saved so far are kept; upload the same file again to finish (they won't be duplicated)." };
  }
}
