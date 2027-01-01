// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { parseSSE } from "@/lib/sse-client";
import { AnswerBlocks } from "@/components/answer/AnswerBlocks";
import type { Source } from "@/server/modules/answer/contract";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      chunks.forEach((x) => c.enqueue(enc.encode(x)));
      c.close();
    },
  });
}

describe("sse client", () => {
  it("yields events in order from a stream split mid-line and mid-UTF-8 char", async () => {
    const full = 'event: meta\ndata: {"traceId":"t1"}\n\n: ping\n\nevent: status\ndata: {"text":"₹ Searching"}\n\nevent: done\ndata: {"ok":true}\n\n';
    const bytes = new TextEncoder().encode(full);
    // split into 7-byte slices (cuts lines and the 3-byte ₹ in pieces)
    const slices: Uint8Array[] = [];
    for (let i = 0; i < bytes.length; i += 7) slices.push(bytes.slice(i, i + 7));
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        slices.forEach((s) => c.enqueue(s));
        c.close();
      },
    });
    const got = [];
    for await (const e of parseSSE(stream)) got.push(e);
    expect(got.map((e) => e.event)).toEqual(["meta", "status", "done"]);
    expect(JSON.parse(got[1].data).text).toBe("₹ Searching");
  });

  it("handles CRLF line endings and a final event without trailing blank line", async () => {
    const got = [];
    for await (const e of parseSSE(streamOf(["event: a\r\ndata: 1\r\n\r\nevent: b\r\n", "data: 2"]))) got.push(e);
    expect(got).toEqual([
      { event: "a", data: "1" },
      { event: "b", data: "2" },
    ]);
  });
});

describe("answer blocks", () => {
  const src = (n: number): Source => ({ n, docId: `d${n}`, versionId: `v${n}`, slug: `s${n}`, title: `Doc ${n}`, office: "Finance Office", heading: null, quote: "q", url: null, effectiveFrom: null, effectiveTo: null, reviewDue: null, lifecycle: "in_effect", version: 1 });

  it("drops citation chips that point at sources that don't exist", () => {
    render(<AnswerBlocks blocks={[{ type: "p", text: "Due by 20 Jan 2027.", cites: [1, 9] }]} sources={[src(1)]} onCite={() => {}} />);
    expect(screen.getByRole("button", { name: /source 1/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /source 9/i })).toBeNull();
  });

  it("renders model text as text, never as HTML", () => {
    const { container } = render(<AnswerBlocks blocks={[{ type: "p", text: '<img src=x onerror="alert(1)"> **bold**', cites: [] }]} sources={[]} onCite={() => {}} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img src=x");
  });
});
