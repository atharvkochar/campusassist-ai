import type { CSSProperties, ReactNode } from "react";
import { Header } from "@/components/shell/Header";
import type { Campus } from "@/server/platform/campus";

export function StudentShell({ campus, active, children }: { campus: Campus; active: "cases" | "case"; children: ReactNode }) {
  return (
    <div data-campus className="min-h-svh" style={{ "--campus": campus.accent } as CSSProperties}>
      <Header
        campusName={`${campus.shortName} Campus`}
        accent={campus.accent}
        area="Student"
        nav={[
          { href: `/${campus.slug}/ask`, label: "Ask" },
          { href: `/${campus.slug}/cases`, label: "My cases", active: active === "cases" },
        ]}
      />
      <main id="main" className="mx-auto max-w-2xl px-4 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">{children}</main>
    </div>
  );
}
