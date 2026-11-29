// Browser-side helper for calling our JSON APIs.
export type ApiResult<T = Record<string, unknown>> = { ok: true; data: T } | { ok: false; error: string; status: number; fields?: Record<string, string>; data: Record<string, unknown> };

export async function api<T = Record<string, unknown>>(url: string, body?: unknown, method = "POST"): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      return { ok: false, error: data.error ?? `Request failed (${res.status})`, status: res.status, fields: data.fields, data };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Network error. Check your connection and try again.", status: 0, data: {} };
  }
}
