"use server";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createPasswordLink, hashPassword, INVITE_HOURS, sendVendorEmail } from "@followy/auth";
import { emails } from "@followy/mail";
import { PERMISSIONS } from "@followy/core";
import { baseClient, normalizeEmail } from "@followy/db";
import { adminContext } from "@/lib/require-admin";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Easy to read out on the phone: no 0/O or 1/l. */
export async function tempPassword(): Promise<string> {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 10 }, () => chars[randomInt(chars.length)]).join("");
}

const ALLOWED = Object.values(PERMISSIONS) as string[];

/**
 * New agents and password resets get an email with a set-password link.
 * Only if the email can't be sent is a temporary password shown on screen.
 */
type Access = { emailed: true; password: null } | { emailed: false; password: string };

export async function addAgent(name: string, email: string, seeAll: boolean): Promise<Result<Access & { message: string }>> {
  const { db, user, vendor } = await adminContext();
  const clean = normalizeEmail(email);
  if (!name.trim()) return { ok: false, error: "Enter the agent's name." };
  if (!clean) return { ok: false, error: "Enter a valid email." };
  const [taken] = await baseClient("vendor").$queryRaw<{ id: string }[]>`SELECT id FROM auth_find_user(${clean})`;
  if (taken) return { ok: false, error: "This email already has a Followy login." };
  const password = await tempPassword();
  const agent = await db.user.create({
    data: { vendorId: user.vendorId, name: name.trim(), email: clean, passwordHash: await hashPassword(password), role: "AGENT", permissions: seeAll ? [PERMISSIONS.allCustomers] : [] },
  });
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "agent_added", detail: clean } });
  revalidatePath("/agents");
  const link = await createPasswordLink(user.vendorId, agent.id, INVITE_HOURS);
  const sent = await sendVendorEmail(clean, emails.agentInvite(agent.name, vendor.name, user.name, link));
  return { ok: true, message: `${name.trim()} added.`, ...(sent.sent ? { emailed: true, password: null } : { emailed: false, password }) };
}

async function agentOf(agentId: string) {
  const ctx = await adminContext();
  const agent = await ctx.db.user.findFirst({ where: { id: agentId, role: "AGENT" } });
  return { ...ctx, agent };
}

export async function setPermission(agentId: string, permission: string, on: boolean): Promise<Result> {
  const { db, user, agent } = await agentOf(agentId);
  if (!agent || !ALLOWED.includes(permission)) return { ok: false, error: "Agent not found." };
  const permissions = on ? [...new Set([...agent.permissions, permission])] : agent.permissions.filter((p) => p !== permission);
  await db.user.update({ where: { id: agent.id }, data: { permissions } });
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "agent_access_changed", detail: `${agent.name}: ${permission} ${on ? "on" : "off"}` } });
  revalidatePath("/agents");
  return { ok: true };
}

export async function setActive(agentId: string, active: boolean): Promise<Result> {
  const { db, user, agent } = await agentOf(agentId);
  if (!agent) return { ok: false, error: "Agent not found." };
  await db.user.update({ where: { id: agent.id }, data: { active } });
  if (!active) await db.userSession.deleteMany({ where: { userId: agent.id } });
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: active ? "agent_activated" : "agent_paused", detail: agent.name } });
  revalidatePath("/agents");
  return { ok: true };
}

export async function resetPassword(agentId: string): Promise<Result<Access>> {
  const { db, user, agent, vendor } = await agentOf(agentId);
  if (!agent) return { ok: false, error: "Agent not found." };
  const password = await tempPassword();
  await db.user.update({ where: { id: agent.id }, data: { passwordHash: await hashPassword(password) } });
  await db.userSession.deleteMany({ where: { userId: agent.id } });
  await db.auditLog.create({ data: { vendorId: user.vendorId, userId: user.id, action: "agent_password_reset", detail: agent.name } });
  const link = await createPasswordLink(user.vendorId, agent.id, INVITE_HOURS);
  const sent = await sendVendorEmail(agent.email, emails.agentPasswordReset(agent.name, vendor.name, link));
  return sent.sent ? { ok: true, emailed: true, password: null } : { ok: true, emailed: false, password };
}
