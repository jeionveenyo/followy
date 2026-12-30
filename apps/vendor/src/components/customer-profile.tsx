"use client";
/** Customer profile (UI canvas): details, order summary, reminders, AI insights, voice notes, timeline, orders, logistics. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Chip, Field, Input, Modal, Notice, Select, Textarea, buttonClass, daysAgo, dayMonth, dueLabel, num, shortDate, dateTime } from "@followy/ui";
import type { CustomerProfile as Profile } from "@/lib/data/customers";
import {
  addPendingOrder, addReminder, completeReminder, deleteCustomer, logConversation, removeSpecialDate, saveDeliveryEntry, saveDetails, setAssignee, setOrderStatus, setPriority,
} from "@/app/(panel)/customers/[id]/actions";
import { ContactButtons, WhatsAppIcon } from "./contact-customer";
import { CHANNEL, DIVISIONS, MOOD, ORDER_STATUS, OUTCOME, RATING, TASK_REASON, contactText, levelStyle } from "./labels";
import { Toast } from "./toast";
import { UpdateModal, type CourierOpt, type Level } from "./update-modal";
import { useSpeech, type SpeechLang } from "./use-speech";

type Props = {
  c: Profile & { label: string };
  levels: Level[];
  couriers: CourierOpt[];
  agents: Array<{ id: string; name: string }>;
  canAssign: boolean;
  canDelete: boolean;
  /** Followy's sending account is connected. */
  emailReady: boolean;
  merged: boolean;
};

const card = "min-w-0 rounded-[14px] border border-line bg-white p-[18px]";
const h2 = "m-0 text-base font-bold";
const STATUS_KEYS = ["PENDING", "DELIVERED", "RETURNED", "CANCELLED"] as const;

export function CustomerProfileView({ c, levels, couriers, agents, canAssign, canDelete, emailReady, merged }: Props) {
  const router = useRouter();
  const [toast, setToast] = useState(merged ? "This phone or email already belongs to this customer, so no new ID was made." : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [updating, setUpdating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [logistics, setLogistics] = useState<string | null>(null);
  const now = new Date();

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, message?: string, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Something went wrong.");
      if (message) setToast(message);
      after?.();
      router.refresh();
    });
  }

  const initials = (c.name ?? "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const rt = RATING[c.rating]!;
  const decided = c.deliveredOrders + c.returnedOrders;
  const lastFu = c.followUps[0];
  const suggestion = c.followUps.find((f) => f.suggestion)?.suggestion ?? "Ask how the last order was and share this week's new arrivals.";
  const lvl = levelStyle(c.priorityLevel);

  return (
    <>
      <Link href="/customers" className="font-semibold no-underline">← Back to customers</Link>
      <Toast message={toast} onClose={() => setToast("")} />
      {error && <Notice tone="error">{error}</Notice>}

      <header className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-line bg-white p-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div aria-hidden="true" className="flex size-14 flex-none items-center justify-center rounded-full bg-teal-soft text-[22px] font-bold text-teal-dark">{initials}</div>
          <div className="min-w-0">
            <h1 className="m-0 text-2xl font-bold">{c.name}</h1>
            <div className="mt-0.5 text-body">{[c.label, c.phone, c.email].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-body">Priority Level
            <select value={c.priorityLevel?.id ?? ""} onChange={(e) => run(() => setPriority(c.id, e.target.value), "Priority Level saved.")} className="rounded-full border-0 px-3.5 py-2 text-sm font-semibold" style={{ background: lvl.bg, color: lvl.fg }}>
              {levels.map((l) => <option key={l.id} value={l.id}>{l.name} customer</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-body">Assigned agent
            <select value={c.assignedTo?.id ?? ""} disabled={!canAssign} onChange={(e) => run(() => setAssignee(c.id, e.target.value || null), e.target.value ? "Customer assigned." : "Assignment removed.")} className="rounded-lg border border-field bg-white px-2.5 py-2 text-sm">
              <option value="">Nobody</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              {c.assignedTo && !agents.some((a) => a.id === c.assignedTo!.id) && <option value={c.assignedTo.id}>{c.assignedTo.name}</option>}
            </select>
          </label>
          <Button type="button" onClick={() => setUpdating(true)}>Update</Button>
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-[18px]">
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-[18px]">
          <section aria-labelledby="ih" className={card}>
            <div className="mb-3 flex items-center justify-between gap-2"><h2 id="ih" className={h2}>Customer details</h2><button type="button" onClick={() => setEditing(true)} className="cursor-pointer border-0 bg-transparent font-semibold text-teal">Edit</button></div>
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
              <Item label="Division" value={c.division ?? "—"} />
              <Item label="District" value={c.district ?? "—"} />
              <div className="col-span-2"><dt className="text-xs text-muted">Address (as the customer wrote it)</dt><dd className="m-0 mt-0.5">{c.address ?? "—"}</dd></div>
              <Item label="First purchase" value={shortDate(c.firstPurchaseAt)} />
              <Item label="Onboarded to Followy" value={shortDate(c.createdAt)} />
              <Item label="Last purchase" value={daysAgo(c.lastPurchaseAt, now)} />
              <Item label="Average gap between orders" value={c.avgGapDays !== null ? `${c.avgGapDays} days` : "—"} />
              <Item label="Last follow-up" value={c.lastFollowUpAt ? daysAgo(c.lastFollowUpAt, now) : "Never"} />
            </dl>
          </section>

          <section aria-labelledby="oh" className={card}>
            <h2 id="oh" className={`${h2} mb-3`}>Order summary</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <Tile label="Total orders" value={num(c.totalOrders)} bg="#FBF8F3" />
              <Tile label="Pending decision" value={num(c.pendingOrders)} bg="#FCEBC2" fg="#7A5410" />
              <Tile label="Delivered" value={num(c.deliveredOrders)} bg="#E6F4F1" fg="#0E7C6B" lfg="#0A5F52" />
              <Tile label={c.paidReturnOrders ? `Returned (${num(c.paidReturnOrders)} paid)` : "Returned"} value={num(c.returnedOrders)} bg="#FDF5E2" fg="#8A5F0D" lfg="#7A5410" />
              <Tile label="Cancelled" value={num(c.cancelledOrders)} bg="#FFF1EE" fg="#B4382A" lfg="#9A2E22" />
              <div className="rounded-[10px] bg-sand-2 p-3">
                <div className="text-xs text-muted">Delivery rating</div>
                <div className="mt-1"><Chip style={rt.style} className="px-2.5 py-1 text-[13px] font-bold">{rt.label}</Chip></div>
                <div className="mt-1 text-xs text-muted">{decided ? `${Math.round((c.deliveredOrders / decided) * 100)}% delivered` : "No deliveries yet"}</div>
              </div>
              <Tile label="Ordered amount" value={`৳${num(c.orderedAmount)}`} bg="#FBF8F3" small />
              <Tile label="Delivered amount" value={`৳${num(c.deliveredAmount)}`} bg="#FBF8F3" fg="#0E7C6B" small />
            </div>
            <h3 className="mt-3.5 mb-2 text-sm font-bold">Courier record (delivered / sent)</h3>
            <div className="flex flex-col gap-1.5">
              {c.couriers.length === 0 && <div className="rounded-lg border border-line px-3 py-2 text-body">No deliveries yet</div>}
              {c.couriers.map((k) => {
                const r = k.delivered / k.sent;
                return <div key={k.name} className="flex justify-between rounded-lg border border-line px-3 py-2"><span>{k.name}</span><strong style={{ color: r >= 0.8 ? "#0A5F52" : r >= 0.5 ? "#7A5410" : "#B4382A" }}>{k.delivered}/{k.sent}</strong></div>;
              })}
            </div>
          </section>

          <Reminders c={c} now={now} pending={pending} run={run} />
        </div>

        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-[18px]">
          <section aria-labelledby="aih" className="grid gap-3.5 rounded-[14px] bg-ink p-[18px] text-[#E9E3D8]" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
            <h2 id="aih" className="col-span-full m-0 flex items-center gap-2 text-base text-white">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F5B841" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z" /></svg>
              AI insights
            </h2>
            <div><div className="text-xs text-slate-400">Customer mood (last contact)</div><div className="mt-1 text-lg font-bold" style={{ color: c.lastMood ? (c.lastMood === "HAPPY" ? "#6FD3BF" : c.lastMood === "NEUTRAL" ? "#F5B841" : "#FF8A7D") : "#fff" }}>{c.lastMood ? MOOD[c.lastMood].label : "Not known yet"}</div></div>
            <div><div className="text-xs text-slate-400">Next follow-up</div><div className="mt-1 text-lg font-bold text-white">{c.nextFollowUpAt ? dueLabel(c.nextFollowUpAt, now).label : "Not set"}</div></div>
            <div className="col-span-full rounded-[10px] bg-ink-2 p-3">
              <div className="text-xs text-slate-400">What to say on the next call</div>
              <div className="mt-1 leading-relaxed text-sand-2">{suggestion}</div>
            </div>
          </section>

          <LogConversation c={c} emailReady={emailReady} onSaved={(m) => { setToast(m); router.refresh(); }} onError={setError} pending={pending} run={run} />

          <section aria-labelledby="th" className={card}>
            <h2 id="th" className={`${h2} mb-3.5`}>Conversation history (timeline)</h2>
            {c.followUps.length === 0 ? <p className="m-0 text-muted">No calls or notes yet.</p> : (
              <ol className="m-0 flex list-none flex-col p-0">
                {c.followUps.map((f) => {
                  const mood = f.mood ? MOOD[f.mood] : null;
                  const contact = contactText(f, c.name ?? "the customer");
                  const icon = f.summary || f.outcome === "LEVEL" ? "AI" : f.channel === "CALL" ? "☎" : f.channel === "SMS" ? "SMS" : f.channel === "WHATSAPP" ? <WhatsAppIcon size={16} /> : "@";
                  return (
                    <li key={f.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full text-xs font-bold" style={icon === "AI" ? { background: "#D7EFEA", color: "#0A5F52" } : { background: "#F1ECE3", color: "#334155" }}>{icon}</span>
                        <span aria-hidden="true" className="min-h-4 w-0.5 flex-1 bg-line" />
                      </div>
                      <div className="min-w-0 flex-1 pb-[18px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong>{f.agent}</strong>
                          <span className="text-xs text-muted">{dateTime(f.createdAt)} · {f.outcome === "NOTE" ? "Note" : f.outcome === "HISTORY" ? "First history from courier records" : f.outcome === "LEVEL" ? "Automatic message" : `${CHANNEL[f.channel].label} · ${OUTCOME[f.outcome]}`}</span>
                          {mood && <Chip style={mood.chip}>{mood.label}</Chip>}
                        </div>
                        {f.summary && <p className="m-0 mt-1.5 leading-relaxed text-[#334155]">{f.outcome !== "HISTORY" && <strong>Voice summary: </strong>}{f.summary}</p>}
                        {contact && <p className="m-0 mt-1.5 font-semibold text-[#334155]">{contact}</p>}
                        {f.note && <p className="m-0 mt-1.5 leading-relaxed whitespace-pre-line text-[#334155]">{f.note}</p>}
                        {!f.summary && !f.note && !contact && <p className="m-0 mt-1.5 text-muted">{OUTCOME[f.outcome]}.</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>

      <Orders c={c} couriers={couriers} pending={pending} run={run} />

      <section aria-labelledby="lh" className={`${card} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 id="lh" className={h2}>Logistics records</h2>
          {c.orders.length > 0 && <button type="button" onClick={() => setLogistics(c.orders[0]!.id)} className={buttonClass("secondary", "sm")}>+ Add delivery entry</button>}
        </div>
        <div className="table-box max-h-[calc(100vh-48px)] rounded-[10px] border border-line">
          <table className="data-table" style={{ minWidth: 720 }}>
            <thead><tr><th scope="col">Courier</th><th scope="col">Order ID</th><th scope="col">Consignment ID</th><th scope="col">Sent on</th><th scope="col">Delivered on</th><th scope="col">Entered by</th><th scope="col"><span className="sr-only">Edit</span></th></tr></thead>
            <tbody>
              {c.orders.filter((o) => o.courier || o.consignmentId || o.sentAt).map((o) => (
                <tr key={o.id}>
                  <th scope="row">{o.courier ?? "—"}</th><td>{o.label}</td><td>{o.consignmentId ?? "—"}</td><td>{dayMonth(o.sentAt)}</td>
                  <td>{o.status === "RETURNED" ? `${o.paidReturn ? "Paid return" : "Returned"} ${dayMonth(o.decidedAt)}` : o.status === "CANCELLED" ? "Cancelled" : o.deliveryDate ? dayMonth(o.deliveryDate) : o.status === "PENDING" ? "On the way" : "—"}</td>
                  <td>{o.enteredBy ?? (o.fromCourier ? "Courier data" : "—")}</td>
                  <td><button type="button" onClick={() => setLogistics(o.id)} className="cursor-pointer border-0 bg-transparent font-semibold text-teal">Edit</button></td>
                </tr>
              ))}
              {!c.orders.some((o) => o.courier || o.consignmentId || o.sentAt) && <tr><td colSpan={7} className="text-muted">No delivery entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {canDelete && (
        <div className="flex justify-end">
          <button type="button" className={buttonClass("danger", "sm")} onClick={() => {
            if (!window.confirm(`Delete ${c.name} and all their orders and notes? This can't be undone.`)) return;
            run(() => deleteCustomer(c.id), undefined, () => router.push("/customers"));
          }}>Delete customer</button>
        </div>
      )}

      {updating && (
        <UpdateModal
          customer={{ id: c.id, name: c.name ?? "", contact: c.phone ?? c.email ?? "", label: c.label, levelId: c.priorityLevel?.id ?? null }}
          levels={levels}
          couriers={couriers}
          onClose={() => setUpdating(false)}
          onSaved={(m) => { setUpdating(false); setToast(m); router.refresh(); }}
        />
      )}
      {editing && <EditDetails c={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); setToast("Details saved."); router.refresh(); }} />}
      {logistics && <DeliveryEntry c={c} couriers={couriers} orderId={logistics} onClose={() => setLogistics(null)} onSaved={() => { setLogistics(null); setToast("Delivery entry saved."); router.refresh(); }} />}
    </>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="m-0 mt-0.5 font-semibold">{value}</dd></div>;
}

function Tile({ label, value, bg, fg, lfg, small }: { label: string; value: string; bg: string; fg?: string; lfg?: string; small?: boolean }) {
  return (
    <div className="rounded-[10px] p-3" style={{ background: bg }}>
      <div className="text-xs" style={{ color: lfg ?? fg ?? "#64748B" }}>{label}</div>
      <div className={small ? "text-xl font-bold" : "text-[22px] font-bold"} style={fg ? { color: fg } : undefined}>{value}</div>
    </div>
  );
}

type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, message?: string, after?: () => void) => void;

function Reminders({ c, now, pending, run }: { c: Props["c"]; now: Date; pending: boolean; run: Run }) {
  const [kind, setKind] = useState("call");
  const [at, setAt] = useState("");
  const [text, setText] = useState("");
  const nextDate = (m: number, d: number) => {
    const y = now.getUTCFullYear();
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getTime() < now.getTime() - 86_400_000) t.setUTCFullYear(y + 1);
    return t;
  };
  return (
    <section aria-labelledby="rh" className={`${card} flex flex-col gap-3`}>
      <h2 id="rh" className={h2}>Reminders and special dates</h2>
      {c.tasks.length === 0 && c.specialDates.length === 0 && <p className="m-0 text-muted">No reminders yet.</p>}
      {c.tasks.map((t) => {
        const d = dueLabel(t.dueAt, now);
        return (
          <div key={t.id} className="flex items-center justify-between gap-2.5 rounded-[10px] border border-line p-3">
            <div className="min-w-0">
              <div className="font-semibold">{t.note ?? TASK_REASON[t.reason]}</div>
              <div className="mt-0.5 text-xs text-muted">{TASK_REASON[t.reason]} · {d.label} · {t.assignedTo ?? "Unassigned"}</div>
            </div>
            <button type="button" disabled={pending} onClick={() => run(() => completeReminder(c.id, t.id), "Reminder marked done.")} className="flex-none cursor-pointer rounded-lg border-0 px-3 py-2 text-[13px] font-semibold whitespace-nowrap" style={d.due ? { background: "#FF6B5B", color: "#13212E" } : { background: "#F1ECE3", color: "#334155" }}>
              {d.due ? "Due now · Done" : "Mark done"}
            </button>
          </div>
        );
      })}
      {c.specialDates.map((s) => (
        <div key={s.id} className="flex items-center justify-between gap-2.5 rounded-[10px] border border-line p-3">
          <div className="min-w-0">
            <div className="font-semibold">{s.label}</div>
            <div className="mt-0.5 text-xs text-muted">Every year · {dayMonth(nextDate(s.month, s.day))}</div>
          </div>
          <button type="button" disabled={pending} onClick={() => run(() => removeSpecialDate(c.id, s.id), "Removed.")} className="flex-none cursor-pointer rounded-lg border-0 bg-amber-soft px-3 py-2 text-[13px] font-semibold text-amber-text">Remove</button>
        </div>
      ))}
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <Field label="Type">
          <Select value={kind} onChange={(e) => setKind(e.target.value)} className="p-[9px]"><option value="call">Call reminder</option><option value="bday">Birthday</option><option value="special">Special date</option></Select>
        </Field>
        <Field label="When"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className="p-[9px]" /></Field>
        <Field label="What to do"><Input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Asked for a call at 1:30" className="p-[9px]" /></Field>
        <Button type="button" variant="dark" disabled={pending} onClick={() => run(() => addReminder(c.id, kind, at, text), "Reminder set.", () => { setAt(""); setText(""); })}>Set reminder</Button>
        <div className="text-xs text-muted">The button turns red when the time comes. Birthdays and special dates repeat every year.</div>
      </div>
    </section>
  );
}

function LogConversation({ c, emailReady, onSaved, onError, pending, run }: { c: Props["c"]; emailReady: boolean; onSaved: (message: string) => void; onError: (message: string) => void; pending: boolean; run: Run }) {
  const speech = useSpeech();
  const [lang, setLang] = useState<SpeechLang>("bn");
  const [note, setNote] = useState("");
  return (
    <section aria-labelledby="ch" className={`${card} flex flex-col gap-3`}>
      <h2 id="ch" className={h2}>Log a conversation</h2>
      <ContactButtons customer={{ id: c.id, name: c.name ?? "the customer", phone: c.phone, email: c.email }} emailReady={emailReady} onSaved={onSaved} onError={onError} />
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sand-2 p-3.5">
        <button type="button" onClick={() => (speech.recording ? speech.stop() : speech.start(lang))} aria-pressed={speech.recording} className="flex cursor-pointer items-center gap-2 rounded-full border-0 px-[18px] py-3 font-bold" style={speech.recording ? { background: "#FF6B5B", color: "#13212E" } : { background: "#13212E", color: "#fff" }}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M19 10v1a7 7 0 0 1-14 0v-1" /><path d="M12 18v4" /></svg>
          {speech.recording ? "Stop and write summary" : "Start voice recording"}
        </button>
        <label className="flex items-center gap-1.5 text-[13px] font-semibold text-body">Spoken language
          <select value={lang} onChange={(e) => setLang(e.target.value as SpeechLang)} disabled={speech.recording} className="rounded-lg border border-field bg-white p-2"><option value="bn">Bangla</option><option value="en">English</option></select>
        </label>
        {speech.recording ? (
          <span className="rec-pulse flex items-center gap-2 font-semibold text-[#B4382A]"><span className="size-2.5 rounded-full bg-coral" />Recording {speech.time}</span>
        ) : (
          <span className="text-[13px] text-body">Keep it on while you talk to the customer. Speak in Bangla or English. When you save, AI keeps a short summary and the mood under your name.</span>
        )}
      </div>
      {speech.error && <Notice tone="warning">{speech.error}</Notice>}
      {(speech.transcript || speech.interim) && (
        <div className="rounded-lg bg-sand-2 p-2.5 text-[13px]">
          <div className="mb-1 font-semibold text-body">Heard so far:</div>
          <p className="m-0">{speech.transcript} <span className="text-muted">{speech.interim}</span></p>
        </div>
      )}
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Or type a note
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did the customer say?" />
      </label>
      <div className="flex justify-end">
        <Button type="button" disabled={pending} onClick={() => { if (speech.recording) speech.stop(); run(() => logConversation(c.id, note, speech.transcript), "Saved to the timeline.", () => { setNote(""); speech.reset(); }); }}>Save note</Button>
      </div>
    </section>
  );
}

function Orders({ c, couriers, pending, run }: { c: Props["c"]; couriers: CourierOpt[]; pending: boolean; run: Run }) {
  const [amt, setAmt] = useState("");
  const [prod, setProd] = useState("");
  const [cour, setCour] = useState(couriers[0]?.id ?? "");
  return (
    <section aria-labelledby="ohh" className={`${card} flex flex-col gap-3`}>
      <h2 id="ohh" className={h2}>Orders</h2>
      <div className="flex flex-wrap items-end gap-2 rounded-[10px] bg-sand-2 p-3">
        <Field label="New order amount (৳)" className="flex-[1_1_140px]"><Input type="number" min={1} value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="e.g. 2500" className="p-[9px]" /></Field>
        <Field label="Products" className="flex-[1_1_140px]"><Input value={prod} onChange={(e) => setProd(e.target.value)} placeholder="What was ordered" className="p-[9px]" /></Field>
        <Field label="Courier" className="flex-[1_1_120px]"><Select value={cour} onChange={(e) => setCour(e.target.value)} className="p-[9px]"><option value="">No courier yet</option>{couriers.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>
        <Button type="button" disabled={pending} onClick={() => run(() => addPendingOrder(c.id, Number.parseInt(amt, 10), prod, cour), "Pending order added. Delivery check in 3 days.", () => { setAmt(""); setProd(""); })}>+ Add pending order</Button>
      </div>
      <div className="table-box max-h-[calc(100vh-48px)] rounded-[10px] border border-line">
        <table className="data-table" style={{ minWidth: 860 }}>
          <thead><tr><th scope="col" style={{ width: "8%" }}>#</th><th scope="col" style={{ width: "14%" }}>Date</th><th scope="col" style={{ width: "12%" }}>Order ID</th><th scope="col" style={{ width: "22%" }}>Products</th><th scope="col" style={{ width: "12%" }}>Courier</th><th scope="col" style={{ width: "12%" }}>Amount</th><th scope="col" style={{ width: "20%" }}>Status</th></tr></thead>
          <tbody>
            {c.orders.length === 0 && <tr><td colSpan={7} className="text-muted">No orders yet.</td></tr>}
            {c.orders.map((o, i) => {
              const st = ORDER_STATUS[o.status].style;
              return (
                <tr key={o.id}>
                  <th scope="row">{c.orders.length - i}</th><td>{shortDate(o.orderedAt)}</td><td>{o.label}</td><td>{o.products ?? "—"}</td><td>{o.courier ?? "—"}</td><td className="font-semibold">৳{num(o.amount)}</td>
                  <td>
                    <select aria-label={`Status of order ${o.label}`} value={o.status} disabled={pending} onChange={(e) => run(() => setOrderStatus(c.id, o.id, e.target.value), `Order ${o.label} marked ${e.target.value.toLowerCase()}.`)} className="rounded-full border border-field px-2.5 py-[5px] text-xs font-semibold" style={{ background: st.bg, color: st.fg }}>
                      {STATUS_KEYS.map((s) => <option key={s} value={s}>{ORDER_STATUS[s].label}</option>)}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function EditDetails({ c, onClose, onSaved }: { c: Props["c"]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: c.name ?? "", phone: c.phone ?? "", email: c.email ?? "", address: c.address ?? "", division: c.division ?? "", district: c.district ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Edit customer details" onClose={onClose}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Field label="Name"><Input value={f.name} onChange={set("name")} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set("phone")} inputMode="tel" /></Field>
        <Field label="Email"><Input value={f.email} onChange={set("email")} type="email" /></Field>
        <Field label="Division"><Select value={f.division} onChange={set("division")}><option value="">Choose…</option>{DIVISIONS.map((d) => <option key={d}>{d}</option>)}</Select></Field>
        <Field label="District"><Input value={f.district} onChange={set("district")} /></Field>
      </div>
      <Field label="Address"><Input value={f.address} onChange={set("address")} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={pending} onClick={() => start(async () => { const r = await saveDetails(c.id, f); if (r.ok) onSaved(); else setError(r.error); })}>Save</Button>
      </div>
    </Modal>
  );
}

function DeliveryEntry({ c, couriers, orderId, onClose, onSaved }: { c: Props["c"]; couriers: CourierOpt[]; orderId: string; onClose: () => void; onSaved: () => void }) {
  const toDate = (d: Date | null) => (d ? new Date(d.getTime() + 6 * 3_600_000).toISOString().slice(0, 10) : "");
  const pick = (id: string) => {
    const o = c.orders.find((x) => x.id === id)!;
    return { orderId: id, courierId: o.courierId ?? "", consignmentId: o.consignmentId ?? "", sentOn: toDate(o.sentAt), deliveredOn: toDate(o.deliveryDate) };
  };
  const [f, setF] = useState(pick(orderId));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title="Delivery entry" subtitle="The logistics record for one order: courier, consignment ID and dates." onClose={onClose} width={480}>
      <Field label="Order"><Select value={f.orderId} onChange={(e) => setF(pick(e.target.value))}>{c.orders.map((o) => <option key={o.id} value={o.id}>{o.label} · ৳{num(o.amount)} · {shortDate(o.orderedAt)}</option>)}</Select></Field>
      <Field label="Courier"><Select value={f.courierId} onChange={(e) => setF({ ...f, courierId: e.target.value })}><option value="">No courier</option>{couriers.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>
      <Field label="Consignment ID"><Input value={f.consignmentId} onChange={(e) => setF({ ...f, consignmentId: e.target.value })} placeholder="e.g. PTH-88231907" /></Field>
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Sent on"><Input type="date" value={f.sentOn} onChange={(e) => setF({ ...f, sentOn: e.target.value })} /></Field>
        <Field label="Delivered on"><Input type="date" value={f.deliveredOn} onChange={(e) => setF({ ...f, deliveredOn: e.target.value })} /></Field>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={pending} onClick={() => start(async () => { const r = await saveDeliveryEntry(c.id, f); if (r.ok) onSaved(); else setError(r.error); })}>Save entry</Button>
      </div>
    </Modal>
  );
}
