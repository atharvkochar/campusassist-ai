import type { SearchItem } from "@/components/kit/SiteSearch";
import demo from "../../seed/demo-questions.json";

export const FAQ: { q: string; a: string }[] = [
  { q: "Do I need to sign in?", a: "Sign in with your college email and you land on your own campus. Or continue as a guest and pick your campus. Staff and admins sign in separately." },
  { q: "Where do the answers come from?", a: "Only from notices the university has approved. Each line links to the notice it came from, so you can read the original." },
  { q: "What if no notice covers my question?", a: "CampusAssist says it doesn't know instead of guessing, and offers to send your question to the office that owns it. You get a case number to track the reply." },
  { q: "Can I ask in Hindi or Hinglish?", a: "Yes. Type the way you'd ask a senior. Answers come in English because the notices are in English." },
  { q: "What if I'm going through something difficult?", a: "Tell it. CampusAssist shows the campus counselling and emergency contacts straight away, before anything else." },
  { q: "What does it store about me?", a: "One cookie with a random ID, so the cases you raise stay visible to you, and your sign-in if you use one. No ads, no tracking." },
];

const PAGES: SearchItem[] = [
  { title: "Ask North Campus", hint: "Fees, exams, hostel, scholarships", href: "/north/ask", kind: "page" },
  { title: "Ask Riverside Campus", hint: "Answers from Riverside notices", href: "/riverside/ask", kind: "page" },
  { title: "My cases", hint: "Questions you sent to an office", href: "/north/cases", kind: "page" },
  { title: "Student sign in", hint: "Use your college email", href: "/signin/student", kind: "page" },
  { title: "Staff and admin sign in", hint: "Inbox, notices and campus settings", href: "/signin", kind: "page" },
  { title: "Side-by-side demo", hint: "Student and admin views together", href: "/demo", kind: "page" },
  { title: "Pitch deck", hint: "Round 1 slides", href: "/deck", kind: "page" },
];

export function searchItems(campus = "north"): SearchItem[] {
  const qs = ((demo as Record<string, string[]>)[campus] ?? []).map((q) => ({ title: q, hint: "Common question", href: `/${campus}/ask?q=${encodeURIComponent(q)}`, kind: "question" as const }));
  return [...PAGES, ...FAQ.map((f) => ({ title: f.q, hint: f.a, href: "/#faq", kind: "faq" as const })), ...qs];
}
