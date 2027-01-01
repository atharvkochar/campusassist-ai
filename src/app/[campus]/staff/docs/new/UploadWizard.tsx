"use client";
import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Check, FileUp, ClipboardPaste, AlertTriangle } from "lucide-react";
import { Button, Field, inputClass } from "@/components/ui/primitives";
import { formatIst } from "@/server/platform/clock";

type Doc = { id: string; title: string; version: number; effectiveFrom: string | null; office: string; pending: boolean };
type Result = { documentId: string; versionId: string; version: number; title: string; chunks: number; embedded: number; warnings: { kind: string; message: string }[] };

const MAX = 10 * 1024 * 1024;
const OK_EXT = /\.(pdf|md|markdown|txt)$/i;

/** Three steps: source (file or pasted text) → details (dates, owner, what it replaces) → processing result. */
export function UploadWizard({ campus, departments, defaultDepartment, docs, today, defaultReview, preselect }: {
  campus: string;
  departments: { slug: string; name: string }[];
  defaultDepartment: string;
  docs: Doc[];
  today: string;
  defaultReview: string;
  preselect: string;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<"file" | "paste">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [supersedes, setSupersedes] = useState(preselect);
  const [title, setTitle] = useState(docs.find((d) => d.id === preselect)?.title ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  function pickFile(f: File | null) {
    setErr(null);
    if (!f) return setFile(null);
    if (!OK_EXT.test(f.name)) return setErr("Upload a PDF, Markdown (.md) or text (.txt) file.");
    if (f.size > MAX) return setErr("Max 10 MB. Upload a smaller file, or paste the text.");
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  }

  function next() {
    if (mode === "file" && !file) return setErr("Choose a file first.");
    if (mode === "paste" && text.trim().length < 40) return setErr("Paste the full notice text (at least a few sentences).");
    setErr(null);
    setStep(2);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const from = String(fd.get("effectiveFrom") ?? "");
    const review = String(fd.get("reviewDue") ?? "");
    const to = String(fd.get("effectiveTo") ?? "");
    if (review && from && review < from) return setErr("Review date must be after the effective date.");
    if (to && from && to < from) return setErr("The end date must be on or after the effective date.");
    if (mode === "file" && file) fd.set("file", file);
    else fd.set("text", text);
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/v1/t/${campus}/docs`, { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.user_message ?? "Upload failed. Please try again.");
      setResult(json);
      setStep(3);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const replacing = docs.find((d) => d.id === supersedes);

  return (
    <div className="space-y-4">
      <ol className="flex gap-2 text-sm" aria-label="Steps">
        {["Source", "Details", "Processing"].map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? "step" : undefined} className={clsx("flex items-center gap-1.5 rounded-full px-3 py-1", step === i + 1 ? "bg-accent-soft font-medium text-accent" : step > i + 1 ? "text-ok" : "text-ink-3")}>
            {step > i + 1 ? <Check className="size-4" aria-hidden /> : <span className="tabular">{i + 1}</span>} {s}
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Source">
            {(["file", "paste"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={clsx("flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-[15px]", mode === m ? "border-accent bg-accent-soft font-medium text-accent" : "border-line-2 text-ink-2")}
              >
                {m === "file" ? <FileUp className="size-4" aria-hidden /> : <ClipboardPaste className="size-4" aria-hidden />}
                {m === "file" ? "Upload a file" : "Paste text"}
              </button>
            ))}
          </div>
          {mode === "file" ? (
            <Field label="File" hint="PDF, Markdown or plain text, up to 10 MB. Scanned PDFs without a text layer can't be read yet.">
              <input type="file" accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} className={inputClass} />
            </Field>
          ) : (
            <Field label="Notice text" hint="Markdown headings (## Last date) become the passage titles students see.">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} className={inputClass} placeholder={"# Hostel Fee Circular\n\n## Last date\n\nThe last date to pay is …"} />
            </Field>
          )}
          {err ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p> : null}
          <div className="flex justify-end">
            <Button variant="primary" onClick={next}>
              Next: details
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <Field label="Replaces" hint="Pick the document this is a new version of. The old version stops applying the day before this one starts.">
            <select name="supersedes" value={supersedes} onChange={(e) => { setSupersedes(e.target.value); const d = docs.find((x) => x.id === e.target.value); if (d) setTitle(d.title); }} className={inputClass}>
              <option value="">Nothing, this is a new document</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id} disabled={d.pending}>
                  {d.title} (v{d.version}{d.pending ? ", draft already waiting" : ""})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title">
            <input name="title" required value={title} onChange={(e) => setTitle(e.target.value)} readOnly={!!replacing} className={inputClass} />
          </Field>
          {!replacing ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Owner office">
                <select name="department" defaultValue={defaultDepartment} className={inputClass}>
                  {departments.map((d) => (
                    <option key={d.slug} value={d.slug}>{d.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Who can see it">
                <select name="visibility" defaultValue="public" className={inputClass}>
                  <option value="public">Students and staff</option>
                  <option value="staff">Staff only</option>
                </select>
              </Field>
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Effective from" hint={replacing?.effectiveFrom ? `After ${formatIst(replacing.effectiveFrom)}` : undefined}>
              <input type="date" name="effectiveFrom" required defaultValue={today} className={inputClass} />
            </Field>
            <Field label="Ends on" hint="Optional">
              <input type="date" name="effectiveTo" className={inputClass} />
            </Field>
            <Field label="Review by">
              <input type="date" name="reviewDue" required defaultValue={defaultReview} className={inputClass} />
            </Field>
          </div>
          {err ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p> : null}
          <div className="flex flex-wrap justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(1)} disabled={busy}>Back</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? "Reading and indexing…" : "Upload as draft"}</Button>
          </div>
        </form>
      ) : null}

      {step === 3 && result ? (
        <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <ul className="space-y-2">
            {[
              "Uploaded",
              "Text extracted",
              `Split into ${result.chunks} passage${result.chunks === 1 ? "" : "s"}`,
              result.embedded ? "Indexed for keyword and meaning search" : "Indexed for keyword search (meaning search was unavailable)",
            ].map((s) => (
              <li key={s} className="flex items-center gap-2">
                <Check className="size-4 text-ok" aria-hidden /> {s}
              </li>
            ))}
            <li className="flex items-center gap-2 font-medium text-info">
              <span className="inline-block size-4 rounded-full border-2 border-info" aria-hidden /> Waiting for approval by a campus admin (not you)
            </li>
          </ul>
          {result.warnings.length ? (
            <div className="rounded-lg border border-warn-line bg-warn-soft p-3 text-sm text-warn">
              <p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="size-4" aria-hidden /> The approver will see these warnings</p>
              <ul className="mt-1 list-disc pl-5">
                {result.warnings.map((w) => <li key={w.kind}>{w.message}</li>)}
              </ul>
            </div>
          ) : null}
          <p className="text-sm text-ink-2">
            {result.title} v{result.version} is saved as a draft. Students keep seeing the current version until it is approved.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${campus}/staff/docs/${result.versionId}`} className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-[15px] font-medium text-accent-ink hover:brightness-110">Open the draft</Link>
            <Link href={`/${campus}/staff/docs`} className="inline-flex min-h-11 items-center rounded-lg border border-line-2 px-4 text-[15px] hover:bg-sunk">All documents</Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
