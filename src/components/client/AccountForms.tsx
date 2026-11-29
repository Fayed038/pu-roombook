"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { PasswordMeter } from "./AuthForms";

export function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("/api/account/password", { currentPassword: current, newPassword: next });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setCurrent("");
    setNext("");
    setMsg({ ok: true, text: "Password changed. Every other device has been signed out." });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <label className="field">
        <span>Current password</span>
        <input className="input" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" maxLength={72} />
      </label>
      <label className="field">
        <span>New password</span>
        <input className="input" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" maxLength={72} aria-describedby="pw-help" />
      </label>
      <PasswordMeter password={next} />
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-free font-bold text-sm" : "err"}>
          {msg.text}
        </p>
      )}
      <button className="btn btn-primary justify-self-start" disabled={busy || !current || next.length < 8}>
        {busy ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}
