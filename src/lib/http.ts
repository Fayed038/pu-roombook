import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { fieldErrors, firstError } from "./validation";

const MAX_BODY_BYTES = 16 * 1024; // 16 KB is plenty for every form in this app

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function fail(status: number, error: string, extra: Record<string, unknown> = {}) {
  return json({ ok: false, error, ...extra }, status);
}

/**
 * Client IP. On Vercel, `x-real-ip` is set by the platform edge and can't be
 * forged by the client, so it's preferred over the client-appendable X-Forwarded-For.
 */
export function clientIp(req: NextRequest | Request): string {
  const h = req.headers;
  return (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0].trim() || "unknown").slice(0, 64);
}

export function userAgent(req: NextRequest | Request): string {
  return (req.headers.get("user-agent") ?? "").slice(0, 200);
}

/**
 * CSRF protection: every state-changing request must come from our own origin.
 * Browsers always attach the Origin header to cross-site POST/PATCH/DELETE,
 * so a malicious site cannot forge a request on behalf of a logged-in user.
 * (Session cookies are also SameSite=Lax as a second layer.)
 */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "same-origin";
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

type Parsed<T> = { data: T; response?: undefined } | { data?: undefined; response: NextResponse };

/** Origin check + size limit + JSON parse + zod validation, in one call. */
export async function readBody<S extends z.ZodTypeAny>(req: NextRequest, schema: S): Promise<Parsed<z.infer<S>>> {
  if (!isSameOrigin(req)) return { response: fail(403, "Cross-site request blocked") };
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY_BYTES) return { response: fail(413, "Request too large") };
  if (!(req.headers.get("content-type") ?? "").includes("application/json"))
    return { response: fail(415, "Expected application/json") };

  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return { response: fail(413, "Request too large") };
    raw = JSON.parse(text);
  } catch {
    return { response: fail(400, "Malformed JSON") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { response: fail(422, firstError(parsed.error), { fields: fieldErrors(parsed.error) }) };
  }
  return { data: parsed.data };
}

/** Wrap a route handler so unexpected errors never leak stack traces to the client. */
export function safe<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      console.error("[api] unhandled error:", err);
      return fail(500, "Something went wrong. Please try again.");
    }
  };
}
