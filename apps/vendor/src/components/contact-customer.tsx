"use client";
/**
 * Call, WhatsApp, SMS and email buttons on the customer page.
 * The first three open another app, which can't tell Followy what happened. The
 * press goes on the timeline at once, and a popup here asks how it went.
 */
import { useEffect, useState, useTransition } from "react";
import { Mail, MessageSquareText, Phone } from "lucide-react";
import { contactLinks } from "@followy/core/contact-links";
import { Button, Field, Input, Modal, Notice, Textarea, buttonClass } from "@followy/ui";
import { emailCustomer, logContact, startContact } from "@/app/(panel)/customers/[id]/actions";

type Customer = { id: string; name: string; phone: string | null; email: string | null };
type App = "CALL" | "WHATSAPP" | "SMS";

const ASK: Record<App, { title: string; opened: string; note: string; no: string; answers: Array<{ result: string; label: string; saved: string }> }> = {
  CALL: {
    title: "How did the call go?", opened: "Your phone app is opening with", note: "What did the customer say? (optional)", no: "I didn't call",
    answers: [{ result: "CALL_NO_ANSWER", label: "No answer", saved: "No answer saved. Followy will remind you to try again." }, { result: "CALL_TALKED", label: "Yes, we talked", saved: "Call saved to the timeline." }],
  },
  WHATSAPP: {
    title: "Did you send the WhatsApp message?", opened: "WhatsApp is opening the chat with", note: "What did you write? (optional)", no: "Not sent",
    answers: [{ result: "WHATSAPP_SENT", label: "Yes, sent", saved: "WhatsApp message saved to the timeline." }],
  },
  SMS: {
    title: "Did you send the SMS?", opened: "Your SMS app is opening with", note: "What did you write? (optional)", no: "Not sent",
    answers: [{ result: "SMS_SENT", label: "Yes, sent", saved: "SMS saved to the timeline." }],
  },
};

export function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
  );
}

export function ContactButtons({ customer, emailReady, onSaved, onError }: { customer: Customer; emailReady: boolean; onSaved: (message: string) => void; onError: (message: string) => void }) {
  const [asking, setAskingState] = useState<App | null>(null);
  const [emailing, setEmailing] = useState(false);
  const links = contactLinks(customer.phone);
  const storageKey = `followy-contact-${customer.id}`;

  // Phones may reload this page while the agent is in WhatsApp, so remember the question.
  function setAsking(app: App | null) {
    setAskingState(app);
    try {
      if (app) sessionStorage.setItem(storageKey, app);
      else sessionStorage.removeItem(storageKey);
    } catch { /* private mode: the popup still works until a reload */ }
  }
  function press(app: App) {
    setAsking(app);
    startContact(customer.id, app).then(
      (r) => { if (!r.ok) onError(r.error); },
      () => onError("This press could not be saved to the timeline. Check your internet connection."),
    );
  }
  useEffect(() => {
    const restore = setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(storageKey);
        if (saved && Object.hasOwn(ASK, saved)) setAskingState(saved as App);
      } catch { /* nothing to restore */ }
    }, 0);
    return () => clearTimeout(restore);
  }, [storageKey]);

  if (!links && !customer.email) return <p className="m-0 text-[13px] text-muted">Add a mobile number or email to call or message this customer.</p>;
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Contact the customer">
        {links && (
          <>
            <a href={links.CALL} onClick={() => press("CALL")} className={buttonClass()}><Phone aria-hidden="true" size={18} />Call</a>
            <a href={links.WHATSAPP} target="_blank" rel="noopener noreferrer" onClick={() => press("WHATSAPP")} className={buttonClass("soft")}><WhatsAppIcon />Send WhatsApp message</a>
            <a href={links.SMS} onClick={() => press("SMS")} className={buttonClass("secondary")}><MessageSquareText aria-hidden="true" size={18} />Send SMS</a>
          </>
        )}
        {customer.email && <button type="button" onClick={() => setEmailing(true)} className={buttonClass("secondary")}><Mail aria-hidden="true" size={18} />Send email</button>}
      </div>
      {asking && links && <Confirm key={asking} app={asking} href={links[asking]} customer={customer} onClose={() => setAsking(null)} onSaved={(m) => { setAsking(null); onSaved(m); }} />}
      {emailing && customer.email && <EmailModal customer={customer} ready={emailReady} onClose={() => setEmailing(false)} onSaved={(m) => { setEmailing(false); onSaved(m); }} />}
    </>
  );
}

function Confirm({ app, href, customer, onClose, onSaved }: { app: App; href: string; customer: Customer; onClose: () => void; onSaved: (message: string) => void }) {
  const ask = ASK[app];
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title={ask.title} subtitle={<>{ask.opened} {customer.name} ({customer.phone}). <a href={href} {...(app === "WHATSAPP" ? { target: "_blank", rel: "noopener noreferrer" } : {})}>Open again</a></>} onClose={onClose} width={480}>
      {app !== "WHATSAPP" && <p className="m-0 text-[13px] text-muted">Nothing opened? This works best on a mobile phone.</p>}
      <Field label={ask.note}><Textarea rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap justify-end gap-2.5">
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>{ask.no}</Button>
        {ask.answers.map((a, i) => (
          <Button key={a.result} type="button" variant={i === ask.answers.length - 1 ? "primary" : "secondary"} disabled={pending} onClick={() => start(async () => {
            const r = await logContact(customer.id, a.result, note);
            if (r.ok) onSaved(a.saved); else setError(r.error);
          })}>{a.label}</Button>
        ))}
      </div>
    </Modal>
  );
}

function EmailModal({ customer, ready, onClose, onSaved }: { customer: Customer; ready: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title="Send email" subtitle={`To ${customer.name} (${customer.email}). It carries your brand's name, and replies come to your brand's email.`} onClose={onClose}>
      {!ready && <Notice tone="warning">Email sending isn&apos;t connected in Followy yet, so emails can&apos;t go out right now.</Notice>}
      <Field label="Subject"><Input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} /></Field>
      <Field label="Message"><Textarea rows={7} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={pending || !ready} onClick={() => start(async () => {
          setError(null);
          const r = await emailCustomer(customer.id, subject, message);
          if (r.ok) onSaved("Email sent and saved to the timeline."); else setError(r.error);
        })}>{pending ? "Sending…" : "Send email"}</Button>
      </div>
    </Modal>
  );
}
