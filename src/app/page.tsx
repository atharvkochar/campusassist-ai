import Link from "next/link";
import { ArrowRight, Building2, GraduationCap, MonitorPlay, ShieldCheck } from "lucide-react";
import { listCampuses } from "@/server/platform/campus";
import { signInPersona } from "@/app/actions/persona";
import type { PersonaKey } from "@/server/auth/session";

const STAFF: { key: PersonaKey; label: string; note: string }[] = [
  { key: "staff-scholarship", label: "Scholarship Cell", note: "Inbox of routed cases" },
  { key: "staff-finance", label: "Finance Office", note: "Inbox + publish notices" },
  { key: "staff-helpdesk", label: "Helpdesk", note: "Catches unclear and dead-lettered cases" },
];
const ADMIN: { key: PersonaKey; label: string; note: string }[] = [
  { key: "admin-north", label: "North Campus admin", note: "Health, chaos switches, audit log" },
  { key: "admin-riverside", label: "Riverside Campus admin", note: "A second tenant, fully isolated" },
];

const SIGNIN_MSG: Record<string, string> = {
  signed_out: "Please pick a staff or admin persona to continue.",
  forbidden: "That persona can't open that page. Pick one with access.",
  failed: "Sign-in failed. Try again in a moment.",
};

export default async function Landing({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
  const campuses = await listCampuses().catch(() => []);
  const { signin } = await searchParams;
  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 py-10 sm:py-16">
      <header className="max-w-2xl">
        <p className="text-sm font-medium text-accent">CampusAssist</p>
        <h1 className="mt-2 text-[30px] font-semibold leading-[1.15] tracking-tight sm:text-[40px]">The campus helpdesk that shows its sources, and knows when to hand over.</h1>
        <p className="mt-4 text-[16px] text-ink-2">
          Students get answers quoted from approved notices, checked for dates and amounts, with a warning when notices disagree or have expired. Questions it shouldn&apos;t answer go to the right office as a tracked case.
        </p>
      </header>

      {signin && SIGNIN_MSG[signin] ? (
        <p role="alert" className="mt-6 max-w-2xl rounded-lg border border-info-line bg-info-soft px-3 py-2 text-sm text-ink">
          {SIGNIN_MSG[signin]}
        </p>
      ) : null}

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 text-[17px] font-semibold">
            <GraduationCap className="size-5 text-accent" aria-hidden /> Ask as a student
          </h2>
          <p className="mt-1 text-sm text-ink-2">No sign-in. Works on a phone.</p>
          <ul className="mt-4 space-y-2">
            {campuses.map((c) => (
              <li key={c.slug}>
                <Link href={`/${c.slug}/ask`} className="flex items-center justify-between gap-3 rounded-lg border border-line-2 px-4 py-3 hover:border-[color:var(--c)]" style={{ ["--c" as string]: c.accent, borderLeft: `4px solid ${c.accent}` }}>
                  <span>
                    <span className="block font-medium">{c.name}</span>
                    <span className="block text-[13px] text-ink-3">{c.isDemo ? "Demo campus: admins can switch on simulated outages" : "Second campus with its own notices"}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 text-[17px] font-semibold">
            <MonitorPlay className="size-5 text-accent" aria-hidden /> For judges
          </h2>
          <p className="mt-1 text-sm text-ink-2">Student phone and the chaos panel side by side. Flip a switch, ask a question, watch the answer degrade gracefully.</p>
          <Link href="/demo" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 font-medium text-accent-ink">
            Open the split view <ArrowRight className="size-4" aria-hidden />
          </Link>
          <p className="mt-3 text-[13px] text-ink-3">Best on a laptop (1280 px or wider).</p>
        </section>

        <PersonaGroup title="Office staff (North)" Icon={Building2} items={STAFF} />
        <PersonaGroup title="Admins" Icon={ShieldCheck} items={ADMIN} />
      </div>

      <footer className="mt-12 border-t border-line pt-5 text-[13px] text-ink-3">
        Kestrel University and all its notices are fictional demo data. Built for the Chubb &ldquo;The Unforeseen&rdquo; AI Case Competition, Round 1.
      </footer>
    </div>
  );
}

function PersonaGroup({ title, Icon, items }: { title: string; Icon: typeof Building2; items: { key: PersonaKey; label: string; note: string }[] }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        <Icon className="size-5 text-accent" aria-hidden /> {title}
      </h2>
      <p className="mt-1 text-sm text-ink-2">Signs you in as a demo persona.</p>
      <ul className="mt-4 space-y-2">
        {items.map((p) => (
          <li key={p.key}>
            <form action={signInPersona.bind(null, p.key)}>
              <button type="submit" className="flex w-full items-center justify-between gap-3 rounded-lg border border-line-2 px-4 py-3 text-left hover:border-accent">
                <span>
                  <span className="block font-medium">{p.label}</span>
                  <span className="block text-[13px] text-ink-3">{p.note}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-ink-3" aria-hidden />
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
