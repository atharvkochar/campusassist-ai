import { createHash } from "node:crypto";
import { addDays, formatIst } from "../src/server/platform/clock";

export type Front = {
  id: string;
  title: string;
  office: string;
  department: string;
  topic_key: string;
  visibility: "public" | "staff";
  doc_type: string;
  effective_from?: number | null;
  effective_to?: number | null;
  review_due?: number | null;
  supersedes?: string | null;
  url?: string;
};

/** Replace {{T+19}} / {{T-3}} / {{T}} with "20 Jan 2027" relative to seed day T (YYYY-MM-DD, IST). */
export function renderDates(text: string, T: string): string {
  return text.replace(/\{\{\s*T\s*([+-]\s*\d+)?\s*\}\}/g, (_, off) => formatIst(addDays(T, off ? Number(off.replace(/\s/g, "")) : 0)));
}

export const offsetDate = (T: string, off: number | null | undefined) =>
  off === null || off === undefined ? null : addDays(T, off);

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export type Chunk = { ord: number; heading: string; content: string };

/**
 * Split markdown by headings into ~1,600-char chunks (≈400 tokens) with ~250-char overlap.
 * Every chunk's heading carries the document title so retrieval + citations stay self-explanatory.
 */
export function chunkMarkdown(title: string, body: string, maxChars = 1600, overlap = 250): Chunk[] {
  const sections: { heading: string; text: string }[] = [];
  let cur = { heading: title, text: "" };
  for (const line of body.split(/\r?\n/)) {
    const m = /^#{1,4}\s+(.*)$/.exec(line);
    if (m) {
      if (cur.text.trim()) sections.push(cur);
      const h = m[1].trim();
      cur = { heading: h === title ? title : `${title} — ${h}`, text: "" };
    } else {
      cur.text += line + "\n";
    }
  }
  if (cur.text.trim()) sections.push(cur);

  const out: Chunk[] = [];
  for (const s of sections) {
    const text = s.text.replace(/\n{3,}/g, "\n\n").trim();
    if (text.length <= maxChars) {
      out.push({ ord: out.length, heading: s.heading, content: text });
      continue;
    }
    const paras = text.split(/\n\n/);
    let buf = "";
    for (const p of paras) {
      if ((buf + "\n\n" + p).length > maxChars && buf) {
        out.push({ ord: out.length, heading: s.heading, content: buf.trim() });
        buf = buf.slice(Math.max(0, buf.length - overlap)) + "\n\n" + p;
      } else {
        buf = buf ? buf + "\n\n" + p : p;
      }
    }
    if (buf.trim()) out.push({ ord: out.length, heading: s.heading, content: buf.trim() });
  }
  return out;
}

let extractor: ((t: string, o: object) => Promise<{ data: Float32Array }>) | null = null;

/** gte-small, mean pooled + L2 normalised: the same model the `embed` Edge Function serves. */
export async function embedLocal(text: string): Promise<number[]> {
  if (!extractor) {
    const { pipeline } = await import("@huggingface/transformers");
    extractor = (await pipeline("feature-extraction", "Supabase/gte-small", { dtype: "fp32" })) as never;
  }
  const out = await extractor!(text, { pooling: "mean", normalize: true });
  return Array.from(out.data);
}
