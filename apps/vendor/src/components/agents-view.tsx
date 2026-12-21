"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PERMISSIONS } from "@followy/core/rules";
import { Button, Chip, Field, Input, Modal, Notice, Select, StatGrid, StatTile, buttonClass, num } from "@followy/ui";
import { addAgent, resetPassword, setActive, setPermission } from "@/app/(panel)/agents/actions";
import { Toast } from "./toast";

export type AgentRow = {
  id: string; name: string; email: string; active: boolean; permissions: string[];
  assigned: number; calls: number; missed: number; orders: number; mood: string;
};

export function AgentsView({ agents, baseFee, perAgent }: { agents: AgentRow[]; baseFee: number; perAgent: number }) {
  const router = useRouter();
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<{ who: string; email: string; password: string } | null>(null);
  const active = agents.filter((a) => a.active);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, message: string) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Something went wrong.");
      setToast(message);
      router.refresh();
    });
  }
  const has = (a: AgentRow, p: string) => a.permissions.includes(p);
  const totals = { calls: active.reduce((s, a) => s + a.calls, 0), missed: active.reduce((s, a) => s + a.missed, 0), orders: active.reduce((s, a) => s + a.orders, 0) };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="m-0 text-2xl font-bold">Agents</h1><p className="mt-1 text-body">Your team uses the same dashboard. Here you decide what each agent can see and do.</p></div>
        <button type="button" onClick={() => setAdding(true)} className={buttonClass("primary")}>+ Add agent (+৳{num(perAgent)}/month)</button>
      </header>
      <Toast message={toast} onClose={() => setToast("")} />
      {error && <Notice tone="error">{error}</Notice>}
      {secret && (
        <Notice tone="warning" className="flex flex-col gap-1">
          <strong>Temporary password for {secret.who}: <code className="rounded bg-white px-2 py-0.5 text-base select-all">{secret.password}</code></strong>
          <span>We couldn&apos;t email {secret.who}, so share it with them yourself (they sign in at this site with {secret.email}). It is shown only once; they can change it in My account.</span>
          <button type="button" onClick={() => setSecret(null)} className="self-start cursor-pointer border-0 bg-transparent p-0 font-semibold text-amber-text underline">I&apos;ve copied it</button>
        </Notice>
      )}
      <StatGrid>
        <StatTile label="Active agents" value={num(active.length)} hint={`billed at ৳${num(perAgent)} each`} />
        <StatTile label="Calls today" value={num(totals.calls)} hint="across the team" />
        <StatTile label="Missed follow-ups" value={num(totals.missed)} hint="timer passed with no update" color={totals.missed ? "#C4402F" : undefined} />
        <StatTile label="Orders from calls" value={num(totals.orders)} hint="today" />
      </StatGrid>
      <section aria-labelledby="ah" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
        <h2 id="ah" className="m-0 text-base font-bold">Team and access</h2>
        {agents.length === 0 ? <p className="m-0 text-muted">No agents yet. Add your first agent to share the call list.</p> : (
          <div className="table-box rounded-[10px] border border-line">
            <table className="data-table" style={{ minWidth: 860 }}>
              <thead><tr><th scope="col">Agent</th><th scope="col">Can see customers</th><th scope="col">Export</th><th scope="col">Delete</th><th scope="col">Assign</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id}>
                    <th scope="row">{a.name}<div className="text-xs font-normal text-muted">{a.email}</div></th>
                    <td>
                      <select aria-label={`Customer visibility for ${a.name}`} value={has(a, PERMISSIONS.allCustomers) ? "all" : "assigned"} disabled={pending} onChange={(e) => run(() => setPermission(a.id, PERMISSIONS.allCustomers, e.target.value === "all"), `Access for ${a.name} saved.`)} className="rounded-lg border border-field bg-white p-2">
                        <option value="assigned">Assigned only</option><option value="all">All customers</option>
                      </select>
                    </td>
                    {([PERMISSIONS.export, PERMISSIONS.delete, PERMISSIONS.assign] as const).map((perm) => (
                      <td key={perm}><input type="checkbox" aria-label={`${perm.split(".")[1]} for ${a.name}`} checked={has(a, perm)} disabled={pending} onChange={(e) => run(() => setPermission(a.id, perm, e.target.checked), `Access for ${a.name} saved.`)} className="size-[18px] accent-teal" /></td>
                    ))}
                    <td><Chip style={a.active ? { bg: "#D7EFEA", fg: "#0A5F52" } : { bg: "#ECE6DB", fg: "#374151" }}>{a.active ? "Active" : "Paused"}</Chip></td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" disabled={pending} onClick={() => start(async () => { const r = await resetPassword(a.id); if (!r.ok) return setError(r.error); if (r.password) setSecret({ who: a.name, email: a.email, password: r.password }); else setToast(`Emailed ${a.name} a link to choose a new password.`); })} className="cursor-pointer rounded-lg border border-field bg-white px-2.5 py-1.5 text-xs font-semibold">Reset password</button>
                        <button type="button" disabled={pending} onClick={() => run(() => setActive(a.id, !a.active), a.active ? `${a.name} paused.` : `${a.name} is active again.`)} className="cursor-pointer rounded-lg border border-field bg-white px-2.5 py-1.5 text-xs font-semibold">{a.active ? "Pause" : "Activate"}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="m-0 text-[13px] text-muted">Paused agents can&apos;t sign in and aren&apos;t billed. Their notes stay on each customer&apos;s timeline.</p>
      </section>
      <section aria-labelledby="ph" className="flex flex-col gap-3 rounded-xl border border-line bg-white p-5">
        <h2 id="ph" className="m-0 text-base font-bold">Performance today</h2>
        <div className="table-box rounded-[10px] border border-line">
          <table className="data-table" style={{ minWidth: 640 }}>
            <thead><tr><th scope="col">Agent</th><th scope="col">Assigned</th><th scope="col">Calls made</th><th scope="col">Missed follow-ups</th><th scope="col">Orders</th><th scope="col">Customer mood</th></tr></thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.id}><th scope="row">{a.name}</th><td>{num(a.assigned)}</td><td>{num(a.calls)}</td><td style={a.missed >= 3 ? { color: "#C4402F", fontWeight: 600 } : undefined}>{num(a.missed)}</td><td>{num(a.orders)}</td><td>{a.mood}</td></tr>
              ))}
              {agents.length === 0 && <tr><td colSpan={6} className="text-muted">No agents yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {adding && <AddAgent newBill={baseFee + perAgent * (active.length + 1)} onClose={() => setAdding(false)} onAdded={(who, email, password) => { setAdding(false); if (password) setSecret({ who, email, password }); setToast(`${who} added${password ? "" : ` and emailed a link to set a password`}. Your plan is now ৳${num(baseFee + perAgent * (active.length + 1))} a month.`); router.refresh(); }} />}
    </>
  );
}

function AddAgent({ newBill, onClose, onAdded }: { newBill: number; onClose: () => void; onAdded: (name: string, email: string, password: string | null) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [scope, setScope] = useState("assigned");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title="Add an agent" onClose={onClose} width={460}>
      <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Can see customers"><Select value={scope} onChange={(e) => setScope(e.target.value)}><option value="assigned">Assigned only</option><option value="all">All customers</option></Select></Field>
      <div className="rounded-[10px] bg-sand-2 p-3">Your plan goes up by ৳200 to <strong>৳{num(newBill)} / month</strong>.</div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={pending} onClick={() => start(async () => { const r = await addAgent(name, email, scope === "all"); if (r.ok) onAdded(name.trim(), email.trim().toLowerCase(), r.password); else setError(r.error); })}>{pending ? "Adding…" : "Add agent"}</Button>
      </div>
    </Modal>
  );
}
