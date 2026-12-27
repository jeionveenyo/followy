"use client";
import { useActionState } from "react";
import { Button, Card, CardTitle, Field, Input, Notice, Select, keepInputs, num } from "@followy/ui";
import type { FormState } from "@/app/(console)/settings/actions";
import { disconnectAi, saveAiKey } from "@/app/(console)/settings/ai-actions";

export type AiStatus = {
  model: string; models: Array<{ id: string; label: string }>;
  /** Null when no key is saved. */
  usage: { spentUsd: number; historiesWritten: number; filesRead: number; lastError: string | null } | null;
};

/** Settings → AI: the Claude API key for reading courier files and writing histories. */
export function AiSettingsCard({ a }: { a: AiStatus }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAiKey, {});
  return (
    <Card id="ai" className="flex flex-col gap-3">
      <CardTitle>AI (Claude API)</CardTitle>
      <p className="m-0 text-body">
        Claude reads the courier files brands upload and writes each customer&apos;s first history. Totals are always counted by Followy. If the credit runs out, everything else keeps working and waiting histories are written once there is credit again.
        {!a.usage && <> <strong className="text-coral-text">Not connected yet: Followy uses its own rules and calculated texts.</strong></>}
      </p>
      {a.usage && (
        <p className="m-0 text-body">
          So far: <strong className="text-ink">{num(a.usage.historiesWritten)}</strong> histories written, <strong className="text-ink">{num(a.usage.filesRead)}</strong> files read, about <strong className="text-ink">${a.usage.spentUsd.toFixed(2)}</strong> spent. The Claude Console shows the exact amount.
        </p>
      )}
      {a.usage?.lastError && <Notice tone="error">Last problem: {a.usage.lastError}</Notice>}
      <form onSubmit={keepInputs(action)} className="grid gap-3 sm:grid-cols-2">
        <Field label={a.usage ? "API key (saved; paste only to change it)" : "API key"}><Input name="apiKey" type="password" autoComplete="off" placeholder={a.usage ? "••••••••" : "sk-ant-…"} /></Field>
        <Field label="Model"><Select name="model" defaultValue={a.model}>{a.models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select></Field>
        <p className="m-0 text-sm text-muted sm:col-span-2">
          Create the key at <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer" className="font-semibold text-teal underline">platform.claude.com</a> and add credit under Billing there. The key is stored encrypted and never shown again.
        </p>
        {state.ok && <Notice className="sm:col-span-2">{state.ok}</Notice>}
        {state.error && <Notice tone="error" className="sm:col-span-2">{state.error}</Notice>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>{pending ? "Checking with Claude…" : a.usage ? "Save and test" : "Connect and test"}</Button>
          {a.usage && <Button type="button" variant="secondary" onClick={() => disconnectAi()}>Disconnect</Button>}
        </div>
      </form>
    </Card>
  );
}
