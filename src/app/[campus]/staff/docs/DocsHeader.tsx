import { LogOut } from "lucide-react";
import type { Campus } from "@/server/platform/campus";
import { signOut } from "@/app/actions/persona";
import { Header } from "@/components/shell/Header";
import { Button } from "@/components/ui/primitives";

export function DocsHeader({ campus, viewerName, isAdmin }: { campus: Campus; viewerName: string; isAdmin: boolean }) {
  const nav = [
    { href: `/${campus.slug}/staff`, label: "Case inbox" },
    { href: `/${campus.slug}/staff/docs`, label: "Notices", active: true },
    ...(isAdmin ? [{ href: `/${campus.slug}/admin`, label: "Admin" }] : []),
  ];
  return (
    <Header
      campusName={`${campus.shortName} Campus`}
      accent={campus.accent}
      area="Notices"
      who={viewerName}
      nav={nav}
      right={
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            <LogOut className="size-4" aria-hidden /> <span className="sr-only">Sign out</span>
          </Button>
        </form>
      }
    />
  );
}
