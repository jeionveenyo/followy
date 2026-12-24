"use client";
import { useActionState } from "react";
import { Button, Card, CardTitle, Field, Input, Notice, keepInputs } from "@followy/ui";
import type { FormState } from "@/app/(console)/settings/actions";
import { disconnectMeta, saveMetaConnection } from "@/app/(console)/settings/meta-actions";

export type MetaStatus = {
  datasetId: string; connected: boolean; leads: number; qualified: number; customers: number; disqualified: number; waiting: number; lastError: string | null;
};

/** Settings → Meta ads: tells Meta which website signups became good leads. */
export function MetaSettings({ m }: { m: MetaStatus }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveMetaConnection, {});
  return (
    <Card id="meta" className="flex flex-col gap-3">
      <CardTitle>Meta ads lead quality</CardTitle>
      <p className="m-0 text-body">
        Each website signup is reported to Meta as a lead. <strong className="text-ink">Approving a brand reports it as a qualified lead</strong>, and its first paid invoice reports it as a customer. Declining a sign-up, or deleting one you never approved, reports it as disqualified. Approve only real, suitable brands: Meta looks for more people like them.
        {!m.connected && <> <strong className="text-coral-text">Not connected yet: nothing is sent.</strong></>}
      </p>
      {m.connected && (
        <p className="m-0 text-body">
          Sent so far: <strong className="text-ink">{m.leads}</strong> leads, <strong className="text-ink">{m.qualified}</strong> qualified, <strong className="text-ink">{m.customers}</strong> customers, <strong className="text-ink">{m.disqualified}</strong> disqualified (deleted brands are not counted).{m.waiting > 0 && <> {m.waiting === 1 ? "1 event is" : `${m.waiting} events are`} waiting for the next hourly retry.</>}
        </p>
      )}
      {m.lastError && <Notice tone="error">Last problem from Meta: {m.lastError}</Notice>}
      <form onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-2">
        <Field label="Dataset (pixel) ID"><Input name="datasetId" inputMode="numeric" defaultValue={m.datasetId} required /></Field>
        <Field label={m.connected ? "Access token (saved; paste only to change it)" : "Access token"}><Input name="accessToken" type="password" autoComplete="off" placeholder={m.connected ? "••••••••" : ""} /></Field>
        <p className="m-0 text-sm text-muted sm:col-span-2">Get the token in Meta Events Manager: open the dataset, then Settings, Conversions API, Generate access token.</p>
        {state.ok && <Notice className="sm:col-span-2">{state.ok}</Notice>}
        {state.error && <Notice tone="error" className="sm:col-span-2">{state.error}</Notice>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>{pending ? "Checking with Meta…" : m.connected ? "Save and test" : "Connect and test"}</Button>
          {m.connected && <Button type="button" variant="secondary" onClick={() => disconnectMeta()}>Disconnect</Button>}
        </div>
      </form>
    </Card>
  );
}
