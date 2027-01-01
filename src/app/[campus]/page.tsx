import { redirect } from "next/navigation";

export default async function CampusHome({ params }: { params: Promise<{ campus: string }> }) {
  const { campus } = await params;
  redirect(`/${campus}/ask`);
}
