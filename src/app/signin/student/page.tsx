import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { signInPersona } from "@/app/actions/persona";
import type { PersonaKey } from "@/server/auth/session";
import { Brand } from "@/components/shell/Brand";
import { GuestPicker } from "@/components/kit/GuestPicker";
import { SignInForm } from "../SignInForm";

export const metadata: Metadata = {
  title: "Student sign in",
  description: "Sign in with your Kestrel college email. Your email tells CampusAssist which campus you're on.",
};

const DEMO: { key: PersonaKey; label: string; email: string }[] = [
  { key: "student-north", label: "Aarav, North Campus", email: "aarav@north.kestrel.example" },
  { key: "student-riverside", label: "Kavya, Riverside Campus", email: "kavya@riverside.kestrel.example" },
];

export default async function StudentSignIn({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-line bg-surface/80">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-5 sm:px-8 xl:px-12">
          <Brand />
          <Link href="/signin" className="ca-press ml-auto inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-medium text-ink-2 hover:bg-sunk hover:text-ink">
            Staff sign in
          </Link>
        </div>
      </header>

      <main id="main" className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-10 px-4 py-10 sm:py-16 md:grid-cols-2">
        <section className="ca-rise min-w-0">
          <h1 className="text-[28px] font-bold tracking-tight">Student sign in</h1>
          <p className="mt-2 text-ink-2">Use your college email. It tells us your campus, so you land on the right help page.</p>
          {reason === "failed" ? (
            <p role="status" className="mt-5 flex items-center gap-2 rounded-lg border border-info-line bg-info-soft px-3 py-2 text-sm text-info">
              <Info className="size-4 shrink-0" aria-hidden /> Sign-in didn&apos;t work. Try again in a moment.
            </p>
          ) : null}
          <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <SignInForm student />
          </div>
          <div className="mt-8">
            <p className="mb-3 text-[15px] text-ink-2">No college email with you?</p>
            <GuestPicker />
          </div>
        </section>

        <section className="ca-rise min-w-0" style={{ ["--i" as string]: 2 }} aria-labelledby="demo-students">
          <h2 id="demo-students" className="text-[17px] font-semibold">Demo students</h2>
          <p className="mt-1 text-sm text-ink-2">For evaluators: sign in with one tap. Each lands on their own campus.</p>
          <ul className="mt-4 grid grid-cols-1 gap-2">
            {DEMO.map((d) => (
              <li key={d.key}>
                <form action={signInPersona.bind(null, d.key)}>
                  <button type="submit" className="ca-press ca-nudge flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left hover:border-accent-line hover:bg-accent-soft">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{d.label}</span>
                      <span className="block truncate text-[13px] text-ink-3">{d.email}</span>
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
