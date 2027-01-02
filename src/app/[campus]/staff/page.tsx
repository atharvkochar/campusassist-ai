import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle, ArrowLeft, FileText, LogOut } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { userClient } from "@/server/platform/supabase";
import { getDepartments } from "@/server/platform/campus";
import { now as clockNow } from "@/server/platform/clock";
import { getStaffCase, listInbox, LOW_CONFIDENCE, type InboxItem, type StaffCase } from "@/server/modules/routing/service";
import { signOut } from "@/app/actions/persona";
import { Header } from "@/components/shell/Header";
import { Button } from "@/components/ui/primitives";
import { AutoRefresh } from "@/components/cases/AutoRefresh";
import { StaffActions } from "@/components/cases/StaffActions";
import { fmtDate, fmtDateTime, span, STAFF_STATUS, STATUS_TONE, type CaseStatus } from "@/components/cases/format";

export const metadata: Metadata = { title: "Staff inbox" };

type Tab = { key: string; label: string; statuses: CaseStatus[] };
const BASE_TABS: Tab[] = [
  { key: "new", label: "New", statuses: ["delivered"] },
  { key: "progress", label: "In progress", statuses: ["in_progress"] },
  { key: "replied", label: "Replied", statuses: ["replied"] },
  { key: "resolved", label: "Resolved", statuses: ["resolved"] },
];
const FAILED_TAB: Tab = { key: "failed", label: "Delivery failed", statuses: ["dead_letter"] };

const confidenceWords = (c: number | null) => (c == null ? "unknown confidence" : c >= 0.75 ? "high confidence" : c >= LOW_CONFIDENCE ? "medium confidence" : "low confidence");

export default async function StaffInbox({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { campus: slug } = await params;
  const sp = await searchParams;
  const { viewer, campus, memberships } = await requireRole(slug, ["staff", "campus_admin"]);
  const sb = await userClient();
  const [depts, items] = await Promise.all([getDepartments(campus), listInbox(sb, campus)]);

  const isAdmin = memberships.some((m) => m.role === "campus_admin");
  const canPublish = isAdmin || viewer.memberships.some((m) => m.campusId === campus.id && m.role === "doc_owner");
  const myDept = depts.find((d) => d.id === memberships.find((m) => m.departmentId)?.departmentId);
  const triage = isAdmin || !!myDept?.isDefault;
  const tabs = triage ? [...BASE_TABS, FAILED_TAB] : BASE_TABS;

  const caseId = typeof sp.case === "string" ? sp.case : null;
  const selected = caseId ? await getStaffCase(sb, campus, caseId) : null;
  const tab = tabs.find((t) => t.key === sp.tab) ?? (selected && tabs.find((t) => t.statuses.includes(selected.status))) ?? tabs[0];
  const counts = Object.fromEntries(tabs.map((t) => [t.key, items.filter((i) => t.statuses.includes(i.status)).length]));
  const list = items.filter((i) => tab.statuses.includes(i.status));
  if (tab.key === "resolved") list.reverse();
  const now = clockNow().getTime();

  return (
    <div data-campus className="min-h-svh" style={{ "--campus": campus.accent } as CSSProperties}>
      <AutoRefresh ms={10_000} />
      <Header
        campusName={`${campus.shortName} Campus`}
        accent={campus.accent}
        area={`Staff · ${myDept?.name ?? (isAdmin ? "All offices" : "Office")}`}
        who={viewer.name}
        nav={[
          { href: `/${campus.slug}/staff`, label: "Case inbox", active: true },
          ...(canPublish ? [{ href: `/${campus.slug}/staff/docs`, label: "Notices" }] : []),
          ...(isAdmin ? [{ href: `/${campus.slug}/admin`, label: "Admin" }] : []),
        ]}
        right={
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">Sign out</span>
              <span className="sr-only sm:hidden">Sign out</span>
            </Button>
          </form>
        }
      />

      <main id="main" className="mx-auto max-w-[1680px] px-4 lg:px-6 xl:px-10 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="md:grid md:grid-cols-[minmax(300px,380px)_1fr] xl:grid-cols-[440px_1fr] xl:gap-10 md:gap-6">
          {/* list: hidden on phones while a case is open */}
          <section aria-label="Cases" className={clsx("min-w-0", caseId && "hidden md:block")}>
            <nav aria-label="Case status" className="-mx-1 flex gap-1 overflow-x-auto pb-2">
              {tabs.map((t) => (
                <Link
                  key={t.key}
                  href={`?tab=${t.key}`}
                  scroll={false}
                  aria-current={t.key === tab.key ? "page" : undefined}
                  className={clsx(
                    "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm",
                    t.key === tab.key ? "bg-accent-soft font-medium text-accent" : "text-ink-2 hover:bg-sunk hover:text-ink",
                  )}
                >
                  {t.label}
                  <span className="text-xs tabular text-ink-3">{counts[t.key]}</span>
                </Link>
              ))}
            </nav>
            {list.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {list.map((i) => (
                  <li key={i.id}>
                    <Row item={i} tab={tab.key} selected={i.id === caseId} now={now} showDept={isAdmin} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-line bg-surface p-5 text-ink-2">
                {tab.key === "new" ? "No open cases. Routed questions from students will appear here." : "Nothing here right now."}
              </p>
            )}
          </section>

          {/* detail */}
          <section aria-label="Case detail" className={clsx("min-w-0", !caseId && "hidden md:block")}>
            {caseId ? (
              <>
                <Link href={`?tab=${tab.key}`} scroll={false} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-2 hover:text-ink md:hidden">
                  <ArrowLeft className="size-4" aria-hidden /> Inbox
                </Link>
                {selected ? (
                  <Detail c={selected} campus={slug} now={now} offices={depts.filter((d) => d.id && d.id !== selected.departmentId).map((d) => ({ slug: d.slug, name: d.name }))} />
                ) : (
                  <div className="rounded-xl border border-line bg-surface p-5">
                    <h1 className="font-semibold">This case belongs to another office</h1>
                    <p className="mt-1 text-ink-2">It may have been reassigned, or the link is wrong. Cases you can work on are in the list.</p>
                  </div>
                )}
              </>
            ) : (
              <p className="grid min-h-60 place-items-center rounded-xl border border-dashed border-line-2 p-5 text-ink-3">Pick a case to see the details.</p>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function Sla({ item, now }: { item: InboxItem; now: number }) {
  if (item.status === "resolved" || item.status === "replied") return null;
  const due = Date.parse(item.dueAt);
  const total = due - Date.parse(item.createdAt);
  const left = due - now;
  if (left <= 0) return <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger tabular">Overdue by {span(-left)}</span>;
  const low = left < total * 0.25;
  return <span className={clsx("rounded-full px-2 py-0.5 text-xs tabular", low ? "bg-warn-soft font-medium text-warn" : "bg-sunk text-ink-2")}>Due in {span(left)}</span>;
}

function CheckRouting({ c }: { c: number | null }) {
  if (c == null || c >= LOW_CONFIDENCE) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
      <AlertTriangle className="size-3.5" aria-hidden /> Check routing
    </span>
  );
}

function Row({ item, tab, selected, now, showDept }: { item: InboxItem; tab: string; selected: boolean; now: number; showDept: boolean }) {
  return (
    <Link
      href={`?tab=${tab}&case=${item.id}`}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={clsx("block px-4 py-3 hover:bg-sunk", selected && "bg-accent-soft hover:bg-accent-soft")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium tabular">{item.publicNo}</span>
        <Sla item={item} now={now} />
        <CheckRouting c={item.confidence} />
      </div>
      <p className="mt-1 line-clamp-2 break-words text-sm text-ink">{item.question}</p>
      <p className="mt-1 text-xs text-ink-3">
        {showDept ? `${item.departmentName} · ` : ""}
        {span(now - Date.parse(item.createdAt))} ago
      </p>
    </Link>
  );
}

function Detail({ c, campus, now, offices }: { c: StaffCase; campus: string; now: number; offices: { slug: string; name: string }[] }) {
  return (
    <article className="space-y-5 rounded-xl border border-line bg-surface p-4 md:p-5">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold tabular">{c.publicNo}</h1>
          <span className={clsx("rounded-full px-2.5 py-0.5 text-sm font-medium", STATUS_TONE[c.status])}>{STAFF_STATUS[c.status]}</span>
          <Sla item={c} now={now} />
          <CheckRouting c={c.confidence} />
        </div>
        <p className="mt-1 text-sm text-ink-2">
          {c.departmentName} · Opened {fmtDateTime(c.createdAt)} · Due {fmtDateTime(c.dueAt)}
        </p>
      </header>

      <section>
        <h2 className="text-sm font-medium text-ink-2">Student question</h2>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-sunk p-3 text-[15px]">{c.question}</p>
      </section>

      <section>
        <h2 className="text-sm font-medium text-ink-2">Routed here because</h2>
        <p className="mt-1 text-[15px]">
          {c.reason ?? "No reason recorded."}{" "}
          <span className="text-ink-3">
            ({confidenceWords(c.confidence)}
            {c.confidence != null ? `, ${c.confidence.toFixed(2)}` : ""})
          </span>
        </p>
      </section>

      {c.answer ? (
        <section>
          <h2 className="text-sm font-medium text-ink-2">What CampusAssist already told the student</h2>
          <div className="mt-1 space-y-2 break-words rounded-lg border border-line p-3 text-[15px]">
            {c.answer.blocks.length ? c.answer.blocks.map((b, i) => <p key={i}>{b.text}</p>) : <p className="text-ink-3">No answer text (the student was sent straight to an office).</p>}
          </div>
          {c.answer.sources.length ? (
            <ul className="mt-2 space-y-1">
              {c.answer.sources.map((s) => (
                <li key={s.n} className="flex gap-2 text-sm text-ink-2">
                  <FileText className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
                  <span>
                    [{s.n}] <span className="text-ink">{s.title}</span> · v{s.version} · {s.office}
                    {s.effectiveFrom ? ` · effective ${fmtDate(s.effectiveFrom)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {c.reply ? (
        <section>
          <h2 className="text-sm font-medium text-ink-2">Latest reply sent</h2>
          <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-ok-soft p-3 text-[15px] text-ink">{c.reply}</p>
        </section>
      ) : null}

      <StaffActions key={c.id} campus={campus} caseId={c.id} status={c.status} hasRoll={c.hasRoll} reply={c.reply} offices={offices} />

      <section>
        <h2 className="text-sm font-medium text-ink-2">Timeline</h2>
        <ol className="mt-2 space-y-2 border-l border-line pl-4">
          {c.events.map((e, i) => (
            <li key={i} className="text-sm">
              <span className="text-ink">{e.note ?? e.kind}</span>
              {typeof e.data.reason === "string" ? <span className="text-ink-2">. Reason: {e.data.reason}</span> : null}
              <span className="block text-xs text-ink-3 tabular">
                {fmtDateTime(e.at)} · {e.actor.replace(/^staff:/, "")}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
