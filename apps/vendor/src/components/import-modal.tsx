"use client";
/**
 * Bulk import popup (Customers → Bulk import). Choosing or dropping a CSV
 * file uploads it straight away; the result shows new, merged and skipped rows.
 */
import { useRef, useState, useTransition } from "react";
import { Button, Modal, Notice, cn, num } from "@followy/ui";
import { importCsv } from "@/app/(panel)/customers/actions";

type Report = Extract<Awaited<ReturnType<typeof importCsv>>, { ok: true }>["report"];

const MAX_BYTES = 2 * 1024 * 1024;

export function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();

  function upload(file: File | undefined) {
    if (!file || pending) return;
    setError(null);
    setReport(null);
    setFileName(file.name);
    if (!/\.(csv|txt)$/i.test(file.name) && file.type !== "text/csv") return setError("Choose a .csv file. In Excel or Google Sheets use File → Save as / Download → CSV.");
    if (file.size > MAX_BYTES) return setError("The file is too big. Keep it under 2 MB (about 5,000 customers).");
    start(async () => {
      const r = await importCsv(await file.text());
      if (r.ok) setReport(r.report);
      else setError(r.error);
    });
    if (input.current) input.current.value = "";
  }

  function finish() {
    if (report && (report.created || report.merged)) onDone(`Import done: ${num(report.created)} new, ${num(report.merged)} merged${report.skipped ? `, ${num(report.skipped)} skipped` : ""}.`);
    else onClose();
  }

  const issues = report ? [...report.errors.map((e) => ({ ...e, bad: true })), ...report.warnings.map((w) => ({ ...w, bad: false }))].sort((a, b) => a.line - b.line) : [];

  return (
    <Modal title="Bulk import customers" subtitle="Upload a CSV file to add many customers at once." onClose={finish} width={600}>
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center",
          over ? "border-teal bg-teal-mist" : "border-field bg-sand hover:border-teal",
          pending && "cursor-wait opacity-70",
        )}
      >
        <svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#0E7C6B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></svg>
        <span className="text-[15px] font-bold text-ink">{pending ? `Importing ${fileName}…` : "Choose a CSV file or drop it here"}</span>
        <span className="text-[13px] text-body">{pending ? "This takes a few seconds for big files." : "It uploads and imports right away."}</span>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" disabled={pending} onChange={(e) => upload(e.target.files?.[0])} />
      </label>

      <p className="m-0 text-[13px] text-body">
        Not sure about the format?{" "}
        <a href="/import/sample" download className="font-semibold text-teal underline underline-offset-2">Download the sample CSV</a>{" "}
        with two demo customers, replace them with yours and upload it here.
      </p>
      <details className="text-[13px] text-body">
        <summary className="cursor-pointer font-semibold text-ink">Format rules</summary>
        <ul className="mb-0 mt-2 flex flex-col gap-1 pl-5">
          <li>First row: column names <b>Name, Phone, Email, Division, District, Address, Priority Level</b>. Extra columns are ignored, so your Followy export works too.</li>
          <li>Each customer needs a phone or an email. Phone numbers are Bangladesh mobiles like 01711-234567.</li>
          <li>A phone or email you already have is not added twice: it merges into that customer and only fills in empty details.</li>
          <li>Division is one of the 8 divisions. Priority Level must match a level in Settings; empty means your default level.</li>
          <li>Up to 5,000 customers per file. Save from Excel as “CSV UTF-8” so Bangla names stay readable.</li>
        </ul>
      </details>

      {error && <Notice tone="error">{error}</Notice>}

      {report && (
        <div className="flex flex-col gap-3" aria-live="polite">
          <div className="grid grid-cols-3 gap-2.5">
            <Stat label="New customers" value={report.created} color="#0E7C6B" />
            <Stat label="Merged into existing" value={report.merged} color="#13212E" />
            <Stat label="Skipped" value={report.skipped} color={report.skipped ? "#B42318" : "#94A3B8"} />
          </div>
          {issues.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-[10px] border border-line">
              <table className="w-full border-collapse text-[13px]">
                <thead className="sticky top-0 bg-sand-2 text-left">
                  <tr><th className="px-3 py-2 font-semibold">Row</th><th className="px-3 py-2 font-semibold">What happened</th></tr>
                </thead>
                <tbody>
                  {issues.map((i, n) => (
                    <tr key={n} className="border-t border-line">
                      <td className="whitespace-nowrap px-3 py-2 align-top font-semibold">{i.line}</td>
                      <td className={cn("px-3 py-2", i.bad ? "text-[#B42318]" : "text-amber-text")}>{i.bad ? "Skipped: " : "Imported, but: "}{i.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {report.skipped > 0 && <p className="m-0 text-[13px] text-body">Fix the skipped rows in your file and upload it again. Customers already imported won&apos;t be duplicated.</p>}
        </div>
      )}

      <div className="flex justify-end gap-2.5">
        <Button type="button" onClick={finish} disabled={pending} variant={report ? "primary" : "secondary"}>{report ? "Done" : "Cancel"}</Button>
      </div>
    </Modal>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-[10px] border border-line bg-white p-3">
      <div className="text-2xl font-bold" style={{ color }}>{num(value)}</div>
      <div className="text-xs font-semibold text-body">{label}</div>
    </div>
  );
}
