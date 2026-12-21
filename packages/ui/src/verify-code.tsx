"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Button, Field, Input } from "./primitives.tsx";

type Props = {
  email: string;
  /** Returns an error message, or null when the email is confirmed. */
  confirm: (email: string, code: string) => Promise<string | null>;
  /** Sends a new code. Returns an error message, or null when sent. */
  resend: (email: string) => Promise<string | null>;
  /** Shown after the code is accepted. */
  done: ReactNode;
};

/** "Enter the 6-digit code we emailed you", used after signing up. */
export function VerifyCodeForm({ email, confirm, resend, done }: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [pending, start] = useTransition();

  if (verified) return <>{done}</>;

  return (
    <form
      className="flex flex-col gap-3 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        setNote(null);
        start(async () => {
          const err = await confirm(email, code);
          setError(err);
          if (!err) setVerified(true);
        });
      }}
    >
      <Field label="6-digit code">
        <Input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="text-center text-xl font-bold tracking-[0.4em]"
          required
        />
      </Field>
      {error && <p role="alert" className="m-0 text-sm font-medium text-coral-text">{error}</p>}
      {note && <p role="status" className="m-0 text-sm font-medium text-teal-dark">{note}</p>}
      <Button disabled={pending}>{pending ? "Checking…" : "Confirm email"}</Button>
      <button
        type="button"
        disabled={pending}
        className="link-button cursor-pointer self-center border-0 bg-transparent p-0 text-sm font-semibold text-teal-dark underline"
        onClick={() =>
          start(async () => {
            const err = await resend(email);
            setError(err);
            setNote(err ? null : "A new code is on its way. Check your inbox and spam folder.");
          })
        }
      >
        Send a new code
      </button>
    </form>
  );
}
