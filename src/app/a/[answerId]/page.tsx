import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { serviceClient } from "@/server/platform/supabase";
import { getCampus } from "@/server/platform/campus";
import type { Answer } from "@/server/modules/answer/contract";
import { SharedAnswer } from "./SharedAnswer";

export const metadata: Metadata = { title: "Answer", robots: { index: false } };

/** Shareable, read-only record of exactly what a student was told, and from which notice versions. */
export default async function AnswerPage({ params }: { params: Promise<{ answerId: string }> }) {
  const { answerId } = await params;
  if (!/^[0-9a-z]{26}$/.test(answerId)) notFound();
  const { data } = await serviceClient().from("answers").select("payload, created_at").eq("id", answerId).maybeSingle();
  if (!data) notFound();
  const answer = data.payload as Answer;
  const campus = await getCampus(answer.campus);
  return <SharedAnswer answer={answer} createdAt={data.created_at} campus={{ slug: answer.campus, name: campus?.shortName ?? answer.campus, accent: campus?.accent ?? "#0f5e63" }} />;
}
