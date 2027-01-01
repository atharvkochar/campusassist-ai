"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";

export function ApproveButton({ campus, versionId }: { campus: string; versionId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  async function approve() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/v1/t/${campus}/docs/${versionId}/approve`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.user_message ?? "Approval failed. Please try again.");
      const n = json.affectedQuestions?.length ?? 0;
      setMsg({ ok: true, text: `Published v${json.version}. ${n ? `${n} cached answer${n > 1 ? "s" : ""} that relied on the old text ${n > 1 ? "were" : "was"} cleared and will be refreshed.` : "No cached answers needed refreshing."}` });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="primary" onClick={approve} disabled={busy}>
        {busy ? "Publishing…" : "Approve and publish"}
      </Button>
      {msg ? (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok" : "rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"}>
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
