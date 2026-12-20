"use client";
/**
 * The Update popup (UI canvas): 1. Priority Level, 2. Orders (decide pending,
 * add new), 3. Follow-up (outcome, note or voice, next follow-up). One save.
 */
import { useEffect, useState, useTransition } from "react";
import { Button, Field, Modal, Notice, Select, Textarea, Input, num, daysAgo } from "@followy/ui";
import { loadUpdateData, previewAutoFollowUp, saveUpdate } from "@/app/(panel)/customers/actions";
import { ORDER_STATUS, OUTCOME_OPTIONS } from "./labels";
import { useSpeech, type SpeechLang } from "./use-speech";

export type Level = { id: string; name: string };
export type CourierOpt = { id: string; name: string };

type Data = NonNullable<Awaited<ReturnType<typeof loadUpdateData>>>;

type Props = {
  customer: { id: string; name: string; contact: string; label: string; levelId: string | null };
  levels: Level[];
  couriers: CourierOpt[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

const STATUS_KEYS = ["PENDING", "DELIVERED", "RETURNED", "CANCELLED"] as const;

export function UpdateModal({ customer, levels, couriers, onClose, onSaved }: Props) {
  const [data, setData] = useState<Data | null>(null);
  const [levelId, setLevelId] = useState(customer.levelId ?? "");
  const [decisions, setDecisions] = useState<Record<string, { status: string; courierId: string | null }>>({});
  const [newOrders, setNewOrders] = useState<Array<{ amount: number; courierId: string | null; products: string | null }>>([]);
  const [nAmt, setNAmt] = useState("");
  const [nCour, setNCour] = useState(couriers[0]?.id ?? "");
  const [nProd, setNProd] = useState("");
  const [outcome, setOutcome] = useState("TALKED");
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const [lang, setLang] = useState<SpeechLang>("bn");
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const speech = useSpeech();

  useEffect(() => {
    loadUpdateData(customer.id).then((d) => {
      if (!d) return setError("You can't update this customer.");
      setData(d);
      setDecisions(Object.fromEntries(d.pending.map((o) => [o.id, { status: "PENDING", courierId: o.courierId }])));
    });
  }, [customer.id]);

  const decided = Object.values(decisions).map((d) => d.status).filter((s) => s !== "PENDING");
  useEffect(() => {
    let live = true;
    previewAutoFollowUp(decided, newOrders.length, outcome).then((t) => live && setAutoNote(t));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decided.join(","), newOrders.length, outcome]);

  const hintLevel = data?.priorityHint ? levels.find((l) => l.name === data.priorityHint) : null;

  function addOrder() {
    const a = Number.parseInt(nAmt, 10);
    if (!Number.isInteger(a) || a <= 0) return setError("Enter the new order amount in Taka.");
    setError(null);
    setNewOrders((o) => [...o, { amount: a, courierId: nCour || null, products: nProd.trim() || null }]);
    setNAmt("");
    setNProd("");
    setOutcome("ORDERED");
  }

  function save() {
    if (speech.recording) speech.stop();
    setError(null);
    start(async () => {
      const r = await saveUpdate({
        customerId: customer.id,
        priorityLevelId: levelId || null,
        decisions: Object.entries(decisions).map(([orderId, d]) => ({ orderId, ...d })),
        newOrders,
        outcome,
        note,
        transcript: speech.transcript,
        next,
      });
      if (r.ok) onSaved(r.message);
      else setError(r.error);
    });
  }

  return (
    <Modal title={`Update: ${customer.name}`} subtitle={`${customer.contact} · ${customer.label}${data ? ` · ${data.summary}` : ""}`} onClose={onClose} width={640}>
      {!data && !error && <p className="m-0 text-muted">Loading…</p>}
      {data && (
        <>
          <div className="rounded-[10px] border border-[#A9DCD2] bg-teal-mist p-3 text-[13px] text-teal-dark"><strong>AI suggestion:</strong> {data.reason}</div>

          <fieldset className="m-0 flex flex-col gap-2.5 rounded-xl border border-line p-3.5">
            <legend className="px-1.5 font-bold">1. Priority Level</legend>
            <Select aria-label="Priority Level" value={levelId} onChange={(e) => setLevelId(e.target.value)}>
              {levels.map((l) => <option key={l.id} value={l.id}>{l.name} customer</option>)}
            </Select>
            {hintLevel && hintLevel.id !== levelId && (
              <div className="flex items-center justify-between gap-2.5 rounded-lg border border-[#F5D58C] bg-[#FDF5E2] p-2.5 text-[13px] text-amber-text">
                <span>AI: based on this order history, {hintLevel.name} customer fits better.</span>
                <button type="button" onClick={() => setLevelId(hintLevel.id)} className="cursor-pointer rounded-lg border-0 bg-ink px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white">Use it</button>
              </div>
            )}
          </fieldset>

          <fieldset className="m-0 flex flex-col gap-2.5 rounded-xl border border-line p-3.5">
            <legend className="px-1.5 font-bold">2. Orders</legend>
            {data.pending.length === 0 && newOrders.length === 0 && <div className="text-[13px] text-muted">No pending orders.</div>}
            {data.pending.length > 0 && <div className="text-[13px] text-body">Pending orders waiting for a decision. Change the status once the courier confirms.</div>}
            {data.pending.map((o) => {
              const d = decisions[o.id] ?? { status: "PENDING", courierId: o.courierId };
              const st = ORDER_STATUS[d.status as keyof typeof ORDER_STATUS].style;
              return (
                <div key={o.id} className="grid items-center gap-2 rounded-[10px] border border-line p-2.5" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" }}>
                  <div><strong>{o.label}</strong><div className="text-xs text-muted">{daysAgo(new Date(o.orderedAt))} · ৳{num(o.amount)}{o.products ? ` · ${o.products}` : ""}</div></div>
                  <Select aria-label={`Courier for order ${o.label}`} value={d.courierId ?? ""} onChange={(e) => setDecisions({ ...decisions, [o.id]: { ...d, courierId: e.target.value || null } })} className="p-2">
                    <option value="">No courier</option>
                    {couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <Select aria-label={`Status of order ${o.label}`} value={d.status} onChange={(e) => setDecisions({ ...decisions, [o.id]: { ...d, status: e.target.value } })} className="p-2 font-semibold" style={{ background: st.bg, color: st.fg }}>
                    {STATUS_KEYS.map((s) => <option key={s} value={s}>{ORDER_STATUS[s].label}</option>)}
                  </Select>
                </div>
              );
            })}
            {newOrders.map((o, i) => (
              <div key={i} className="flex items-center justify-between rounded-[10px] border border-dashed border-teal bg-teal-mist px-3 py-2 text-[13px]">
                <span><strong>New pending order</strong> · ৳{num(o.amount)} · {couriers.find((c) => c.id === o.courierId)?.name ?? "No courier"}{o.products ? ` · ${o.products}` : ""}</span>
                <button type="button" onClick={() => setNewOrders(newOrders.filter((_, j) => j !== i))} className="cursor-pointer border-0 bg-transparent font-semibold text-coral-text">Remove</button>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-2 border-t border-dashed border-line pt-2.5">
              <Field label="New order amount (৳)" className="flex-[1_1_120px]"><Input type="number" min={1} value={nAmt} onChange={(e) => setNAmt(e.target.value)} placeholder="e.g. 2500" className="p-[9px]" /></Field>
              <Field label="Products" className="flex-[1_1_120px]"><Input value={nProd} onChange={(e) => setNProd(e.target.value)} placeholder="What was ordered" className="p-[9px]" /></Field>
              <Field label="Courier" className="flex-[1_1_110px]">
                <Select value={nCour} onChange={(e) => setNCour(e.target.value)} className="p-[9px]">
                  <option value="">No courier yet</option>
                  {couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Button type="button" variant="soft" onClick={addOrder}>+ Add as pending order</Button>
            </div>
          </fieldset>

          <fieldset className="m-0 flex flex-col gap-2.5 rounded-xl border border-line p-3.5">
            <legend className="px-1.5 font-bold">3. Follow-up</legend>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Outcome
              <Select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                {OUTCOME_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Note
              <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did the customer say?" />
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => (speech.recording ? speech.stop() : speech.start(lang))}
                className="cursor-pointer rounded-full border-0 px-4 py-2.5 font-semibold text-ink"
                style={{ background: speech.recording ? "#FF6B5B" : "#F1ECE3" }}
              >
                {speech.recording ? `Stop recording (${speech.time})` : "Record voice (Bangla or English)"}
              </button>
              <Select aria-label="Spoken language" value={lang} onChange={(e) => setLang(e.target.value as SpeechLang)} disabled={speech.recording} className="w-auto p-2">
                <option value="bn">Bangla</option>
                <option value="en">English</option>
              </Select>
              {speech.recording && <span className="rec-pulse flex items-center gap-2 font-semibold text-[#B4382A]"><span className="size-2.5 rounded-full bg-coral" />Listening</span>}
            </div>
            {speech.error && <Notice tone="warning">{speech.error}</Notice>}
            {(speech.transcript || speech.interim) && (
              <div className="rounded-lg bg-sand-2 p-2.5 text-[13px]">
                <div className="mb-1 font-semibold text-body">Heard so far (AI writes a short summary and the mood when you save):</div>
                <p className="m-0">{speech.transcript} <span className="text-muted">{speech.interim}</span></p>
                {speech.transcript && !speech.recording && <button type="button" onClick={speech.reset} className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-coral-text">Clear recording</button>}
              </div>
            )}
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Next follow-up
              <Input type="datetime-local" value={next} onChange={(e) => setNext(e.target.value)} />
            </label>
            <div className="rounded-lg bg-teal-mist p-2.5 text-[13px] text-teal-dark">
              {next ? "Next follow-up set by you." : autoNote ? `If you leave the date empty, Followy sets one automatically: "${autoNote}.` : "No follow-up needed after this. The customer leaves today's list."}
            </div>
          </fieldset>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" onClick={save} disabled={!data || pending}>{pending ? "Saving…" : "Save update"}</Button>
      </div>
    </Modal>
  );
}
