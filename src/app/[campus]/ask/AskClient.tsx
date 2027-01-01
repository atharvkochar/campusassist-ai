"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { ArrowLeftRight, ArrowUp, BookOpen, ChevronUp, Loader2, LogOut, Mail, Phone, RotateCcw, Square } from "lucide-react";
import type { Answer, Source } from "@/server/modules/answer/contract";
import { askStream, type Problem } from "@/lib/sse-client";
import { piiHint } from "@/lib/format";
import { Header } from "@/components/shell/Header";
import { Button, Chip, Sheet } from "@/components/ui/primitives";
import { AnswerCard } from "@/components/answer/AnswerCard";
import { SourceDetail, SourceRow } from "@/components/answer/SourceView";
import { RouteSheet, type Dept } from "@/components/answer/RouteSheet";
import { signOutStudent } from "@/app/actions/persona";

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

type Helpdesk = { name: string; phone: string | null; email: string | null; hours: string | null } | null;

export function AskClient({ campus, departments, chips, helpdesk, updatedAt, student }: { campus: CampusInfo; departments: Dept[]; chips: string[]; helpdesk: Helpdesk; updatedAt?: string | null; student?: { name: string } | null }) {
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
  const [farDown, setFarDown] = useState(false);
  const autoAsked = useRef(false);

  useEffect(() => {
    const on = () => setFarDown(window.scrollY > 1400);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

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
    const add = () => setTurns((ts) => [...ts, turn]);
    // first question: the composer glides from centre stage to the bottom (same element, never swapped)
    const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
    if (!turns.length && vt && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) vt.call(document, () => flushSync(add));
    else add();
    if (!q) setText("");
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
    void run(turn, history);
  }

  // a question handed over from site search (/north/ask?q=...) is asked straight away, once
  useEffect(() => {
    if (autoAsked.current) return;
    autoAsked.current = true;
    const q = new URLSearchParams(window.location.search).get("q");
    if (!q) return;
    window.history.replaceState(null, "", window.location.pathname);
    submit(q.slice(0, 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const panelTurn = (active && turns.find((t) => t.id === active.turn)) || lastWithSources;
  const hint = piiHint(text);
  const suggestions = [...new Set([...chips, ...topChips])].slice(0, 6);

  const empty = turns.length === 0;

  return (
    <div className="flex min-h-svh flex-col">
      <Header
        campusName={`${campus.shortName} Campus`}
        accent={campus.accent}
        area={campus.isDemo ? "Student help · demo campus" : "Student help"}
        nav={[
          { href: `/${campus.slug}/ask`, label: "Ask", active: true },
          { href: `/${campus.slug}/cases`, label: "My cases", count: caseCount || undefined },
        ]}
        who={student ? `${student.name} · student` : undefined}
        right={
          student ? (
            <form action={signOutStudent}>
              <button type="submit" className="ca-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm text-ink-2 hover:bg-sunk hover:text-ink" aria-label="Sign out">
                <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          ) : (
            <Link href="/signin/student" className="ca-press inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-2 hover:bg-sunk hover:text-ink">
              Sign in
            </Link>
          )
        }
      />

      <div className="mx-auto grid w-full max-w-[1680px] flex-1 gap-8 px-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-6 xl:grid-cols-[260px_minmax(0,1fr)_380px] xl:gap-12 xl:px-10">
        <aside data-print="hide" className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] flex-col gap-8 overflow-y-auto py-8 xl:flex" aria-label="Suggestions and help">
          {suggestions.length ? (
            <section>
              <h2 className="px-3 text-[13px] font-medium text-ink-3">Try asking</h2>
              <ul className="mt-2 grid gap-0.5">
                {suggestions.map((q) => (
                  <li key={q}>
                    <button type="button" onClick={() => submit(q)} disabled={busy} className="ca-press w-full cursor-pointer rounded-lg px-3 py-2 text-left text-[14.5px] leading-snug text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50">
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {helpdesk ? (
            <section className="mt-auto rounded-xl border border-line bg-surface p-4 text-[14px]">
              <h2 className="font-medium">Prefer a person?</h2>
              <p className="mt-0.5 text-ink-3">{helpdesk.name}{helpdesk.hours ? `, ${helpdesk.hours}` : ""}</p>
              <div className="mt-3 grid gap-1.5">
                {helpdesk.phone ? (
                  <a href={`tel:${helpdesk.phone.replace(/[^\d+]/g, "")}`} className="inline-flex w-fit items-center gap-2 text-accent hover:underline">
                    <Phone className="size-4" aria-hidden /> {helpdesk.phone}
                  </a>
                ) : null}
                {helpdesk.email ? (
                  <a href={`mailto:${helpdesk.email}`} title={helpdesk.email} className="inline-flex w-fit items-center gap-2 text-accent hover:underline">
                    <Mail className="size-4 shrink-0" aria-hidden /> Email the helpdesk
                  </a>
                ) : null}
              </div>
            </section>
          ) : null}
          {student ? null : (
            <Link href="/" className="-mt-4 inline-flex items-center gap-2 px-1 text-[14px] text-ink-3 hover:text-ink">
              <ArrowLeftRight className="size-4" aria-hidden /> Switch campus
            </Link>
          )}
        </aside>

        <main id="main" className="mx-auto flex w-full min-w-0 max-w-[800px] flex-col">
          <div className={`order-1 space-y-6 py-6 ${empty ? "flex-1 lg:flex-none lg:pt-[14vh]" : "flex-1"}`}>
            {empty ? (
              <section className="pt-4 sm:pt-10 lg:pt-0">
                <h1 className="text-[28px] font-semibold leading-[1.08] tracking-[-0.02em] [font-stretch:90%] sm:text-[40px]">
                  <span className="ca-line">
                    <span>Ask about fees, hostel, exams, scholarships…</span>
                  </span>
                </h1>
                <p className="ca-rise mt-3 max-w-[60ch] text-[16px] leading-relaxed text-ink-2" style={{ ["--i" as string]: 3 }}>
                  Answers come only from approved notices of {campus.name}, with the source for every line. If the notices don&apos;t cover it, your question goes to the right office.
                </p>
                {updatedAt ? (
                  <p className="ca-rise mt-2 text-[13.5px] text-ink-3" style={{ ["--i" as string]: 4 }}>
                    Notices last updated <time dateTime={updatedAt}>{new Date(updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</time>
                  </p>
                ) : null}
              </section>
            ) : null}

            {turns.map((t) => (
              <div key={t.id} className="space-y-3">
                <div className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15.5px] text-accent-ink">{t.answer?.question ?? t.question}</p>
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

          {empty && suggestions.length ? (
            <div className="order-2 flex flex-wrap gap-2 pb-4 lg:order-4 lg:pt-2 xl:hidden">
              {suggestions.map((q) => (
                <Chip key={q} onClick={() => submit(q)}>
                  {q}
                </Chip>
              ))}
            </div>
          ) : null}

          <div
            className={`order-3 sticky bottom-0 z-20 -mx-4 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:mx-0 lg:px-0 ${empty ? "lg:static lg:border-0 lg:bg-transparent lg:backdrop-blur-none" : ""}`}
            style={{ viewTransitionName: "composer" } as React.CSSProperties}
          >
            {farDown ? (
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
                className="ca-pop ca-press absolute -top-14 right-4 grid size-11 cursor-pointer place-items-center rounded-full border border-line bg-surface text-ink-2 shadow-card hover:text-ink lg:right-0"
                style={{ ["--origin" as string]: "bottom center" }}
                aria-label="Back to the first question"
                data-print="hide"
              >
                <ChevronUp className="size-5" aria-hidden />
              </button>
            ) : null}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className={`flex items-end gap-2 rounded-2xl border border-line-2 bg-surface p-1.5 pl-4 shadow-card transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15 ${empty ? "lg:p-2 lg:pl-5" : ""}`}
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
                placeholder="Type your question (English, Hindi, Hinglish)"
                className={`max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none focus-visible:outline-none ${empty ? "lg:text-[17px]" : ""}`}
                style={{ fieldSizing: "content" } as React.CSSProperties}
              />
              {/* one button that morphs between send and stop, so the eye never loses it */}
              <button
                type={busy ? "button" : "submit"}
                onClick={busy ? () => inflight.current?.abort() : undefined}
                disabled={!busy && text.trim().length < 2}
                aria-label={busy ? "Stop" : "Send"}
                className={`ca-press grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 ${busy ? "border border-line-2 bg-surface text-ink-2 hover:bg-sunk" : "bg-accent text-accent-ink hover:bg-accent-strong"}`}
              >
                <span className="ca-swap" data-on={busy}>
                  <ArrowUp className="size-5" aria-hidden />
                  <Square className="size-4" aria-hidden />
                </span>
              </button>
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

        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] overflow-y-auto py-8 lg:block" aria-label="Source">
          {panelTurn?.sources?.length ? (
            <div>
              <p className="mb-2 text-[13px] font-medium text-ink-3">{panelTurn.id === lastWithSources?.id ? "Sources for your last question" : "Sources for this answer"}</p>
              <ul className="ca-stage grid gap-2">
                {panelTurn.sources.map((s) => {
                  const open = active?.turn === panelTurn.id && active.n === s.n;
                  return (
                    <li key={s.n} data-focus={open || undefined} className={`rounded-2xl border bg-surface transition-[border-color,box-shadow] ${open ? "border-accent-line shadow-card" : "border-line"}`}>
                      {open ? null : <SourceRow s={s} onOpen={() => openCite(panelTurn.id, s.n)} />}
                      <div className="ca-expand" data-open={open}>
                        <div>{open ? <div className="p-4"><SourceDetail s={s} /></div> : null}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line-2 p-5 text-[14px] text-ink-3">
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
  if (t.status === "done" && t.answer) return <AnswerCard answer={t.answer} onCite={onCite} activeCite={activeN} onRoute={onRoute} onAsk={onAsk} sidePanel />;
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
      <div aria-hidden className="mt-3 grid gap-2">
        <span className="ca-skeleton h-3 w-[92%]" />
        <span className="ca-skeleton h-3 w-[78%]" />
        <span className="ca-skeleton h-3 w-[55%]" />
      </div>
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
