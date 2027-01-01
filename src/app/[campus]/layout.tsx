import { notFound } from "next/navigation";
import { getCampus } from "@/server/platform/campus";

/** Every tenant-scoped page: unknown campus → 404; the campus accent becomes the --accent token for the subtree. */
export default async function CampusLayout({ children, params }: { children: React.ReactNode; params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const campus = await getCampus(slug);
  if (!campus) notFound();
  return <div data-campus style={{ ["--campus" as string]: campus.accent }}>{children}</div>;
}
