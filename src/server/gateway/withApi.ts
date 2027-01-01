import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { redis } from "@/server/platform/redis";
import { traceId } from "@/server/platform/ids";
import { getCampus, type Campus } from "@/server/platform/campus";
import { AskError } from "@/server/modules/answer/pipeline";

export const SESSION_COOKIE = "ca_sid";
const SID_RE = /^[a-z0-9]{26}$/;

export type ApiCtx = {
  req: NextRequest;
  requestId: string;
  sessionId: string;
  newSession: boolean;
  campus: Campus | null;
  deadlineAt: number;
  json<T>(schema: ZodType<T>): Promise<T>;
};

/** RFC 9457 problem+json, always with a message a student can read. */
export function problem(status: number, title: string, userMessage: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify({ type: "about:blank", status, title, user_message: userMessage, ...extra }), {
    status,
    headers: { "content-type": "application/problem+json", "cache-control": "no-store", ...headers },
  });
}

/** Fixed-window counter. Fails open: if Redis and memory both misbehave, let the request through. */
export async function rateLimited(key: string, limit: number, windowMs = 60_000): Promise<{ limited: boolean; retryAfterSec: number }> {
  try {
    const win = Math.floor(Date.now() / windowMs);
    const n = await redis.incr(`rl:${key}:${win}`, windowMs + 1000);
    return { limited: n > limit, retryAfterSec: Math.ceil(((win + 1) * windowMs - Date.now()) / 1000) };
  } catch {
    return { limited: false, retryAfterSec: 0 };
  }
}

type Handler = (ctx: ApiCtx, params: Record<string, string>) => Promise<Response>;

/**
 * Gateway for every /api/v1 route: request id, anonymous session cookie, campus resolution,
 * per-session + per-campus rate limits, body validation, a 12 s deadline and problem+json errors.
 */
export function withApi(handler: Handler, opts: { limit?: { session: number; campus: number }; deadlineMs?: number; /** separate rate-limit bucket (default: shared with /ask) */ scope?: string } = {}) {
  return async (req: NextRequest, route: { params: Promise<Record<string, string>> }) => {
    const requestId = traceId();
    const existing = req.cookies.get(SESSION_COOKIE)?.value;
    const sessionId = existing && SID_RE.test(existing) ? existing : traceId();
    const params = await route.params;
    let res: Response;
    try {
      const campus = params.campus ? await getCampus(params.campus) : null;
      if (params.campus && !campus) {
        res = problem(404, "Unknown campus", "We couldn't find that campus. Pick one from the home page.");
      } else {
        const limited = opts.limit
          ? ((await rateLimited(`s:${opts.scope ? `${opts.scope}:` : ""}${sessionId}`, opts.limit.session)).limited && "session") ||
            (campus && (await rateLimited(`c:${opts.scope ? `${opts.scope}:` : ""}${campus.id}`, opts.limit.campus)).limited && "campus")
          : false;
        if (limited) {
          res = problem(429, "Too many requests", limited === "session" ? "You're asking very fast. Wait a minute and try again." : "Lots of students are asking right now. Try again in a minute.", {}, { "retry-after": "30" });
        } else {
          const ctx: ApiCtx = {
            req, requestId, sessionId, newSession: sessionId !== existing, campus,
            deadlineAt: Date.now() + (opts.deadlineMs ?? 12_000),
            async json(schema) {
              let body: unknown;
              try {
                body = await req.json();
              } catch {
                throw new AskError(400, "Bad JSON", "Something went wrong sending your question. Please try again.");
              }
              return schema.parse(body);
            },
          };
          res = await handler(ctx, params);
        }
      }
    } catch (e) {
      if (e instanceof ZodError) res = problem(422, "Invalid request", e.issues[0]?.message ?? "Please check what you typed and try again.", { issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
      else if (e instanceof AskError) res = problem(e.status, e.title, e.userMessage);
      else {
        console.error(`[${requestId}]`, e);
        res = problem(500, "Internal error", "Something went wrong on our side. Your question wasn't lost; please try again.", { request_id: requestId });
      }
    }
    res.headers.set("x-request-id", requestId);
    if (sessionId !== existing) {
      res.headers.append("set-cookie", `${SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
    }
    return res;
  };
}
