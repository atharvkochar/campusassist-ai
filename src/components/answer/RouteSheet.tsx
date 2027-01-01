"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import type { Answer } from "@/server/modules/answer/contract";
import { Button, Field, Sheet, inputClass } from "@/components/ui/primitives";
import { CopyButton } from "@/components/kit/CopyButton";

export type Dept = { slug: string; name: string; slaHours: number };
type Sent = { id: string; publicNo: string; departmentName: string; merged?: boolean };

function slaText(h: number) {
  return h <= 24 ? `within ${h} hours` : `within ${Math.round(h / 24)} working day${h >= 48 ? "s" : ""}`;
}

/** Send the question to an office. The suggested office is pre-selected with the reason; the student can change it. */
export function RouteSheet({ open, onOpenChange, campus, answer, departments }: { open: boolean; onOpenChange: (o: boolean) => void; campus: string; answer: Answer; departments: Dept[] }) {
  const offer = answer.routeOffer;
  const [dept, setDept] = useState(offer?.departmentSlug ?? "helpdesk");
  const [question, setQuestion] = useState(answer.question);
  const [roll, setRoll] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const idem = useMemo(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now())), []);

  useEffect(() => {
    if (open) setErr(null);
  }, [open]);

  const options = useMemo(() => {
    const first = [offer?.departmentSlug, ...(offer?.alternatives ?? []).map((a) => a.slug)].filter(Boolean) as string[];
    const rest = departments.map((d) => d.slug).filter((s) => !first.includes(s));
    return [...first, ...rest].map((s) => departments.find((d) => d.slug === s)).filter(Boolean) as Dept[];
  }, [offer, departments]);
  const chosen = departments.find((d) => d.slug === dept);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) return setErr("Please tick the box so we can share your question with the office.");
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/v1/t/${campus}/cases`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": idem },
        body: JSON.stringify({ answerId: answer.answerId, question: question.trim(), departmentSlug: dept, rollNo: roll.trim() || undefined, consent: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.user_message ?? "Couldn't send your question. Please try again.");
      setSent(body);
      try {
        const k = `cases:${campus}`;
        const list: string[] = JSON.parse(localStorage.getItem(k) ?? "[]");
        localStorage.setItem(k, JSON.stringify([body.id, ...list.filter((x) => x !== body.id)].slice(0, 20)));
      } catch {}
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={sent ? "Sent to the office" : `Send this to the ${chosen?.name ?? "office"}`} description={sent ? undefined : "They'll see your question and the notices CampusAssist found, so you don't have to explain twice."}>
      {sent ? (
        <div className="space-y-4">
          <span className="ca-pulse ca-ring grid size-12 place-items-center rounded-full bg-ok-soft text-ok">
            <CircleCheck className="size-6" aria-hidden />
          </span>
          <p className="text-[15.5px]" role="status">
            <span>
              {sent.merged ? "You'd already asked this, so we added it to your open case" : `Sent to the ${sent.departmentName}`}. Your case number is <strong className="tabular rounded bg-marker-soft px-1 text-marker-ink">{sent.publicNo}</strong>.
            </span>
          </p>
          <CopyButton text={sent.publicNo} label="Copy case number" className="-ml-2" />
          <p className="text-sm text-ink-2">They usually reply {slaText(chosen?.slaHours ?? 48)}. The reply will appear on the case page.</p>
          <div className="flex gap-2">
            <Link href={`/${campus}/cases/${sent.id}`} className="ca-press inline-flex min-h-11 items-center rounded-lg bg-accent px-4 font-medium text-accent-ink hover:bg-accent-strong">
              Track this case
            </Link>
            <Button onClick={() => onOpenChange(false)}>Back to answers</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Office" hint={offer?.reason ? `Suggested because: ${offer.reason}` : undefined}>
            <select className={inputClass} value={dept} onChange={(e) => setDept(e.target.value)}>
              {options.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                  {d.slug === offer?.departmentSlug ? " (suggested)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Your question" hint="Edit it if you want to add detail.">
            <textarea className={`${inputClass} min-h-24`} value={question} maxLength={1000} onChange={(e) => setQuestion(e.target.value)} required minLength={2} />
          </Field>
          <Field label="Roll number (optional)" hint="Only the office sees it. It is never sent to the AI.">
            <input className={inputClass} value={roll} onChange={(e) => setRoll(e.target.value)} maxLength={20} autoComplete="off" inputMode="text" />
          </Field>
          <label className="flex items-start gap-2.5 text-[14px]">
            <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>Share my question and this answer with the {chosen?.name ?? "office"} so they can reply.</span>
          </label>
          {err ? (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {err}
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary" disabled={busy || question.trim().length < 2} aria-busy={busy} className="relative min-w-40 overflow-hidden disabled:opacity-100">
              {/* the button becomes its own progress bar while sending */}
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 bg-white/25"
                style={{ width: busy ? "92%" : "0%", transition: busy ? "width 2.6s cubic-bezier(0.1, 0.7, 0.3, 1)" : "none" }}
              />
              <span className="relative">{busy ? "Sending…" : "Send to office"}</span>
            </Button>
            <span className="text-[13px] text-ink-3">Usually replies {slaText(chosen?.slaHours ?? 48)}</span>
          </div>
        </form>
      )}
    </Sheet>
  );
}
