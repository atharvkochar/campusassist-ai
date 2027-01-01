import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, Plus, Send } from "lucide-react";
import { Brand } from "@/components/shell/Brand";
import { Crest } from "@/components/shell/Crest";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { Magnetic } from "@/components/kit/Magnetic";
import { SiteSearch } from "@/components/kit/SiteSearch";
import { ThemeToggle } from "@/components/kit/ThemeToggle";
import { FAQ, searchItems } from "@/lib/siteSearch";

export const metadata: Metadata = {
  title: { absolute: "CampusAssist for Kestrel University: ask, and see the notice it came from" },
  description: "Students ask about fees, hostel, exams and scholarships and get answers quoted from approved notices. No sign-in needed.",
};

const LINES = ["Ask Kestrel about fees and exams.", "See the notice every answer came from."];
const WRAP = "mx-auto w-full max-w-[1440px] px-5 sm:px-8 xl:px-12";

export default function Landing() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-line bg-surface/80 backdrop-blur">
        <div className={`${WRAP} flex h-16 items-center gap-4`}>
          <Brand />
          <span aria-hidden className="hidden h-7 w-px bg-line-2 sm:block" />
          <span className="hidden items-center gap-2 text-[14px] text-ink-2 sm:flex">
            <Crest className="size-7" /> Kestrel University
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <SiteSearch items={searchItems()} />
            <span className="hidden md:block">
              <ThemeToggle />
            </span>
            <Link href="/signin" className="ca-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-medium text-ink-2 hover:bg-sunk hover:text-ink">
              Staff sign in
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        <section className={`${WRAP} grid items-center gap-x-12 gap-y-12 pt-12 pb-16 sm:pt-20 lg:grid-cols-12 lg:pb-24`}>
          <div className="lg:col-span-7">
            <h1 className="text-[clamp(38px,3.6vw,62px)] font-semibold leading-[1.02] tracking-[-0.03em] text-balance [font-stretch:88%]">
              {LINES.map((l, i) => (
                <span key={l} className="ca-line" style={{ ["--i" as string]: i }}>
                  <span>{l}</span>
                </span>
              ))}
            </h1>
            <p className="ca-rise mt-6 max-w-[34rem] text-[18px] leading-relaxed text-ink-2" style={{ ["--i" as string]: 4 }}>
              Fees, hostel, exams, scholarships and transport, answered from your university&apos;s approved notices. In English or Hinglish, on your phone, without signing in.
            </p>
            <div className="ca-rise mt-9 flex flex-wrap items-center gap-x-6 gap-y-3" style={{ ["--i" as string]: 6 }}>
              <Magnetic>
                <Link
                  href="/north/ask"
                  className="ca-press ca-nudge inline-flex min-h-14 items-center rounded-2xl bg-accent px-7 text-[17px] font-semibold text-accent-ink shadow-[0_12px_28px_-12px_var(--accent-glow)] hover:bg-accent-strong"
                >
                  <span className="ca-magnet-label gap-2.5">
                    Ask a question <ArrowRight className="size-5" aria-hidden />
                  </span>
                </Link>
              </Magnetic>
              <Link href="/riverside/ask" className="ca-nudge inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-ink-2 hover:text-ink">
                At Riverside Campus? Ask there <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>

          <AnswerPreview />
        </section>

        <section aria-labelledby="how" className="border-t border-line bg-surface">
          <div className={`${WRAP} py-16 lg:py-20`}>
            <h2 id="how" className="max-w-xl text-[clamp(24px,2.4vw,34px)] font-semibold leading-tight tracking-[-0.02em] [font-stretch:92%]">
              How it keeps answers honest
            </h2>
            <div className="mt-10 grid gap-4 lg:grid-cols-12">
              <Tile className="lg:col-span-7" title="Every line has a source" body="Answers quote approved notices and link to them. If no notice covers it, CampusAssist says so instead of guessing.">
                <blockquote className="mt-auto rounded-xl bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
                  <p className="ca-hang font-serif text-[19px] leading-[1.55]">
                    &ldquo;The hostel fee for AC triple sharing is <mark className="ca-mark">₹62,000 per semester</mark>.&rdquo;
                  </p>
                  <footer className="mt-3 text-[13px] text-ink-3">Hostel Fee Circular 2026-27, Finance Office</footer>
                </blockquote>
              </Tile>
              <Tile className="lg:col-span-5" title="Dates and amounts are checked" body="Each date, fee and percentage is matched against the notice before you see it. You're warned when notices disagree or have expired.">
                <ul className="mt-auto flex flex-wrap gap-2" aria-label="Examples of checked facts">
                  {["₹62,000", "20 Jan 2027", "75% attendance", "11:59 PM IST"].map((f) => (
                    <li key={f} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[14px] tabular shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
                      <Check className="size-3.5 text-ok" aria-hidden /> {f}
                    </li>
                  ))}
                </ul>
              </Tile>
              <Tile className="lg:col-span-12 lg:flex-row lg:items-end lg:justify-between" title="The right office takes over" body="Questions about your own record, or decisions only staff can make, become a tracked case for the office that owns them.">
                <div className="mt-auto flex flex-wrap items-center gap-3 text-[14px] lg:mt-0 lg:justify-end">
                  <span className="inline-flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-1.5 font-medium text-accent">
                    <Send className="size-4" aria-hidden /> Sent to the Scholarship Cell
                  </span>
                  <span className="tabular text-ink-2">Case SCH-00433, reply due in 2 days</span>
                </div>
              </Tile>
            </div>
          </div>
        </section>

        <section aria-labelledby="faq" className="scroll-mt-4">
          <div className={`${WRAP} grid gap-8 py-16 lg:grid-cols-12 lg:py-20`}>
            <h2 id="faq" className="text-[clamp(24px,2.4vw,34px)] font-semibold leading-tight tracking-[-0.02em] [font-stretch:92%] lg:col-span-4">
              Questions students ask first
            </h2>
            <div className="lg:col-span-8">
              {FAQ.map((f) => (
                <details key={f.q} className="ca-faq group border-b border-line">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-medium hover:text-accent">
                    {f.q}
                    <Plus className="ca-chev size-5 shrink-0 text-ink-3" aria-hidden />
                  </summary>
                  <p className="max-w-[62ch] pb-5 text-[16px] leading-relaxed text-ink-2">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function Tile({ title, body, className, children }: { title: string; body: string; className?: string; children: React.ReactNode }) {
  return (
    <article className={`flex flex-col gap-6 rounded-[36px] bg-paper p-6 ${className ?? ""}`}>
      <div>
        <h3 className="text-[18px] font-semibold">{title}</h3>
        <p className="mt-1.5 max-w-[46ch] text-[15.5px] leading-relaxed text-ink-2">{body}</p>
      </div>
      {children}
    </article>
  );
}

/** A still of the real answer card, in markup so it stays crisp and matches the product. */
function AnswerPreview() {
  return (
    <figure className="ca-rise lg:col-span-5" style={{ ["--i" as string]: 3 }} aria-label="Example answer">
      <div className="ca-sweep rounded-[36px] border border-line bg-surface p-6 shadow-card">
        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] text-accent-ink">How much is the AC triple hostel fee?</p>
        <div className="mt-6">
          <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-ok">
            <BadgeCheck className="size-4" aria-hidden /> Checked against 1 notice
          </p>
          <p className="mt-2 text-[17px] leading-relaxed">
            The hostel fee for AC triple sharing is <mark className="ca-mark">₹62,000 per semester</mark>, plus the mess fee.
            <span className="ml-1.5 inline-grid size-5 place-items-center rounded bg-accent-soft align-[2px] text-[11px] font-semibold text-accent">1</span>
          </p>
        </div>
        <div className="mt-6 rounded-xl bg-paper p-4">
          <p className="flex items-center gap-2 text-[13px] text-ink-3">
            <span className="grid size-5 place-items-center rounded bg-accent text-[11px] font-semibold text-accent-ink">1</span>
            Finance Office
            <span className="ml-auto rounded-full bg-ok-soft px-2 py-0.5 text-[12px] font-medium text-ok">In effect</span>
          </p>
          <p className="mt-1.5 text-[14.5px] font-medium">Hostel Fee Circular 2026-27 (Even Semester)</p>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[13px] text-ink-3">An answer as students see it, with its source.</figcaption>
    </figure>
  );
}
