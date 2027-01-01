import type { Answer, Source, StreamEvent } from "@/server/modules/answer/contract";

export type SSEEvent = { event: string; data: string };

/**
 * Minimal server-sent-events parser over a fetch body (EventSource can't POST or send headers, and it
 * auto-reconnects in ways that would re-ask the question). Handles chunks split mid-line / mid-UTF-8 and CRLF.
 */
export async function* parseSSE(stream: ReadableStream<Uint8Array>): AsyncGenerator<SSEEvent> {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let event = "message";
  let data: string[] = [];
  const line = function* (l: string): Generator<SSEEvent> {
    if (l === "") {
      if (data.length) yield { event, data: data.join("\n") };
      event = "message";
      data = [];
      return;
    }
    if (l.startsWith(":")) return;
    const i = l.indexOf(":");
    const field = i < 0 ? l : l.slice(0, i);
    const value = i < 0 ? "" : l.slice(i + 1).replace(/^ /, "");
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  };
  for (;;) {
    const { value, done } = await reader.read();
    buf += value ? dec.decode(value, { stream: true }) : "";
    if (done) buf += dec.decode();
    for (;;) {
      const m = /\r\n|\n|\r/.exec(buf);
      if (!m) break;
      // a lone "\r" at the very end may be the first half of "\r\n": wait for the next chunk
      if (m[0] === "\r" && m.index === buf.length - 1 && !done) break;
      const l = buf.slice(0, m.index);
      buf = buf.slice(m.index + m[0].length);
      yield* line(l);
    }
    if (done) {
      if (buf) yield* line(buf);
      yield* line("");
      return;
    }
  }
}

export type Problem = { status: number; title: string; user_message: string; top?: { question: string; answerId: string }[]; retryAfterSec?: number };

export type AskHandlers = {
  onMeta?: (traceId: string) => void;
  onStatus?: (stage: string, text: string) => void;
  onSources?: (sources: Source[]) => void;
  onDone: (a: Answer) => void;
  onError: (p: Problem) => void;
};

/** POST a question and dispatch the stream. Resolves when the stream ends. Throws only on network failure/abort. */
export async function askStream(campus: string, body: { text: string; history?: string[] }, opts: { idempotencyKey: string; signal: AbortSignal }, h: AskHandlers): Promise<"done" | "error" | "ended"> {
  const res = await fetch(`/api/v1/t/${campus}/ask`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": opts.idempotencyKey },
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("text/event-stream")) {
    let p: Problem;
    try {
      p = await res.json();
    } catch {
      p = { status: res.status, title: "Error", user_message: "Something went wrong. Please try again." };
    }
    p.retryAfterSec = Number(res.headers.get("retry-after")) || undefined;
    h.onError(p);
    return "error";
  }
  for await (const e of parseSSE(res.body)) {
    let parsed: StreamEvent["data"];
    try {
      parsed = JSON.parse(e.data);
    } catch {
      continue;
    }
    switch (e.event) {
      case "meta":
        h.onMeta?.((parsed as { traceId: string }).traceId);
        break;
      case "status": {
        const s = parsed as { stage: string; text: string };
        h.onStatus?.(s.stage, s.text);
        break;
      }
      case "sources":
        h.onSources?.((parsed as { sources: Source[] }).sources);
        break;
      case "done":
        h.onDone(parsed as Answer);
        return "done";
      case "error": {
        const x = parsed as { title: string; userMessage: string; status: number };
        h.onError({ status: x.status, title: x.title, user_message: x.userMessage });
        return "error";
      }
    }
  }
  return "ended";
}
