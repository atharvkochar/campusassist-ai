import "server-only";
import { IngestError } from "./errors";

export const MAX_BYTES = 10 * 1024 * 1024;
const TEXT_EXT = /\.(md|markdown|txt)$/i;
const PDF_EXT = /\.pdf$/i;

/**
 * File → plain text. The extension says what the uploader claims; the bytes must agree (magic-byte check):
 * a PDF must start with `%PDF-`, a text file must be valid UTF-8 with no NUL bytes.
 */
export async function extractText(bytes: Uint8Array, filename: string): Promise<string> {
  if (bytes.byteLength > MAX_BYTES) throw new IngestError(413, "too_large", "That file is over 10 MB. Upload a smaller file, or paste the text.");
  if (!bytes.byteLength) throw new IngestError(422, "empty", "That file is empty.");

  if (PDF_EXT.test(filename)) {
    if (!startsWith(bytes, "%PDF-")) throw new IngestError(415, "bad_magic", "This file is named .pdf but isn't a PDF. Export it again as PDF, or paste the text.");
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    let text: string;
    try {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      text = (await pdfText(pdf, { mergePages: true })).text;
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/password/i.test(msg)) throw new IngestError(422, "encrypted", "This PDF is password-protected. Remove the password and upload it again.");
      throw new IngestError(422, "corrupt", "This PDF looks damaged and can't be read. Export it again, or paste the text.");
    }
    if (text.replace(/\s/g, "").length < 40) throw new IngestError(422, "no_text", "We couldn't read text in this PDF (it looks scanned). Upload a text PDF, or paste the text.");
    return pdfHeadings(text);
  }

  if (TEXT_EXT.test(filename)) {
    if (bytes.includes(0)) throw new IngestError(415, "bad_magic", "This file isn't plain text. Upload a .md, .txt or .pdf file.");
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
    } catch {
      throw new IngestError(415, "bad_encoding", "This text file isn't UTF-8. Save it as UTF-8 and upload it again, or paste the text.");
    }
  }

  throw new IngestError(415, "bad_type", "Upload a PDF, Markdown (.md) or text (.txt) file, up to 10 MB.");
}

function startsWith(bytes: Uint8Array, sig: string) {
  for (let i = 0; i < sig.length; i++) if (bytes[i] !== sig.charCodeAt(i)) return false;
  return true;
}

/**
 * PDF text comes back as layout lines with no markdown, so a multi-topic notice would be one long passage and its
 * later sections would never reach the answer. Mark section headings so the chunker splits per topic: a short line
 * (no closing punctuation) that starts a new block, followed by a full-width body line.
 */
export function pdfHeadings(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], prev = lines[i - 1] ?? "", next = lines[i + 1] ?? "";
    const heading =
      l.length >= 3 && l.length <= 80 && !/[.,;]$/.test(l) && /^[A-Z0-9]/.test(l) &&
      (!prev || /[.!?:]$/.test(prev) || prev.length <= 80) &&
      /^[A-Z0-9]/.test(next) && next.length >= 60;
    out.push(heading ? `\n## ${l}` : l);
  }
  return out.join("\n");
}
