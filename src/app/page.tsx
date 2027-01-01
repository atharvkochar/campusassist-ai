import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, Send } from "lucide-react";
import { Brand } from "@/components/shell/Brand";
import { SiteFooter } from "@/components/shell/SiteFooter";

export const metadata: Metadata = {
  title: { absolute: "CampusAssist: ask your campus, see the notice it came from" },
  description: "Students ask about fees, hostel, exams and scholarships and get answers quoted from approved notices. No sign-in needed.",
};

const LINES = ["Ask your campus anything.", "See the notice it came from."];
const WRAP = "mx-auto w-full max-w-[1440px] px-5 sm:px-8 xl:px-12";

export default function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface/80 backdrop-blur">
        <div className={`${WRAP} flex h-16 items-center gap-4`}>
          <Brand />
          <Link href="/signin" className="ca-press ml-auto inline-flex min-h-11 items-center rounded-lg px-3 text-[15px] font-medium text-ink-2 hover:bg-sunk hover:text-ink">
            Staff sign in
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className={`${WRAP} grid items-center gap-x-12 gap-y-12 pt-12 pb-16 sm:pt-20 lg:grid-cols-12 lg:pb-24`}>
          <div className="lg:col-span-7">
            <h1 className="text-[clamp(40px,3.9vw,68px)] font-semibold leading-[1] tracking-[-0.03em] text-balance [font-stretch:88%]">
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
              <Link
                href="/north/ask"
                className="ca-press ca-nudge inline-flex min-h-14 items-center gap-2.5 rounded-2xl bg-accent px-7 text-[17px] font-semibold text-accent-ink shadow-card hover:bg-accent-strong"
              >
                Ask a question <ArrowRight className="size-5" aria-hidden />
              </Link>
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
                <blockquote className="mt-auto rounded-xl border border-line bg-paper p-5">
                  <p className="font-serif text-[19px] leading-[1.55]">
                    The hostel fee for AC triple sharing is <mark className="ca-mark">₹62,000 per semester</mark>.
                  </p>
                  <footer className="mt-3 text-[13px] text-ink-3">Hostel Fee Circular 2026-27, Finance Office</footer>
                </blockquote>
              </Tile>
              <Tile className="lg:col-span-5" title="Dates and amounts are checked" body="Each date, fee and percentage is matched against the notice before you see it. You're warned when notices disagree or have expired.">
                <ul className="mt-auto flex flex-wrap gap-2" aria-label="Examples of checked facts">
                  {["₹62,000", "20 Jan 2027", "75% attendance", "11:59 PM IST"].map((f) => (
                    <li key={f} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[14px] tabular">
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
      </main>

      <SiteFooter />
    </div>
  );
}

function Tile({ title, body, className, children }: { title: string; body: string; className?: string; children: React.ReactNode }) {
  return (
    <article className={`squircle flex flex-col gap-6 border border-line bg-paper/60 p-6 sm:p-7 ${className ?? ""}`}>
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
      <div className="squircle ca-sweep border border-line bg-surface p-5 shadow-card sm:p-7">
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
        <div className="mt-6 rounded-xl border border-line bg-paper p-4">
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
