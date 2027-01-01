"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import type { Health } from "@/server/modules/admin/service";
import { Badge, Card, HATCH, Simulated } from "./ui";

const MODE_LABEL: Record<string, string> = { ai: "AI-written, verified", cache: "Cached", extractive: "Exact passages", template: "Rule / routing", contacts: "Contacts only" };
const MODE_FILL: Record<string, string> = { ai: "var(--accent)", cache: "var(--info)", extractive: "var(--warn)", template: "var(--ink-3)", contacts: "var(--danger)" };
const ms = (x: number | null) => (x == null ? "–" : x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${x} ms`);
const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);

function State({ state }: { state: string }) {
  if (state === "open") return <Badge tone="danger">Breaker open</Badge>;
  if (state === "half_open") return <Badge tone="warn">Trying again</Badge>;
  return <Badge tone="ok">Operational</Badge>;
}

/** Health cards + answer-mode bar. Polls every 10 s while the tab is visible; pauses when hidden. */
export function HealthPanel({ campus, initial }: { campus: string; initial: Health }) {
  const [h, setH] = useState(initial);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/v1/t/${campus}/admin`, { cache: "no-store" });
          if (!res.ok) throw new Error();
          setH(await res.json());
          setStale(false);
        } catch {
          setStale(true);
        }
      }
      timer = setTimeout(tick, 10_000);
    };
    timer = setTimeout(tick, 10_000);
    const onVis = () => document.visibilityState === "visible" && (clearTimeout(timer), tick());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [campus]);

  const chaos = new Set(h.chaos.map((c) => c.key));
  const llm = h.breakers.filter((b) => b.name.startsWith("llm:"));
  const embed = h.breakers.find((b) => b.name === "embed");
  const stat = (name: string) => h.providers.find((p) => `llm:${p.provider}` === name || p.provider === name.replace(/^llm:/, ""));
  const total = h.answers.modes.reduce((a, m) => a + m.n, 0);

  return (
    <div className="space-y-4">
      {h.chaos.length ? (
        <p className="rounded-xl border border-warn-line px-4 py-3 text-sm text-warn" style={HATCH}>
          Simulation active in this browser: {h.chaos.map((c) => c.key.replace(/_/g, " ")).join(", ")}.{" "}
          <Link href="?panel=chaos" className="underline underline-offset-2">Open the chaos panel</Link>
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {llm.map((b, i) => {
          const s = stat(b.name);
          const simDown = chaos.has("llm_all_down") || (i === 0 && chaos.has("llm_primary_down"));
          return (
            <Card key={b.name} title={`AI provider ${i + 1} · ${b.name.replace(/^llm:/, "")}`} style={simDown ? HATCH : undefined}>
              <div className="mt-2 flex flex-wrap gap-2">{simDown ? <Simulated /> : <State state={b.state} />}</div>
              <p className="mt-2 text-sm tabular text-ink-2">
                {s ? `${s.calls} calls · ${pct(s.okRate)} ok · p95 ${ms(s.p95Ms)}` : "No calls in the last 15 min"}
              </p>
            </Card>
          );
        })}
        <Card title="Search (keyword + semantic)" style={chaos.has("embeddings_down") || chaos.has("retrieval_slow") ? HATCH : undefined}>
          <div className="mt-2 flex flex-wrap gap-2">
            {chaos.has("embeddings_down") ? <Simulated>Semantic off</Simulated> : embed ? <State state={embed.state} /> : null}
            {chaos.has("retrieval_slow") ? <Simulated>Slow +3 s</Simulated> : null}
          </div>
          <p className="mt-2 text-sm tabular text-ink-2">Corpus version {h.corpusVersion}</p>
        </Card>
        <Card title="Answers, last 15 min">
          <p className="mt-2 text-2xl font-semibold tabular">{h.answers.total}</p>
          <p className="text-sm tabular text-ink-2">
            cache hit {pct(h.answers.cacheHitRate)} · p50 {ms(h.answers.p50Ms)} · p95 {ms(h.answers.p95Ms)}
          </p>
        </Card>
        <Card title="Routing queue" style={chaos.has("routing_down") ? HATCH : undefined}>
          <div className="mt-2 flex flex-wrap gap-2">
            {chaos.has("routing_down") ? <Simulated>Delivery failing</Simulated> : h.queue.dead ? <Badge tone="warn">{h.queue.dead} dead-lettered</Badge> : <Badge tone="ok">Operational</Badge>}
          </div>
          <p className="mt-2 text-sm tabular text-ink-2">
            {h.queue.depth} waiting · {h.queue.dead} dead-letter
          </p>
        </Card>
        <Card title="Redis (limits, locks, breakers)" style={chaos.has("redis_down") ? HATCH : undefined}>
          <div className="mt-2 flex flex-wrap gap-2">
            {chaos.has("redis_down") ? <Simulated /> : h.redisMode === "upstash" ? <Badge tone="ok">Upstash</Badge> : <Badge tone="warn">In-memory fallback</Badge>}
          </div>
          <p className="mt-2 text-sm text-ink-2">Never the system of record. If it fails, limits become per-instance.</p>
        </Card>
      </div>

      <Card title="How questions were answered, last 15 min">
        {total ? (
          <>
            <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="mt-3 h-4 w-full overflow-hidden rounded" role="img" aria-label={h.answers.modes.map((m) => `${MODE_LABEL[m.mode] ?? m.mode} ${Math.round((m.n / total) * 100)}%`).join(", ")}>
              {h.answers.modes.reduce<{ x: number; els: React.ReactNode[] }>(
                (acc, m) => {
                  const w = (m.n / total) * 100;
                  acc.els.push(<rect key={m.mode} x={acc.x} y={0} width={w} height={6} fill={MODE_FILL[m.mode] ?? "var(--line-2)"} />);
                  acc.x += w;
                  return acc;
                },
                { x: 0, els: [] },
              ).els}
            </svg>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
              {h.answers.modes.map((m) => (
                <li key={m.mode} className="inline-flex items-center gap-1.5 tabular">
                  <span className="inline-block size-2.5 rounded-sm" style={{ background: MODE_FILL[m.mode] ?? "var(--line-2)" }} aria-hidden />
                  {MODE_LABEL[m.mode] ?? m.mode} {Math.round((m.n / total) * 100)}%
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-3">No questions in the last 15 minutes.</p>
        )}
      </Card>

      <Card title="Document hygiene">
        <p className="mt-2 text-sm text-ink-2">
          {h.docs.drafts} waiting for approval · {h.docs.expiring} expiring within 14 days · {h.docs.expired} expired · {h.docs.conflicts} in conflict · {h.docs.reviewOverdue} past review date{" "}
          <Link href={`/${campus}/staff/docs`} className="ml-1 text-accent underline underline-offset-2">Go to documents</Link>
        </p>
      </Card>

      <p className={clsx("text-xs tabular", stale ? "text-danger" : "text-ink-3")}>
        {stale ? "Couldn't refresh. Showing the last reading from " : "Updated "}
        {new Date(h.at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} · refreshes every 10 s while this tab is open
      </p>
    </div>
  );
}
