"use client";
/**
 * Courier data page, the same in the vendor panel and the owner console:
 * upload a courier's file, connect courier APIs, see what came in. Everything
 * it shows and does comes in as props, so each app keeps its own access rules.
 */
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "./cn.ts";
import { dateTime, num, relative, taka } from "./format.ts";
import { keepInputs } from "./keep-form.ts";
import { Button, Card, CardTitle, Chip, Field, Input, Notice, Select } from "./primitives.tsx";

export type CourierState = { ok?: string; error?: string };
type FormAction = (prev: CourierState, form: FormData) => Promise<CourierState>;

export type CourierCard = {
  kind: string;
  name: string;
  fields: Array<{ name: string; label: string; secret: boolean; optional?: boolean; hint?: string }>;
  /** Null when not connected. */
  connection: { keyHint: string; autoSync: boolean; syncing: boolean; lastSyncAt: Date | null; lastError: string | null; addedByOwner: boolean; outdated: string | null } | null;
  webhookUrl: string | null;
  /** Webhook parcels that still need a file (Pathao). */
  waiting: number;
};

export type CourierImportRow = {
  id: string; fileName: string | null; courier: string | null; byOwner: boolean; status: "QUEUED" | "RUNNING" | "DONE" | "FAILED"; error: string | null; readByAi: boolean;
  rows: number; customersNew: number; customersSeen: number; parcelsNew: number; parcelsUpdated: number; delivered: number; returned: number; paidReturns: number; cancelled: number; pending: number; deliveredAmount: number;
  skipped: Array<{ reason: string; count: number; rows: number[] }>; createdAt: Date;
};

export type CourierCenterProps = {
  couriers: CourierCard[];
  imports: CourierImportRow[];
  aiReady: boolean;
  owner?: boolean;
  upload: FormAction;
  connect: FormAction;
  sync: (kind: string | null) => Promise<void>;
  setAuto: (kind: string, on: boolean) => Promise<void>;
  disconnect: (kind: string) => Promise<void>;
};

const WHAT_SYNC_BRINGS: Record<string, string> = {
  STEADFAST: "Brings in every parcel that is still moving, with the customer's name and phone, and its result when it is decided. Older parcels come only as far as Steadfast lists them in past payouts, so upload a file once for the full history.",
  PATHAO: "Pathao doesn't tell other software the customer's phone. The sync updates the result of parcels Followy already has; new parcels come in with a file from the Pathao panel.",
  REDX: "Updates the result of parcels Followy already has. New parcels come in by themselves once the webhook address below is saved in the RedX panel. Older ones need a file.",
};

/** Where the keys are in the courier's panel. */
const WHERE_KEYS_ARE: Record<string, string> = {
  PATHAO: "In the Pathao merchant panel open Developer's API, API V2.0 and press Create key. Choose \"Does not expire\", tick View orders, then copy the API token and refresh token here.",
};

const TONE: Record<CourierImportRow["status"], { label: string; bg: string; fg: string }> = {
  QUEUED: { label: "Waiting", bg: "#F1ECE3", fg: "#334155" },
  RUNNING: { label: "Working", bg: "#FCEBC2", fg: "#7A5410" },
  DONE: { label: "Done", bg: "#D7EFEA", fg: "#0A5F52" },
  FAILED: { label: "Not imported", bg: "#FFE1DC", fg: "#9A2E22" },
};

const MAX_BYTES = 8 * 1024 * 1024;

export function CourierCenter(p: CourierCenterProps) {
  const router = useRouter();
  const busy = p.imports.some((i) => i.status === "QUEUED" || i.status === "RUNNING") || p.couriers.some((c) => c.connection?.syncing);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [busy, router]);

  return (
    <>
      <Upload {...p} />
      <section aria-labelledby="connections" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="connections" className="m-0 text-base font-bold">Connect courier APIs</h2>
          {p.couriers.some((c) => c.connection) && <SyncButton label="Sync all now" busy={p.couriers.some((c) => c.connection?.syncing)} run={() => p.sync(null)} />}
        </div>
        <div className="grid items-start gap-3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))" }}>
          {p.couriers.map((c) => <Connection key={c.kind} c={c} {...p} />)}
        </div>
      </section>
      <Imports imports={p.imports} couriers={p.couriers} owner={p.owner} />
    </>
  );
}

function Upload({ upload, couriers, aiReady, owner }: CourierCenterProps) {
  const [state, action, pending] = useActionState(upload, {});
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tooBig = !!file && file.size > MAX_BYTES;

  // The upload was accepted: clear the file, so it isn't sent twice.
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.ok) setFile(null);
  }

  return (
    <Card className="flex flex-col gap-3.5">
      <div>
        <CardTitle>Upload a courier file</CardTitle>
        <p className="m-0 mt-1 text-body">Export the parcel list from the courier&apos;s panel and drop it here as it is. No need to change the columns. Each customer gets their parcels, totals and a first history on their timeline.</p>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={keepInputs((data) => { if (file) data.set("file", file); action(data); })}
      >
        <label
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); setFile(e.dataTransfer.files[0] ?? null); }}
          className={cn("flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-7 text-center focus-within:border-teal", over ? "border-teal bg-teal-mist" : "border-field bg-sand hover:border-teal")}
        >
          <span className="max-w-full text-[15px] font-bold break-words text-ink">{file ? file.name : "Choose a file or drop it here"}</span>
          <span className="text-[13px] text-body">{file ? `${num(Math.max(1, Math.round(file.size / 1024)))} KB` : "Excel, CSV, PDF or a photo, up to 8 MB and 30,000 rows"}</span>
          <input ref={input} type="file" accept=".csv,.tsv,.txt,.xls,.xlsx,.xlsm,.ods,.html,.pdf,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Courier">
            <Select name="courier" defaultValue="">
              <option value="">Find out from the file</option>
              {couriers.map((c) => <option key={c.kind} value={c.kind}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="What is in the file">
            <Select name="contains" defaultValue="">
              <option value="">All parcels, with a status column</option>
              <option value="DELIVERED">Only delivered parcels</option>
              <option value="RETURNED">Only returned parcels</option>
              <option value="CANCELLED">Only cancelled parcels</option>
            </Select>
          </Field>
        </div>
        {tooBig && <Notice tone="error">The file is bigger than 8 MB. Export a shorter date range and upload the files one after another.</Notice>}
        {state.ok && !file && <Notice>{state.ok}</Notice>}
        {state.error && <Notice tone="error">{state.error}</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!file || tooBig || pending}>{pending ? "Uploading…" : "Upload and import"}</Button>
          <span className="text-[13px] text-muted">The same parcel is never added twice, so files may overlap.</span>
        </div>
      </form>
      <p className="m-0 text-[13px] text-muted">
        {aiReady
          ? "AI finds the right columns. From Excel and CSV files it sees only the column names and status words, never names, phones or addresses. PDFs and photos are read by AI as a whole."
          : owner
            ? "The Claude API key is not saved yet or is paused (Settings). Excel and CSV files are read by Followy's own rules until then; PDFs and photos need the key."
            : "Excel and CSV work now. PDFs and photos need the AI reader, which isn't available right now."}
      </p>
    </Card>
  );
}

function SyncButton({ label, busy, run }: { label: string; busy: boolean; run: () => Promise<void> }) {
  const [pending, start] = useTransition();
  return <Button type="button" size="sm" variant="secondary" disabled={busy || pending} onClick={() => start(run)}>{busy || pending ? "Syncing…" : label}</Button>;
}

function Connection({ c, connect, sync, setAuto, disconnect, owner }: { c: CourierCard } & CourierCenterProps) {
  const [state, action, pending] = useActionState(connect, {});
  const [editing, setEditing] = useState(false);
  const [working, start] = useTransition();
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.ok) setEditing(false);
  }
  const on = c.connection;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[15px] font-bold">{c.name}</h3>
        <Chip style={on ? (on.lastError ? { bg: "#FFE1DC", fg: "#9A2E22" } : { bg: "#D7EFEA", fg: "#0A5F52" }) : { bg: "#F1ECE3", fg: "#334155" }}>{on ? (on.lastError ? "Needs attention" : "Connected") : "Not connected"}</Chip>
      </div>
      <p className="m-0 text-[13px] leading-relaxed text-body">{WHAT_SYNC_BRINGS[c.kind]}</p>
      {on && (
        <>
          <p className="m-0 text-[13px] text-body">
            Key {on.keyHint}{on.addedByOwner && !owner ? ", added by Followy" : ""}. {on.syncing ? "Syncing now…" : on.lastSyncAt ? <span suppressHydrationWarning>Last sync {relative(on.lastSyncAt)}.</span> : "Not synced yet."}
          </p>
          {on.lastError && <Notice tone="error">{on.lastError}</Notice>}
          {on.outdated && <Notice tone="warning">{on.outdated}</Notice>}
          {c.waiting > 0 && <Notice tone="warning">{num(c.waiting)} new {c.name} {c.waiting === 1 ? "parcel is" : "parcels are"} waiting for customer details. Upload the latest {c.name} file to add {c.waiting === 1 ? "it" : "them"}.</Notice>}
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-teal" checked={on.autoSync} disabled={working} onChange={(e) => { const next = e.target.checked; start(() => setAuto(c.kind, next)); }} />
            Sync by itself every hour
          </label>
          {c.webhookUrl && (
            <details className="text-[13px] text-body">
              <summary className="cursor-pointer font-semibold text-ink">Webhook address{c.kind === "REDX" ? " (needed for new parcels)" : " (optional, for faster updates)"}</summary>
              <p className="mt-2 mb-1.5">Paste this in the {c.name} merchant panel, where it asks for a webhook or callback URL. Keep it private.</p>
              <div className="flex gap-2">
                <Input readOnly value={c.webhookUrl} aria-label={`${c.name} webhook address`} onFocus={(e) => e.target.select()} className="text-xs" />
                <CopyButton text={c.webhookUrl} />
              </div>
            </details>
          )}
          {!c.webhookUrl && owner && <p className="m-0 text-[13px] text-muted">The webhook address is shown to the brand in its own panel.</p>}
          <div className="flex flex-wrap gap-2">
            <SyncButton label="Sync now" busy={on.syncing} run={() => sync(c.kind)} />
            <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(!editing)}>{editing ? "Close" : "Change keys"}</Button>
            <Button type="button" size="sm" variant="danger" disabled={working} onClick={() => { if (window.confirm(`Disconnect ${c.name}? Customers and parcels already in Followy stay.`)) start(() => disconnect(c.kind)); }}>Disconnect</Button>
          </div>
        </>
      )}
      {state.ok && <Notice>{state.ok}</Notice>}
      {!on && !editing && <div><Button type="button" size="sm" onClick={() => setEditing(true)}>Connect {c.name}</Button></div>}
      {editing && (
        <form onSubmit={keepInputs(action)} className="flex flex-col gap-2.5 border-t border-line pt-3">
          <input type="hidden" name="kind" value={c.kind} />
          {c.fields.map((f) => (
            <Field key={f.name} label={`${f.label}${f.optional ? " (optional)" : ""}`}>
              <Input name={f.name} type={f.secret ? "password" : "text"} autoComplete="off" required={!f.optional} />
              {f.hint && <span className="font-normal text-muted">{f.hint}</span>}
            </Field>
          ))}
          <p className="m-0 text-[13px] text-muted">{WHERE_KEYS_ARE[c.kind] ?? `Copy these from the API page of the ${c.name} merchant panel.`} They are stored encrypted and never shown again.</p>
          {state.error && <Notice tone="error">{state.error}</Notice>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>{pending ? `Checking with ${c.name}…` : "Test and save"}</Button>
            {!on && <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </form>
      )}
    </Card>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <Button type="button" size="sm" variant="secondary" onClick={() => { void navigator.clipboard.writeText(text).then(() => setDone(true)); }}>{done ? "Copied" : "Copy"}</Button>;
}

function Imports({ imports, couriers, owner }: { imports: CourierImportRow[]; couriers: CourierCard[]; owner?: boolean }) {
  if (!imports.length) return null;
  const name = (kind: string | null) => couriers.find((c) => c.kind === kind)?.name;
  return (
    <section aria-labelledby="recent" className="flex flex-col gap-3">
      <h2 id="recent" className="m-0 text-base font-bold">What came in</h2>
      {imports.map((i) => (
        <Card key={i.id} className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Chip style={TONE[i.status]}>{TONE[i.status].label}</Chip>
            <strong className="min-w-0 break-words">{i.fileName ?? `${name(i.courier) ?? "Courier"} sync`}</strong>
            <span className="text-[13px] text-muted">
              {dateTime(i.createdAt)}{i.fileName && i.byOwner && !owner ? " · uploaded by Followy" : ""}{i.fileName && i.status === "DONE" ? ` · ${num(i.rows)} rows${i.readByAi ? " · columns found by AI" : ""}` : ""}
            </span>
          </div>
          {i.status === "QUEUED" || i.status === "RUNNING" ? <p className="m-0 text-body">Reading the parcels and building the histories. You can leave this page.</p> : null}
          {i.error && <Notice tone="error">{i.error}</Notice>}
          {i.status === "DONE" && (
            <dl className="m-0 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(108px,1fr))" }}>
              <Count label="Customers" value={num(i.customersSeen)} hint={`${num(i.customersNew)} new`} />
              <Count label="New parcels" value={num(i.parcelsNew)} hint={`${num(i.parcelsUpdated)} updated`} />
              <Count label="Delivered" value={num(i.delivered)} hint={taka(i.deliveredAmount)} color="#0A5F52" />
              <Count label="Returned" value={num(i.returned)} hint={`${num(i.paidReturns)} paid return`} color="#8A5F0D" />
              <Count label="Cancelled" value={num(i.cancelled)} color="#9A2E22" />
              <Count label="On the way" value={num(i.pending)} />
            </dl>
          )}
          {i.skipped.length > 0 && (
            <details className="text-[13px] text-body">
              <summary className="cursor-pointer font-semibold text-ink">Rows to check ({num(i.skipped.reduce((n, s) => n + s.count, 0))})</summary>
              <ul className="mt-2 mb-0 flex flex-col gap-1 pl-5">
                {i.skipped.map((s) => <li key={s.reason}>{s.reason}: {num(s.count)} {s.count === 1 ? "row" : "rows"}{s.rows.length > 0 && ` (row ${s.rows.join(", ")}${s.count > s.rows.length ? "…" : ""})`}</li>)}
              </ul>
            </details>
          )}
        </Card>
      ))}
    </section>
  );
}

function Count({ label, value, hint, color }: { label: string; value: string; hint?: string; color?: string }) {
  return (
    <div className="rounded-[10px] bg-sand-2 px-3 py-2">
      <dt className="text-xs text-body">{label}</dt>
      <dd className="m-0"><span className="text-lg font-bold" style={color ? { color } : undefined}>{value}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</dd>
    </div>
  );
}
