import Link from "next/link";
import { Crest } from "./Crest";
import { ThemeToggle } from "@/components/kit/ThemeToggle";
import { CookieNote } from "@/components/kit/CookieNote";

const REPO = "https://github.com/atharvkochar/campusassist-ai";

/** Footer for the public pages. Contact details are the fictional campus helpdesk. */
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface" data-print="hide">
      <div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-10 sm:px-8 xl:px-12 text-sm sm:grid-cols-3">
        <div>
          <p className="flex items-center gap-2.5 font-semibold">
            <Crest className="size-9" /> Kestrel University
          </p>
          <p className="mt-3 max-w-[34ch] text-ink-3">CampusAssist answers from the university&apos;s approved notices, with the source for every line.</p>
          <ThemeToggle className="mt-5 w-fit" />
        </div>
        <nav aria-label="Footer" className="grid gap-2">
          <Link className="w-fit text-ink-2 hover:text-accent" href="/north/ask">Ask North Campus</Link>
          <Link className="w-fit text-ink-2 hover:text-accent" href="/riverside/ask">Ask Riverside Campus</Link>
          <Link className="w-fit text-ink-2 hover:text-accent" href="/signin">Staff and admin sign in</Link>
          <a className="w-fit text-ink-2 hover:text-accent" href={REPO} target="_blank" rel="noreferrer">Source code</a>
        </nav>
        <div className="grid content-start gap-2">
          <p className="text-ink-3">North Campus student helpdesk</p>
          <a className="w-fit text-ink-2 hover:text-accent" href="tel:04055501100">040-5550-1100</a>
          <a className="w-fit text-ink-2 hover:text-accent" href="mailto:helpdesk@north.kestrel.example">helpdesk@north.kestrel.example</a>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1440px] px-5 py-4 sm:px-8 xl:px-12 text-[13px] text-ink-3">
          © {new Date().getFullYear()} CampusAssist. Kestrel University and its notices are fictional demo data, built for the Chubb &ldquo;The Unforeseen&rdquo; AI Case Competition.
        </p>
      </div>
      <CookieNote />
    </footer>
  );
}
