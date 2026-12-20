"use client";
/** Assign to an agent (UI canvas): from Today's list (task + how many) or the ticked rows. */
import { useState, useTransition } from "react";
import type { Channel } from "@followy/db";
import { Button, Modal, Notice, Select, num } from "@followy/ui";
import { assignPool, assignSelected } from "@/app/(panel)/customers/actions";

export type AgentOpt = { id: string; name: string; assigned: number };

type Props =
  | { mode: "pool"; pool: Record<Channel, number>; agents: AgentOpt[]; onClose: () => void; onDone: (message: string) => void }
  | { mode: "selected"; ids: string[]; agents: AgentOpt[]; onClose: () => void; onDone: (message: string) => void };

export function AssignModal(props: Props) {
  const { agents, onClose, onDone } = props;
  const [agentId, setAgentId] = useState(agents[0]?.id ?? "");
  const [channel, setChannel] = useState<Channel>("CALL");
  const max = props.mode === "pool" ? Math.max(0, props.pool[channel]) : props.ids.length;
  const [count, setCount] = useState(Math.min(50, max) || 1);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = Math.max(1, Math.min(count, Math.max(1, max)));

  function assign() {
    setError(null);
    start(async () => {
      const r = props.mode === "pool" ? await assignPool(agentId, channel, n) : await assignSelected(props.ids, agentId === "none" ? null : agentId);
      if (r.ok) onDone(r.message);
      else setError(r.error);
    });
  }

  const poolTotal = props.mode === "pool" ? props.pool.CALL + props.pool.SMS + props.pool.EMAIL : 0;
  return (
    <Modal title="Assign to an agent" onClose={onClose} width={460}>
      <p className="m-0 text-body">
        {props.mode === "pool"
          ? `Today's AI list has ${num(poolTotal)} unassigned customers (${props.pool.CALL} call, ${props.pool.SMS} SMS, ${props.pool.EMAIL} email). Pick an agent and a number.`
          : `${props.ids.length} selected customers will go to this agent.`}
      </p>
      {agents.length === 0 ? (
        <Notice tone="warning">You have no active agents yet. Add one on the Agents page first.</Notice>
      ) : (
        <label className="flex flex-col gap-1.5 font-semibold">Which agent?
          <Select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name} (has {a.assigned})</option>)}
            {props.mode === "selected" && <option value="none">Nobody (remove assignment)</option>}
          </Select>
        </label>
      )}
      {props.mode === "pool" && (
        <>
          <label className="flex flex-col gap-1.5 font-semibold">Task
            <Select value={channel} onChange={(e) => { const c = e.target.value as Channel; setChannel(c); setCount(Math.min(50, props.pool[c]) || 1); }}>
              <option value="CALL">Call</option><option value="SMS">Send SMS</option><option value="EMAIL">Send email</option>
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 font-semibold">How many customers for this agent? (max {max})
            <div className="flex items-center gap-3">
              <input type="range" min={1} max={Math.max(1, max)} value={n} onChange={(e) => setCount(Number(e.target.value))} disabled={max === 0} className="flex-1 accent-teal" />
              <input type="number" min={1} max={Math.max(1, max)} value={n} onChange={(e) => setCount(Number(e.target.value) || 1)} aria-label="Number of customers" className="w-20 rounded-lg border border-field p-2" />
            </div>
          </label>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" onClick={assign} disabled={pending || agents.length === 0 || (props.mode === "pool" && max === 0)}>{pending ? "Assigning…" : "Assign"}</Button>
      </div>
    </Modal>
  );
}
