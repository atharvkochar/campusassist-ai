"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { Button, inputClass } from "@/components/ui/primitives";
import type { ChainResult, Probe } from "@/server/modules/admin/service";
import { Badge } from "./ui";

async function post<T>(campus: string, op: string): Promise<T> {
  const res = await fetch(`/api/v1/t/${campus}/admin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.user_message ?? "That didn't work. Please try again.");
  return json as T;
}

/** "Verify integrity" on the real chain and "Simulate tamper" on a shadow copy. */
export function ChainTools({ campus }: { campus: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [verify, setVerify] = useState<ChainResult | null>(null);
  const [tamper, setTamper] = useState<ChainResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();

  const run = async (op: "verify" | "tamper") => {
    setBusy(op);
    setErr(null);
    try {
      const r = await post<ChainResult>(campus, op);
      if (op === "verify") setVerify(r);
      else setTamper(r);
      router.refresh(); // the action itself is audited; show the new row
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => run("verify")} disabled={busy !== null}>
          <ShieldCheck className="size-4" aria-hidden /> {busy === "verify" ? "Checking…" : "Verify integrity"}
        </Button>
        <Button onClick={() => run("tamper")} disabled={busy !== null}>
          <ShieldAlert className="size-4" aria-hidden /> {busy === "tamper" ? "Running…" : "Simulate tamper"}
        </Button>
      </div>
      {verify ? (
        <p role="status" className={verify.ok ? "rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok" : "rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"}>
          {verify.ok
            ? `Chain intact. All ${verify.checked} entries re-hashed and linked.`
            : `Tampering detected: entry #${verify.firstBadSeq} (row id ${verify.firstBadId}) doesn't match its hash. ${verify.checked} entries checked.`}
        </p>
      ) : null}
      {tamper ? (
        <p role="status" className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
          {tamper.ok
            ? "The edited copy still verified. That should not happen; check the chain function."
            : `On a shadow copy, entry #${tamper.tamperedSeq} was edited outside the app. The verifier flagged the first bad row: #${tamper.firstBadSeq} (row id ${tamper.firstBadId}). The real audit log was not touched.`}
        </p>
      ) : null}
      {err ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p> : null}
    </div>
  );
}

/** Runs the cross-tenant probes as a North persona through RLS. */
export function IsolationTest({ campus }: { campus: string }) {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<{ ok: boolean; persona: string; target: string; probes: Probe[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      setR(await post(campus, "isolation"));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <Button variant="primary" onClick={run} disabled={busy}>
        {busy ? "Running…" : "Run isolation self-test"}
      </Button>
      {r ? (
        <div role="status" className="space-y-2">
          <p className={r.ok ? "text-ok" : "text-danger"}>
            <strong>{r.ok ? "0 rows leaked." : "Leak detected."}</strong> Signed in as {r.persona} and tried to read {r.target} data through the database&apos;s row-level security.
          </p>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {r.probes.map((p) => (
              <li key={p.probe} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>{p.probe}</span>
                <Badge tone={p.rows === 0 ? "ok" : "danger"}>{p.detail}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {err ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p> : null}
    </div>
  );
}

/** Campus switcher, shown only to admins of more than one campus. */
export function CampusSwitcher({ current, campuses, panel }: { current: string; campuses: { slug: string; shortName: string }[]; panel: string }) {
  const router = useRouter();
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span className="sr-only">Campus</span>
      <select
        className={`${inputClass} !w-auto !py-1.5`}
        value={current}
        onChange={(e) => router.push(`/${e.target.value}/admin?panel=${panel}`)}
      >
        {campuses.map((c) => (
          <option key={c.slug} value={c.slug}>
            {c.shortName}
          </option>
        ))}
      </select>
    </label>
  );
}
