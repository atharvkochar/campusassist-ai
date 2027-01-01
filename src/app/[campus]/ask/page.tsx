import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getStudent } from "@/server/auth/session";
import { getCampus, getDepartments, noticesUpdatedAt } from "@/server/platform/campus";
import demoQuestions from "../../../../seed/demo-questions.json";
import { AskClient } from "./AskClient";

export async function generateMetadata({ params }: { params: Promise<{ campus: string }> }): Promise<Metadata> {
  const campus = await getCampus((await params).campus);
  return { title: campus ? `Ask · ${campus.shortName}` : "Ask" };
}

export default async function AskPage({ params }: { params: Promise<{ campus: string }> }) {
  const campus = await getCampus((await params).campus);
  if (!campus) notFound();
  // a signed-in student's email decides their campus
  const student = await getStudent().catch(() => null);
  if (student && student.campus !== campus.slug) redirect(`/${student.campus}/ask`);
  const [depts, updatedAt] = await Promise.all([getDepartments(campus), noticesUpdatedAt(campus).catch(() => null)]);
  const chips = ((demoQuestions as Record<string, string[]>)[campus.slug] ?? []).slice(0, 6);
  return (
    <AskClient
      campus={{ slug: campus.slug, name: campus.name, shortName: campus.shortName, accent: campus.accent, isDemo: campus.isDemo }}
      departments={depts.map((d) => ({ slug: d.slug, name: d.name, slaHours: d.slaHours }))}
      chips={chips}
      updatedAt={updatedAt}
      student={student ? { name: student.name } : null}
      helpdesk={(() => {
        const h = depts.find((d) => d.slug === "helpdesk") ?? depts.find((d) => d.isDefault);
        return h ? { name: h.name, phone: h.phone, email: h.email, hours: h.hours } : null;
      })()}
    />
  );
}
