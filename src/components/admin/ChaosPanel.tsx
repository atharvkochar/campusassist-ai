"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { HATCH } from "./ui";
import { HoldButton } from "@/components/kit/HoldButton";

type Flag = { key: string; expiresAt: string };
type Label = { key: string; label: string; effect: string };

async function post(campus: string, body: object) {
  const res = await fetch(`/api/v1/t/${campus}/admin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.user_message ?? "That didn't work. Please try again.");
  return json;
}

const left = (iso: string, nowMs: number) => {
  const s = Math.max(0, Math.round((Date.parse(iso) - nowMs) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Chaos switches for this browser session. Optimistic: the switch flips at once and rolls back if the server says no.
 * Flags expire server-side after 10 minutes; the countdown here is only a display of that.
 */
export function ChaosPanel({ campus, campusName, isDemo, labels, initial, canResetDemo }: { campus: string; campusName: string; isDemo: boolean; labels: Label[]; initial: Flag[]; canResetDemo: boolean }) {
  const [flags, setFlags] = useState<Flag[]>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const active = flags.filter((f) => Date.parse(f.expiresAt) > nowMs);

  async function toggle(key: string, on: boolean) {
    const prev = flags;
    setFlags(on ? [...flags.filter((f) => f.key !== key), { key, expiresAt: new Date(nowMs + 10 * 60_000).toISOString() }] : flags.filter((f) => f.key !== key));
    setBusy(key);
    setMsg(null);
    try {
      const r = await post(campus, { op: "chaos", key, on });
      setFlags(r.flags);
    } catch (e) {
      setFlags(prev);
      setMsg({ tone: "danger", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function resetAll() {
    setBusy("reset");
    try {
      const r = await post(campus, { op: "chaos_reset" });
      setFlags(r.flags);
      setMsg({ tone: "ok", text: "All simulations are off." });
    } catch (e) {
      setMsg({ tone: "danger", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function resetDemo() {
    setBusy("demo");
    try {
      const r = await post(campus, { op: "reset" });
      setFlags([]);
      setMsg({ tone: "ok", text: `Demo reset: ${r.versionsRemoved} uploaded version${r.versionsRemoved === 1 ? "" : "s"} removed, ${r.versionsReopened} seeded notice${r.versionsReopened === 1 ? "" : "s"} restored, cached answers and your simulations cleared.` });
    } catch (e) {
      setMsg({ tone: "danger", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  if (!isDemo)
    return (
      <p className="rounded-xl border border-line bg-surface p-5 text-ink-2">
        {campusName} is read-only, so simulations are off here. Switch to the demo campus to try them.
      </p>
    );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-surface p-4">
        <p className="text-[15px]">
          Each switch changes only what <strong>this browser</strong> sees on {campusName}, and turns itself off after 10 minutes. Other visitors are not affected.
        </p>
        <p className="mt-1 text-sm text-ink-2">
          Open the <Link href={`/${campus}/ask`} className="text-accent underline underline-offset-2">student chat</Link> in this browser to see the effect.
        </p>
      </div>

      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {labels.map((l) => {
          const f = active.find((x) => x.key === l.key);
          const on = !!f;
          return (
            <li key={l.key} className="flex items-start gap-3 px-4 py-3" style={on ? HATCH : undefined}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={l.label}
                disabled={busy !== null}
                onClick={() => toggle(l.key, !on)}
                className="ca-switch -my-2 -ml-1 grid h-11 w-14 shrink-0 cursor-pointer place-items-center rounded-lg disabled:opacity-60"
              >
                <span className={clsx("inline-flex h-7 w-12 items-center rounded-full border transition-colors", on ? "border-warn bg-warn" : "border-line-2 bg-sunk")}>
                  <span className={clsx("ca-knob inline-block size-5 rounded-full bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.25)]", on ? "translate-x-6 origin-right" : "translate-x-1 origin-left")} />
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{l.label}</span>
                  {on ? <span className="text-xs tabular text-warn">Simulated · turns off in {left(f.expiresAt, nowMs)}</span> : null}
                </div>
                <p className="text-sm text-ink-2">{l.effect}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={resetAll} disabled={busy !== null || !active.length}>
          <RotateCcw className="size-4" aria-hidden /> Turn everything off
        </Button>
        {canResetDemo ? (
          <HoldButton onConfirm={resetDemo} disabled={busy !== null}>
            Hold to reset demo campus
          </HoldButton>
        ) : null}
        <span className="text-sm text-ink-3">{active.length ? `${active.length} simulation${active.length > 1 ? "s" : ""} on` : "No simulations on"} · every change is written to the audit log</span>
      </div>
      {canResetDemo ? <p className="text-[13px] text-ink-3">Resetting removes uploaded documents, restores the seeded notices and clears cached answers. The audit log is kept.</p> : null}
      {msg ? (
        <p role="status" className={clsx("rounded-lg px-3 py-2 text-sm", msg.tone === "ok" ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger")}>
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
