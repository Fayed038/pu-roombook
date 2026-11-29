"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { api } from "@/lib/client";

/** A button that POSTs to an API, optionally after a confirm step, then refreshes the page. */
export function ActionButton({
  url,
  body,
  method = "POST",
  confirm,
  className = "btn btn-ghost btn-sm",
  doneMessage,
  children,
}: {
  url: string;
  body?: unknown;
  method?: string;
  confirm?: string;
  className?: string;
  doneMessage?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    const r = await api(url, body ?? {}, method);
    setBusy(false);
    setAsking(false);
    if (!r.ok) return setError(r.error);
    setDone(true);
    start(() => router.refresh());
  }

  if (done && doneMessage) return <span className="text-sm font-bold text-free" role="status">{doneMessage}</span>;

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {asking ? (
        <span className="inline-flex items-center gap-2" role="group" aria-label="Confirm action">
          <span className="text-sm">{confirm}</span>
          <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={run}>
            {busy ? "Working…" : "Yes"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsking(false)}>
            No
          </button>
        </span>
      ) : (
        <button type="button" className={className} disabled={busy || pending} onClick={() => (confirm ? setAsking(true) : run())}>
          {busy || pending ? "Working…" : children}
        </button>
      )}
      {error && (
        <span className="err" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
