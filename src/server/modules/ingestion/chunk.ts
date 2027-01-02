/** Shared by the seed script and runtime ingestion, so seeded and uploaded documents are split the same way. */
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
    // a paragraph longer than a chunk (PDF text often has no blank lines) is split at sentence ends
    const paras = text.split(/\n\n/).flatMap((p) => (p.length > maxChars ? p.split(/(?<=[.!?])\s+(?=[A-Z0-9])/) : [p]));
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
