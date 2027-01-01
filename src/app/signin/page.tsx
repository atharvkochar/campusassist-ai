import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Info } from "lucide-react";
import { signInPersona } from "@/app/actions/persona";
import type { PersonaKey } from "@/server/auth/session";
import { Brand } from "@/components/shell/Brand";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = {
  title: "Staff sign in",
  description: "Office staff and campus admins sign in to the case inbox and admin console.",
};

const DEMO: { key: PersonaKey; label: string; email: string; lands: string }[] = [
  { key: "staff-scholarship", label: "Scholarship Cell", email: "scholarship@north.demo", lands: "Case inbox" },
  { key: "staff-finance", label: "Finance Office", email: "finance@north.demo", lands: "Case inbox and notices" },
  { key: "staff-helpdesk", label: "Student Helpdesk", email: "helpdesk@north.demo", lands: "Unclear and overdue cases" },
  { key: "admin-north", label: "North Campus admin", email: "admin@north.demo", lands: "Admin console" },
  { key: "admin-riverside", label: "Riverside Campus admin", email: "admin@riverside.demo", lands: "Admin console, second campus" },
];

const REASONS: Record<string, { tone: "info" | "ok"; text: string }> = {
  signed_out: { tone: "info", text: "Sign in to open that page." },
  forbidden: { tone: "info", text: "Your account can't open that page. Sign in with an account that has access." },
  failed: { tone: "info", text: "Sign-in didn't work. Try again in a moment." },
  signed_out_done: { tone: "ok", text: "You're signed out." },
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reason?: string; next?: string }> }) {
  const { reason, next } = await searchParams;
  const msg = reason ? REASONS[reason] : undefined;
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-line bg-surface/80">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-5 sm:px-8 xl:px-12">
          <Brand />
        </div>
      </header>

      <main id="main" className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-10 px-4 py-10 sm:py-16 md:grid-cols-2">
        <section className="ca-rise min-w-0">
          <h1 className="text-[28px] font-bold tracking-tight">Staff and admin sign in</h1>
          <p className="mt-2 text-ink-2">Your account decides where you land: office staff go to their case inbox, campus admins to the admin console.</p>
          {msg ? (
            <p role="status" className={msg.tone === "ok" ? "mt-5 flex items-center gap-2 rounded-lg border border-ok/30 bg-ok-soft px-3 py-2 text-sm text-ok" : "mt-5 flex items-center gap-2 rounded-lg border border-info-line bg-info-soft px-3 py-2 text-sm text-info"}>
              {msg.tone === "ok" ? <CheckCircle2 className="size-4 shrink-0" aria-hidden /> : <Info className="size-4 shrink-0" aria-hidden />} {msg.text}
            </p>
          ) : null}
          <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <SignInForm next={next} />
          </div>
          <p className="mt-5 text-[15px] text-ink-2">
            A student?{" "}
            <Link href="/signin/student" className="ca-nudge inline-flex items-center gap-1 font-medium text-accent hover:underline">
              Student sign in or guest <ArrowRight className="size-4" aria-hidden />
            </Link>
          </p>
        </section>

        <section className="ca-rise min-w-0" style={{ ["--i" as string]: 2 }} aria-labelledby="demo-accounts">
          <h2 id="demo-accounts" className="text-[17px] font-semibold">Demo accounts</h2>
          <p className="mt-1 text-sm text-ink-2">For evaluators: sign in with one tap. Each account sees only its own campus.</p>
          <ul className="mt-4 grid grid-cols-1 gap-2">
            {DEMO.map((d) => (
              <li key={d.key}>
                <form action={signInPersona.bind(null, d.key)}>
                  <button type="submit" className="ca-press ca-nudge flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left hover:border-accent-line hover:bg-accent-soft">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{d.label}</span>
                      <span className="block truncate text-[13px] text-ink-3">{d.email} · {d.lands}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
