/** Student college email domains. The domain alone says which campus a student belongs to. */
export const STUDENT_DOMAINS: Record<string, { slug: string; name: string }> = {
  "north.kestrel.example": { slug: "north", name: "North Campus" },
  "riverside.kestrel.example": { slug: "riverside", name: "Riverside Campus" },
};

export function campusForEmail(email: string): { slug: string; name: string } | null {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return STUDENT_DOMAINS[domain] ?? null;
}
