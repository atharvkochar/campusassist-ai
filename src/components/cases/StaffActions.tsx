"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Eye, Forward, Play, Send } from "lucide-react";
import { Button, Field, inputClass } from "@/components/ui/primitives";
import type { CaseStatus } from "./format";

type Props = {
  campus: string;
  caseId: string;
  status: CaseStatus;
  hasRoll: boolean;
  reply: string | null;
  offices: { slug: string; name: string }[];
};

/** Reply, reassign (reason required), resolve. Every action goes through the staff API (RLS + FSM + audit). */
export function StaffActions({ campus, caseId, status, hasRoll, reply, offices }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [showReassign, setShowReassign] = useState(false);
  const [roll, setRoll] = useState<string | null>(null);

  async function act(action: string, body?: unknown): Promise<Record<string, unknown> | null> {
    setError(null);
    const r = await fetch(`/api/v1/t/${campus}/staff/cases/${caseId}/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError((j as { user_message?: string }).user_message ?? "That didn't work. Please try again.");
      return null;
    }
    return j as Record<string, unknown>;
  }
  const run = (action: string, body?: unknown, after?: () => void) =>
    startTransition(async () => {
      if (await act(action, body)) {
        after?.();
        router.refresh();
      }
    });

  const open = status !== "resolved";
  const canReply = ["delivered", "dead_letter", "in_progress", "replied"].includes(status);

  return (
    <div className="space-y-4">
      {hasRoll ? (
        <p className="text-sm text-ink-2">
          Roll number:{" "}
          {roll ? (
            <span className="font-medium text-ink tabular">{roll}</span>
          ) : (
            <button
              type="button"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-accent underline-offset-2 hover:underline"
              onClick={() => startTransition(async () => setRoll(((await act("reveal"))?.rollNo as string | null) ?? null))}
            >
              <Eye className="size-4" aria-hidden /> Show (logged)
            </button>
          )}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {canReply ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length < 2) return setError("Write a reply first.");
            run("reply", { text }, () => setText(""));
          }}
        >
          <Field label={reply ? "Send another reply" : "Reply to the student"} hint="The student sees this on their case page. Write it yourself; nothing is sent automatically.">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={4000} className={inputClass} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={pending}>
              <Send className="size-4" aria-hidden /> Send reply
            </Button>
            {status === "delivered" || status === "dead_letter" ? (
              <Button type="button" disabled={pending} onClick={() => run("start")}>
                <Play className="size-4" aria-hidden /> Mark in progress
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}

      {open ? (
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button type="button" disabled={pending} onClick={() => setShowReassign((s) => !s)} aria-expanded={showReassign}>
            <Forward className="size-4" aria-hidden /> Reassign
          </Button>
          {canReply ? (
            <Button type="button" disabled={pending} onClick={() => run("resolve")}>
              <CheckCheck className="size-4" aria-hidden /> Mark resolved
            </Button>
          ) : null}
        </div>
      ) : null}

      {open && showReassign ? (
        <form
          className="space-y-3 rounded-xl border border-line bg-sunk p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!to) return setError("Pick an office.");
            if (reason.trim().length < 3) return setError("Say why this belongs to another office.");
            run("reassign", { departmentSlug: to, reason }, () => {
              setShowReassign(false);
              setReason("");
              setTo("");
            });
          }}
        >
          <Field label="Move to">
            <select value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} required>
              <option value="">Choose an office</option>
              {offices.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reason (required)" hint="Helps us measure and fix misrouting.">
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className={inputClass} required />
          </Field>
          <Button type="submit" variant="primary" disabled={pending}>
            Reassign case
          </Button>
        </form>
      ) : null}
    </div>
  );
}
