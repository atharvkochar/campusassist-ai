import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { viewerFor } from "@/server/auth/session";
import { getCampus, listCampuses } from "@/server/platform/campus";
import { CHAOS_KEYS, CHAOS_LABELS, listChaos } from "@/server/platform/chaos";
import { answersForReplay, auditLog, evalResults, health } from "@/server/modules/admin/service";
import { signOut } from "@/app/actions/persona";
import { Header } from "@/components/shell/Header";
import { Button, inputClass } from "@/components/ui/primitives";
import { ChaosPanel } from "@/components/admin/ChaosPanel";
import { HealthPanel } from "@/components/admin/HealthPanel";
import { CampusSwitcher, ChainTools, IsolationTest } from "@/components/admin/AdminActions";
import { Badge, Card, fmtDateTime } from "@/components/admin/ui";
import { formatIst } from "@/server/platform/clock";

export const metadata: Metadata = { title: "Admin" };

const PANELS = [
  { key: "health", label: "Health" },
  { key: "chaos", label: "Chaos" },
  { key: "audit", label: "Audit" },
  { key: "trust", label: "Trust" },
] as const;
type Panel = (typeof PANELS)[number]["key"];

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function AdminPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { campus: slug } = await params;
  const sp = await searchParams;
  const panel: Panel = PANELS.find((p) => p.key === one(sp.panel))?.key ?? "health";
  const campus = await getCampus(slug);
  if (!campus) notFound();
  const who = await viewerFor(slug, ["campus_admin", "ops_admin"]);
  const sid = (await cookies()).get("ca_sid")?.value ?? null;
  const labels = CHAOS_KEYS.map((k) => ({ key: k, ...CHAOS_LABELS[k] }));

  // Visitors (e.g. the /demo split view) may use the chaos panel on the demo campus: it only affects their own session.
  if (!who.ok) {
    if (panel !== "chaos" || !campus.isDemo) redirect(`/signin?reason=${who.reason}`);
    return (
      <div className="min-h-svh">
        <Header campusName={`${campus.shortName} Campus`} accent={campus.accent} area="Chaos panel" />
        <main id="main" className="mx-auto max-w-3xl px-4 py-5">
          <h1 className="mb-3 text-xl font-semibold">Simulate failures</h1>
          <ChaosPanel campus={slug} campusName={campus.shortName} isDemo={campus.isDemo} labels={labels} initial={sid ? await listChaos(campus.id, sid) : []} canResetDemo={false} />
          <p className="mt-4 text-sm text-ink-3">Campus admins can <a className="text-accent underline-offset-2 hover:underline" href="/signin">sign in</a> for health, audit and the isolation test.</p>
        </main>
      </div>
    );
  }

  const adminOf = new Set(who.viewer.memberships.filter((m) => m.role === "campus_admin" || m.role === "ops_admin").map((m) => m.campusId));
  const switchable = (await listCampuses()).filter((c) => adminOf.has(c.id));

  return (
    <div className="min-h-svh">
      <Header
        campusName={`${campus.shortName} Campus`}
        accent={campus.accent}
        area="Admin"
        who={who.viewer.name}
        nav={[...PANELS.map((p) => ({ href: `/${slug}/admin?panel=${p.key}`, label: p.label, active: p.key === panel })), { href: `/${slug}/staff/docs`, label: "Documents" }, ...(campus.isDemo ? [{ href: "/demo", label: "Split view" }] : [])]}
        right={
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut className="size-4" aria-hidden /> <span className="sr-only">Sign out</span>
            </Button>
          </form>
        }
      />
      <main id="main" className="mx-auto max-w-[1680px] px-4 lg:px-6 xl:px-10 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">{PANELS.find((p) => p.key === panel)!.label}</h1>
          {switchable.length > 1 ? <CampusSwitcher current={slug} panel={panel} campuses={switchable.map((c) => ({ slug: c.slug, shortName: c.shortName }))} /> : null}
        </div>

        {panel === "health" ? <HealthPanel campus={slug} initial={await health(campus.id, sid)} /> : null}

        {panel === "chaos" ? (
          <div className="max-w-3xl">
            <ChaosPanel campus={slug} campusName={campus.shortName} isDemo={campus.isDemo} labels={labels} initial={sid ? await listChaos(campus.id, sid) : []} canResetDemo={campus.isDemo} />
          </div>
        ) : null}

        {panel === "audit" ? <AuditPanel campusId={campus.id} slug={slug} before={Number(one(sp.before)) || null} answerId={one(sp.answer) ?? null} /> : null}

        {panel === "trust" ? <TrustPanel slug={slug} /> : null}
      </main>
    </div>
  );
}

async function AuditPanel({ campusId, slug, before, answerId }: { campusId: string; slug: string; before: number | null; answerId: string | null }) {
  const [rows, answers] = await Promise.all([auditLog(campusId, before), answersForReplay(campusId, answerId)]);
  const oldest = rows.at(-1)?.chainSeq;
  return (
    <div className="space-y-6">
      <Card title="Tamper-evident audit chain">
        <p className="mt-1 mb-3 text-sm text-ink-2">Every entry carries the hash of the one before it. Editing any row, even directly in the database, breaks every hash after it.</p>
        <ChainTools campus={slug} />
      </Card>

      <section aria-label="Audit log">
        <h2 className="mb-2 font-semibold">Audit log</h2>
        {rows.length ? (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-ink-2">
                <tr>
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">Time (IST)</th>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                  <th className="px-3 py-2 font-medium">Object</th>
                  <th className="px-3 py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-3 py-2 tabular text-ink-3">{r.chainSeq}</td>
                    <td className="whitespace-nowrap px-3 py-2 tabular">{fmtDateTime(r.createdAt)}</td>
                    <td className="px-3 py-2">
                      <span className="block max-w-[12rem] truncate" title={r.actorId}>{r.actorId.startsWith("system") || r.actorId.startsWith("session") ? r.actorId : `${r.actorId.slice(0, 8)}…`}</span>
                      <span className="text-xs text-ink-3">{r.actorRole.replace(/_/g, " ")}</span>
                    </td>
                    <td className="px-3 py-2 font-medium">{r.action}</td>
                    <td className="px-3 py-2 text-ink-2">{r.targetType ? `${r.targetType.replace(/_/g, " ")} ${r.targetId ? (r.targetId.length > 20 ? r.targetId.slice(0, 8) + "…" : r.targetId) : ""}` : "–"}</td>
                    <td className="max-w-[22rem] px-3 py-2 text-xs text-ink-2">
                      <code className="line-clamp-2 break-all font-mono">{summarise(r.data)}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-5 text-ink-2">No events for these filters.</p>
        )}
        <div className="mt-2 flex gap-3 text-sm">
          {before ? <Link href={`/${slug}/admin?panel=audit`} className="text-accent underline underline-offset-2">Newest</Link> : null}
          {oldest && oldest > 1 && rows.length === 50 ? (
            <Link href={`/${slug}/admin?panel=audit&before=${oldest}`} className="text-accent underline underline-offset-2">Older entries</Link>
          ) : null}
        </div>
      </section>

      <section aria-label="Answer replay">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Answer replay</h2>
            <p className="text-sm text-ink-2">What a student was told, and from which version of which notice.</p>
          </div>
          <form className="flex gap-2" action={`/${slug}/admin`}>
            <input type="hidden" name="panel" value="audit" />
            <input name="answer" defaultValue={answerId ?? ""} placeholder="Answer ID" aria-label="Answer ID" className={`${inputClass} !w-56`} />
            <Button type="submit">Find</Button>
          </form>
        </div>
        {answers.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {answers.map((a) => (
              <li key={a.id}>
                <details open={!!answerId}>
                  <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-sunk">
                    <span className="tabular text-sm text-ink-3">{fmtDateTime(a.createdAt)}</span>
                    <span className="min-w-0 flex-1 truncate">{a.payload.question}</span>
                    <Badge tone={a.payload.outcome.startsWith("ANSWERED") ? "ok" : a.payload.outcome === "SAFETY_ESCALATED" ? "danger" : "info"}>{a.payload.outcome}</Badge>
                    <Badge>{a.payload.mode}</Badge>
                  </summary>
                  <Replay a={a.payload} />
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-5 text-ink-2">{answerId ? "No answer with that ID on this campus." : "No answers yet."}</p>
        )}
      </section>
    </div>
  );
}

function Replay({ a }: { a: import("@/server/modules/answer/contract").Answer }) {
  return (
    <div className="grid gap-4 border-t border-line bg-paper px-4 py-3 text-sm md:grid-cols-2">
      <div className="space-y-2">
        <p>
          <span className="text-ink-3">Answer ID</span> <Link href={`/a/${a.answerId}`} className="font-mono text-accent underline underline-offset-2">{a.answerId}</Link>
        </p>
        <p>
          <span className="text-ink-3">Outcome</span> {a.outcome} · <span className="text-ink-3">mode</span> {a.mode} · <span className="text-ink-3">latency</span> <span className="tabular">{a.latencyMs} ms</span>
        </p>
        <p>
          <span className="text-ink-3">As of</span> {formatIst(a.asOf)} · <span className="text-ink-3">corpus version</span> <span className="tabular">{a.corpusVersion}</span> · <span className="text-ink-3">language</span> {a.lang}
        </p>
        <div>
          <p className="text-ink-3">Provider attempts</p>
          {a.attempts?.length ? (
            <ul className="mt-1 space-y-0.5">
              {a.attempts.map((t, i) => (
                <li key={i} className="tabular">
                  {t.provider}: {t.ok ? "ok" : t.status} · {t.latencyMs} ms
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1">None (no AI call for this answer)</p>
          )}
        </div>
      </div>
      <div className="space-y-2">
        <div>
          <p className="text-ink-3">Cited document versions</p>
          {a.sources.length ? (
            <ul className="mt-1 space-y-1">
              {a.sources.map((s) => (
                <li key={`${s.versionId}-${s.n}`}>
                  [{s.n}] {s.title} <strong>v{s.version}</strong> · {s.lifecycle.replace("_", " ")}
                  {s.effectiveFrom ? ` · from ${formatIst(s.effectiveFrom)}` : ""}
                  {s.effectiveTo ? ` to ${formatIst(s.effectiveTo)}` : ""}
                  <span className="block font-mono text-xs text-ink-3">{s.versionId}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1">None</p>
          )}
        </div>
        <div>
          <p className="text-ink-3">Warnings</p>
          {a.warnings.length ? (
            <ul className="mt-1 space-y-1">
              {a.warnings.map((w, i) => (
                <li key={i}>
                  <Badge tone="warn">{w.kind}</Badge> {w.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1">None</p>
          )}
        </div>
        {a.routeOffer ? (
          <p>
            <span className="text-ink-3">Route offered</span> {a.routeOffer.departmentName} ({Math.round(a.routeOffer.confidence * 100)}%)
          </p>
        ) : null}
      </div>
    </div>
  );
}

function TrustPanel({ slug }: { slug: string }) {
  const ev = evalResults();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Tenant isolation">
        <p className="mt-1 mb-3 text-sm text-ink-2">Signs in as a North staff member and tries to read Riverside&apos;s tickets, staff documents, drafts, audit log and stored answers. Row-level security must return nothing.</p>
        <IsolationTest campus={slug} />
      </Card>
      <Card title="Evaluation scorecard">
        {ev ? (
          <table className="mt-2 w-full text-sm">
            <tbody className="divide-y divide-line">
              {Object.entries(ev)
                .filter(([, v]) => typeof v === "number" || typeof v === "string")
                .map(([k, v]) => (
                  <tr key={k}>
                    <td className="py-1.5 pr-3 text-ink-2">{k.replace(/_/g, " ")}</td>
                    <td className="py-1.5 text-right tabular">{typeof v === "number" && v > 0 && v < 1 ? `${(v * 100).toFixed(1)}%` : String(v)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-ink-2">No evaluation run recorded yet. Run the eval suite to fill this in.</p>
        )}
      </Card>
    </div>
  );
}

function summarise(d: Record<string, unknown>): string {
  const s = JSON.stringify(d);
  return s === "{}" ? "–" : s.length > 160 ? s.slice(0, 157) + "…" : s;
}
