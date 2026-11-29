"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { api } from "@/lib/client";

export function Decision({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "reject">("idle");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [, start] = useTransition();

  async function decide(action: "approve" | "reject") {
    setBusy(true);
    setError(null);
    const r = await api(`/api/admin/bookings/${id}`, { action, note: note || undefined }, "PATCH");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setResult(action === "approve" ? "Approved" : "Rejected");
    start(() => router.refresh());
  }

  if (result)
    return (
      <p role="status" className={`font-bold ${result === "Approved" ? "text-free" : "text-stop"}`}>
        {result}. The requester has been notified.
      </p>
    );

  return (
    <div className="grid gap-2">
      {mode === "idle" ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-approve btn-sm" disabled={busy} onClick={() => decide("approve")} aria-label={`Approve ${title}`}>
            <Check className="size-4" aria-hidden /> {busy ? "Approving…" : "Approve"}
          </button>
          <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => setMode("reject")} aria-label={`Reject ${title}`}>
            <X className="size-4" aria-hidden /> Reject
          </button>
        </div>
      ) : (
        <div className="grid gap-2">
          <label className="field">
            <span className="text-sm">Reason (the requester will see this)</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} autoFocus placeholder="e.g. Room reserved for exams that day" />
          </label>
          <div className="flex gap-2">
            <button type="button" className="btn btn-danger btn-sm" disabled={busy || note.trim().length < 3} onClick={() => decide("reject")}>
              {busy ? "Rejecting…" : "Reject request"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setMode("idle")}>
              Back
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="err">
          {error}
        </p>
      )}
    </div>
  );
}
