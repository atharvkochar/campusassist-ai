import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarCheck2, FileText, Send } from "lucide-react";
import { Brand } from "@/components/shell/Brand";
import { SiteFooter } from "@/components/shell/SiteFooter";

export const metadata: Metadata = {
  title: { absolute: "CampusAssist: ask your campus, see the notice it came from" },
  description: "Students ask about fees, hostel, exams and scholarships and get answers quoted from approved notices. No sign-in needed.",
};

const HEADLINE = "Ask your campus anything. See the notice it came from.";

const POINTS = [
  { Icon: FileText, title: "Every line has a source", body: "Answers quote approved notices and link to them. If no notice covers it, CampusAssist says so." },
  { Icon: CalendarCheck2, title: "Dates and amounts are checked", body: "Each date, fee and percentage is matched against the notice before you see it, with a warning if notices disagree or have expired." },
  { Icon: Send, title: "The right office takes over", body: "Questions about your own record, or decisions only staff can make, become a tracked case for the office that owns them." },
];

export default function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Brand />
          <Link href="/signin" className="ca-press ml-auto inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-sunk hover:text-ink">
            Staff sign in
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-12 pb-16 sm:pt-20 lg:grid-cols-12 lg:pb-24">
          <div className="lg:col-span-7">
            <h1 className="text-[34px] font-bold leading-[1.08] tracking-[-0.02em] text-balance sm:text-[52px]">
              {HEADLINE.split(" ").map((w, i) => (
                <span key={i} className="ca-rise inline-block" style={{ ["--i" as string]: i }}>
                  {w}&nbsp;
                </span>
              ))}
            </h1>
            <p className="ca-rise mt-5 max-w-xl text-[17px] leading-relaxed text-ink-2" style={{ ["--i" as string]: 9 }}>
              Fees, hostel, exams, scholarships and transport, answered from your university&apos;s approved notices. In English or Hinglish, on your phone, without signing in.
            </p>
            <div className="ca-rise mt-8 flex flex-wrap items-center gap-x-5 gap-y-3" style={{ ["--i" as string]: 11 }}>
              <Link
                href="/north/ask"
                className="ca-press ca-nudge inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-6 text-[16px] font-semibold text-accent-ink shadow-card hover:bg-[color-mix(in_srgb,var(--accent)_88%,black)]"
              >
                Ask a question <ArrowRight className="size-5" aria-hidden />
              </Link>
              <Link href="/riverside/ask" className="ca-nudge inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-ink-2 hover:text-accent">
                At Riverside Campus? Ask there <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>

          <AnswerPreview />
        </section>

        <section aria-labelledby="how" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <h2 id="how" className="text-[22px] font-semibold tracking-tight">How it keeps answers honest</h2>
            <ul className="mt-8 grid gap-8 md:grid-cols-3">
              {POINTS.map(({ Icon, title, body }) => (
                <li key={title}>
                  <span className="grid size-10 place-items-center rounded-lg bg-accent-soft text-accent">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1.5 text-[15px] text-ink-2">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/** A still of the real answer card, built in markup so it stays crisp and matches the product. */
function AnswerPreview() {
  return (
    <figure className="ca-rise lg:col-span-5" style={{ ["--i" as string]: 6 }} aria-label="Example answer">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] text-accent-ink">How much is the AC triple hostel fee?</p>
        <div className="mt-5">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-ok">
            <BadgeCheck className="size-4" aria-hidden /> Checked against 1 notice
          </p>
          <p className="mt-2 text-[15.5px] leading-relaxed">
            The hostel fee for AC triple sharing is <strong className="font-semibold">₹62,000 per semester</strong>, plus the mess fee.
            <span className="ml-1 inline-grid size-5 place-items-center rounded bg-accent-soft align-[1px] text-[11px] font-semibold text-accent">1</span>
          </p>
        </div>
        <div className="mt-5 rounded-xl border border-line bg-paper p-3.5">
          <p className="flex items-center gap-2 text-[13px] text-ink-3">
            <span className="grid size-5 place-items-center rounded bg-accent text-[11px] font-semibold text-accent-ink">1</span>
            Finance Office
            <span className="ml-auto rounded-full bg-ok-soft px-2 py-0.5 text-[12px] font-medium text-ok">In effect</span>
          </p>
          <p className="mt-1.5 text-[14px] font-medium">Hostel Fee Circular 2026-27 (Even Semester)</p>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[13px] text-ink-3">An answer as students see it, with its source.</figcaption>
    </figure>
  );
}
