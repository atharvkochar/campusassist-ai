import { formatIst } from "@/server/platform/clock";
import type { DocFlag } from "@/server/modules/ingestion/documents";
import { Badge, type Tone } from "./ui";

const CHIP: Record<DocFlag, { tone: Tone; label: string }> = {
  live: { tone: "ok", label: "Live" },
  scheduled: { tone: "info", label: "Scheduled" },
  expired: { tone: "danger", label: "Expired" },
  superseded: { tone: "neutral", label: "Superseded" },
  expiring: { tone: "warn", label: "Expiring" },
  review_overdue: { tone: "warn", label: "Review overdue" },
  conflict: { tone: "warn", label: "Conflict" },
  undated: { tone: "warn", label: "Undated" },
  draft: { tone: "info", label: "Draft waiting for approval" },
  rejected: { tone: "neutral", label: "Rejected" },
  archived: { tone: "neutral", label: "Archived" },
};

export function DocChips({ flags, effectiveFrom, effectiveTo, conflictsWith = [] }: { flags: DocFlag[]; effectiveFrom?: string | null; effectiveTo?: string | null; conflictsWith?: string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => {
        let label = CHIP[f].label;
        if (f === "scheduled" && effectiveFrom) label = `Scheduled · from ${formatIst(effectiveFrom)}`;
        if (f === "expiring" && effectiveTo) label = `Expiring ${formatIst(effectiveTo)}`;
        return (
          <Badge key={f} tone={CHIP[f].tone} className={f === "conflict" ? "cursor-help" : undefined}>
            <span title={f === "conflict" && conflictsWith.length ? `Disagrees with ${conflictsWith.join(", ")}` : undefined}>{label}</span>
          </Badge>
        );
      })}
    </span>
  );
}
