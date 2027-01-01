"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, BookOpen, Loader2, RotateCcw, Square } from "lucide-react";
import type { Answer, Source } from "@/server/modules/answer/contract";
import { askStream, type Problem } from "@/lib/sse-client";
import { piiHint } from "@/lib/format";
import { Header } from "@/components/shell/Header";
import { Button, Chip, Sheet } from "@/components/ui/primitives";
import { AnswerCard } from "@/components/answer/AnswerCard";
import { SourceDetail, SourceRow } from "@/components/answer/SourceView";
import { RouteSheet, type Dept } from "@/components/answer/RouteSheet";

type CampusInfo = { slug: string; name: string; shortName: string; accent: string; isDemo: boolean };
type TurnStatus = "sending" | "streaming" | "done" | "error" | "busy" | "timeout" | "stopped";
type Turn = {
  id: string;
  question: string;
  idem: string;
  status: TurnStatus;
  stage?: string;
  sources?: Source[];
  answer?: Answer;
  problem?: Problem;
  startedAt: number;
};

const CLIENT_TIMEOUT_MS = 30_000;
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function AskClient({ campus, departments, chips }: { campus: CampusInfo; departments: Dept[]; chips: string[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [active, setActive] = useState<{ turn: string; n: number } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [routeFor, setRouteFor] = useState<Answer | null>(null);
  const [topChips, setTopChips] = useState<string[]>([]);
  const [caseCount, setCaseCount] = useState(0);
  const inflight = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const draftKey = `draft:${campus.slug}`;

  // restore draft + case count; load popular questions (also what we show if the service is busy)
  useEffect(() => {
    try {
      setText(localStorage.getItem(draftKey) ?? "");
      setCaseCount(JSON.parse(localStorage.getItem(`cases:${campus.slug}`) ?? "[]").length);
    } catch {}
    fetch(`/api/v1/t/${campus.slug}/top`)
      .then((r) => (r.ok ? r.json() : { top: [] }))
      .then((b: { top: { question: string }[] }) => setTopChips(b.top.map((t) => t.question)))
      .catch(() => undefined);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, [campus.slug, draftKey]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (text) localStorage.setItem(draftKey, text);
        else localStorage.removeItem(draftKey);
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [text, draftKey]);

  const patch = useCallback((id: string, p: Partial<Turn>) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t))), []);

  const run = useCallback(
    async (turn: Turn, history: string[], attempt = 0) => {
      const ctrl = new AbortController();
      inflight.current = ctrl;
      let timedOut = false;
      let gotMeta = false;
      const timer = setTimeout(() => {
        timedOut = true;
        ctrl.abort();
      }, CLIENT_TIMEOUT_MS);
      try {
        const result = await askStream(campus.slug, { text: turn.question, history }, { idempotencyKey: turn.idem, signal: ctrl.signal }, {
          onMeta: () => {
            gotMeta = true;
            patch(turn.id, { status: "streaming" });
            try {
              localStorage.removeItem(draftKey);
            } catch {}
          },
          onStatus: (_s, t) => patch(turn.id, { stage: t }),
          onSources: (sources) => patch(turn.id, { sources }),
          onDone: (answer) => patch(turn.id, { status: "done", answer, sources: answer.sources }),
          onError: (p) => patch(turn.id, { status: p.status === 429 ? "busy" : "error", problem: p }),
        });
        if (result === "ended") patch(turn.id, { status: "error", problem: { status: 0, title: "Interrupted", user_message: "The connection dropped before the answer finished." } });
      } catch {
        if (timedOut) patch(turn.id, { status: "timeout" });
        else if (ctrl.signal.aborted) patch(turn.id, { status: "stopped" });
        else if (!gotMeta && attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          clearTimeout(timer);
          return run(turn, history, 1); // one automatic retry, same idempotency key
        } else patch(turn.id, { status: "error", problem: { status: 0, title: "Offline", user_message: navigator.onLine ? "Couldn't reach CampusAssist. Check your connection and try again." : "You're offline. Your question is saved; send it again when you're back online." } });
      } finally {
        clearTimeout(timer);
        if (inflight.current === ctrl) inflight.current = null;
      }
    },
    [campus.slug, draftKey, patch],
  );

  const busy = turns.some((t) => t.status === "sending" || t.status === "streaming");

  function submit(q?: string) {
    const question = (q ?? text).trim();
    if (question.length < 2 || busy) return;
    const history = turns
      .filter((t) => t.status === "done")
      .slice(-3)
      .map((t) => t.question);
    const turn: Turn = { id: uid(), question, idem: uid(), status: "sending", startedAt: Date.now() };
    setTurns((ts) => [...ts, turn]);
    if (!q) setText("");
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
    void run(turn, history);
  }

  function retry(t: Turn) {
    const fresh = { ...t, status: "sending" as const, problem: undefined, stage: undefined, startedAt: Date.now() };
    patch(t.id, fresh);
    void run(fresh, []);
  }

  function openCite(turnId: string, n: number) {
    setActive({ turn: turnId, n });
    if (!window.matchMedia("(min-width: 1024px)").matches) setSheetOpen(true);
  }

  const activeSource = active ? turns.find((t) => t.id === active.turn)?.sources?.find((s) => s.n === active.n) : undefined;
  const lastWithSources = [...turns].reverse().find((t) => t.sources?.length);
  const hint = piiHint(text);
  const suggestions = [...new Set([...chips, ...topChips])].slice(0, 6);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        campusName={campus.shortName}
        accent={campus.accent}
        area={campus.isDemo ? "Demo campus" : undefined}
        nav={[
          { href: `/${campus.slug}/ask`, label: "Ask", active: true },
          { href: `/${campus.slug}/cases`, label: "My cases", count: caseCount || undefined },
        ]}
        right={
          <Link href="/" className="hidden rounded-lg px-2 py-2 text-sm text-ink-3 hover:bg-sunk hover:text-ink sm:inline">
            Switch campus
          </Link>
        }
      />

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <main className="flex min-w-0 flex-col">
          <div className="flex-1 space-y-6 py-6">
            {turns.length === 0 ? (
              <section className="pt-4 sm:pt-10">
                <h1 className="text-[26px] font-semibold leading-tight tracking-tight sm:text-[30px]">Ask about fees, hostel, exams, scholarships…</h1>
                <p className="mt-2 max-w-xl text-[15.5px] text-ink-2">
                  Answers come only from approved notices of {campus.name}, with the source for every line. If the notices don&apos;t cover it, your question goes to the right office.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {suggestions.map((q) => (
                    <Chip key={q} onClick={() => submit(q)}>
                      {q}
                    </Chip>
                  ))}
                </div>
              </section>
            ) : null}

            {turns.map((t) => (
              <div key={t.id} className="space-y-3">
                <div className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] text-accent-ink">{t.answer?.question ?? t.question}</p>
                </div>
                <TurnBody
                  t={t}
                  campus={campus.slug}
                  activeN={active?.turn === t.id ? active.n : null}
                  onCite={(n) => openCite(t.id, n)}
                  onRoute={() => t.answer && setRouteFor(t.answer)}
                  onAsk={(q) => submit(q)}
                  onRetry={() => retry(t)}
                />
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="flex items-end gap-2 rounded-xl border border-line-2 bg-surface p-1.5 pl-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20"
            >
              <label htmlFor="q" className="sr-only">
                Your question
              </label>
              <textarea
                id="q"
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={1}
                maxLength={1000}
                placeholder="Type your question (English, Hindi or Hinglish)"
                className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none focus-visible:outline-none"
                style={{ fieldSizing: "content" } as React.CSSProperties}
              />
              {busy ? (
                <button type="button" onClick={() => inflight.current?.abort()} className="grid size-10 shrink-0 place-items-center rounded-lg border border-line-2 text-ink-2 hover:bg-sunk" aria-label="Stop">
                  <Square className="size-4" />
                </button>
              ) : (
                <button type="submit" disabled={text.trim().length < 2} className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-ink disabled:opacity-40" aria-label="Send">
                  <ArrowUp className="size-5" />
                </button>
              )}
            </form>
            <p className="mt-1.5 min-h-5 px-1 text-[12.5px] text-ink-3" aria-live="polite">
              {hint ? (
                <span className="text-warn">Looks like {hint}. You don&apos;t need to share it; it&apos;s removed before searching.</span>
              ) : (
                <>Don&apos;t share Aadhaar, bank or phone numbers. Office replies go to &quot;My cases&quot;.</>
              )}
            </p>
          </div>
        </main>

        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] overflow-y-auto py-6 lg:block" aria-label="Source">
          {activeSource ? (
            <div className="rounded-xl border border-line bg-surface p-5">
              <SourceDetail s={activeSource} />
            </div>
          ) : lastWithSources?.sources ? (
            <div>
              <p className="mb-2 text-[13px] font-medium text-ink-3">Sources for your last question</p>
              <div className="rounded-xl border border-line bg-surface p-2">
                {lastWithSources.sources.map((s) => (
                  <SourceRow key={s.n} s={s} onOpen={() => openCite(lastWithSources.id, s.n)} />
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line-2 p-5 text-[14px] text-ink-3">
              <BookOpen className="mb-2 size-5" aria-hidden />
              The notice behind each answer appears here: who published it, when it applies, and the exact passage used.
            </div>
          )}
        </aside>
      </div>

      <Sheet open={sheetOpen && !!activeSource} onOpenChange={setSheetOpen} title="Source">
        {activeSource ? <SourceDetail s={activeSource} /> : null}
      </Sheet>
      {routeFor ? <RouteSheet open={!!routeFor} onOpenChange={(o) => !o && setRouteFor(null)} campus={campus.slug} answer={routeFor} departments={departments} /> : null}
    </div>
  );
}

function TurnBody({ t, campus, activeN, onCite, onRoute, onAsk, onRetry }: { t: Turn; campus: string; activeN: number | null; onCite: (n: number) => void; onRoute: () => void; onAsk: (q: string) => void; onRetry: () => void }) {
  if (t.status === "done" && t.answer) return <AnswerCard answer={t.answer} onCite={onCite} activeCite={activeN} onRoute={onRoute} onAsk={onAsk} />;
  if (t.status === "sending" || t.status === "streaming") return <StageLine t={t} onCite={onCite} />;
  if (t.status === "busy") return <BusyCard t={t} campus={campus} onRetry={onRetry} />;

  const passages = t.sources?.length ? (
    <div className="mt-3 rounded-lg border border-line bg-surface p-1.5">
      {t.sources.map((s) => (
        <SourceRow key={s.n} s={s} onOpen={() => onCite(s.n)} />
      ))}
    </div>
  ) : null;
  const msg =
    t.status === "timeout"
      ? t.sources?.length
        ? "This is taking too long, so here are the notices we found. Tap one to read the exact passage."
        : "This is taking too long. Please try again in a moment."
      : t.status === "stopped"
        ? "Stopped."
        : (t.problem?.user_message ?? "Something went wrong.");
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3.5">
      <p className="text-[15px] text-ink">{msg}</p>
      {passages}
      <Button size="sm" className="mt-3" onClick={onRetry}>
        <RotateCcw className="size-4" aria-hidden /> Ask again
      </Button>
    </div>
  );
}

function StageLine({ t, onCite }: { t: Turn; onCite: (n: number) => void }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setElapsed(Date.now() - t.startedAt), 500);
    return () => clearInterval(i);
  }, [t.startedAt]);
  const nudge = elapsed > 10_000 ? "Taking longer than usual. If the AI is slow you'll get the exact passages instead." : elapsed > 3_000 ? "Still working…" : null;
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3.5" aria-live="polite" aria-busy="true">
      <p className="flex items-center gap-2 text-[14.5px] text-ink-2">
        <Loader2 className="size-4 animate-spin text-accent motion-reduce:animate-none" aria-hidden />
        {t.stage ?? (t.status === "sending" ? "Sending your question" : "Reading your question")}
      </p>
      {nudge ? <p className="mt-1 pl-6 text-[13px] text-ink-3">{nudge}</p> : null}
      {t.sources?.length ? (
        <div className="mt-3 border-t border-line pt-2">
          <p className="px-2 text-[12.5px] font-medium text-ink-3">Found in</p>
          {t.sources.map((s) => (
            <SourceRow key={s.n} s={s} onOpen={() => onCite(s.n)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function BusyCard({ t, campus, onRetry }: { t: Turn; campus: string; onRetry: () => void }) {
  const wait = t.problem?.retryAfterSec ?? 20;
  const [left, setLeft] = useState(wait);
  useEffect(() => {
    const i = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(i);
  }, []);
  return (
    <div className="rounded-xl border border-warn-line bg-warn-soft px-4 py-3.5">
      <p className="text-[15px] text-ink">{t.problem?.user_message ?? "Lots of students are asking right now."}</p>
      {t.problem?.top?.length ? (
        <ul className="mt-3 space-y-1">
          {t.problem.top.map((x) => (
            <li key={x.answerId}>
              <Link href={`/a/${x.answerId}`} className="text-[14.5px] font-medium text-accent underline underline-offset-2">
                {x.question}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <Button size="sm" className="mt-3" onClick={onRetry} disabled={left > 0}>
        <RotateCcw className="size-4" aria-hidden /> {left > 0 ? `Try again in ${left}s` : "Try again"}
      </Button>
      <span className="sr-only">{campus}</span>
    </div>
  );
}
