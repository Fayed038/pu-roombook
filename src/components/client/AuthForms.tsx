"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/client";

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={id}
        type={show ? "text" : "password"}
        className="input pr-11"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        maxLength={72}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-muted hover:text-ink"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await api<{ redirect: string }>("/api/auth/login", { email, password, next });
    if (!r.ok) {
      setBusy(false);
      setLocked(Boolean(r.data.locked));
      setError(r.error);
      return;
    }
    window.location.href = r.data.redirect;
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {error && (
        <div role="alert" className={`rounded-md border px-3 py-2.5 text-sm font-bold ${locked ? "border-signal bg-signal-soft" : "border-stop/40 bg-stop-soft text-stop"}`}>
          {error}
        </div>
      )}
      <label className="field">
        <span>University email</span>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required maxLength={120} autoFocus />
      </label>
      <div className="field">
        <label htmlFor="password" className="font-bold text-[0.9rem]">
          Password
        </label>
        <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" />
      </div>
      <button className="btn btn-primary w-full" disabled={busy || !email || !password}>
        {busy ? "Checking…" : "Log in"}
      </button>
      <p className="text-sm text-muted text-center">
        New here?{" "}
        <Link href="/register" className="font-bold text-ink underline underline-offset-2">
          Create an account
        </Link>
      </p>
    </form>
  );
}

function strength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(score, 4);
}
const STRENGTH = ["Too weak", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLOR = ["bg-stop", "bg-stop", "bg-signal", "bg-free", "bg-free"];

export function PasswordMeter({ password }: { password: string }) {
  const s = strength(password);
  const checks = [
    { ok: password.length >= 8, label: "8+ characters" },
    { ok: /[a-z]/.test(password) && /[A-Z]/.test(password), label: "Upper & lower case" },
    { ok: /\d/.test(password), label: "A number" },
  ];
  return (
    <div id="pw-help" className="grid gap-1.5" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${password && i < s ? STRENGTH_COLOR[s] : "bg-line"}`} />
        ))}
      </div>
      <p className="hint">
        {password ? <strong className="text-ink">{STRENGTH[s]}. </strong> : null}
        {checks.map((c, i) => (
          <span key={c.label} className={c.ok ? "text-free font-bold" : ""}>
            {c.ok ? "✓ " : ""}
            {c.label}
            {i < checks.length - 1 ? ", " : ""}
          </span>
        ))}
      </p>
    </div>
  );
}

export function RegisterForm() {
  const [f, setF] = useState({ name: "", email: "", password: "", accountType: "student", studentId: "", department: "", clubName: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const isClub = f.accountType === "club";
  const canSubmit = useMemo(() => f.name && f.email && f.password.length >= 8 && (!isClub || f.clubName), [f, isClub]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    const r = await api<{ redirect: string }>("/api/auth/register", f);
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      setErrors(r.fields ?? {});
      return;
    }
    window.location.href = r.data.redirect;
  }

  const err = (k: string) => (errors[k] ? <span className="err">{errors[k]}</span> : null);

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {error && (
        <div role="alert" className="rounded-md border border-stop/40 bg-stop-soft text-stop px-3 py-2.5 text-sm font-bold">
          {error}
        </div>
      )}
      <fieldset className="grid grid-cols-3 gap-2">
        <legend className="font-bold text-[0.9rem] mb-1.5">I am booking as</legend>
        {[
          ["student", "Student"],
          ["club", "Club"],
          ["faculty", "Faculty"],
        ].map(([v, l]) => (
          <label
            key={v}
            className={`cursor-pointer rounded-md border-[1.5px] px-3 py-2 text-center font-bold text-sm ${f.accountType === v ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-ink"}`}
          >
            <input type="radio" name="accountType" value={v} checked={f.accountType === v} onChange={set("accountType")} className="sr-only" />
            {l}
          </label>
        ))}
      </fieldset>
      <label className="field">
        <span>{isClub ? "Your name (club representative)" : "Full name"}</span>
        <input className="input" value={f.name} onChange={set("name")} autoComplete="name" required maxLength={80} aria-invalid={!!errors.name || undefined} />
        {err("name")}
      </label>
      {isClub && (
        <label className="field">
          <span>Club name</span>
          <input className="input" value={f.clubName} onChange={set("clubName")} placeholder="e.g. PU Cyber Security Club" maxLength={80} aria-invalid={!!errors.clubName || undefined} />
          {err("clubName")}
        </label>
      )}
      <label className="field">
        <span>University email</span>
        <input className="input" type="email" value={f.email} onChange={set("email")} autoComplete="email" required maxLength={120} placeholder="you@pu.edu.bd" aria-invalid={!!errors.email || undefined} />
        {err("email")}
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="field">
          <span>
            {f.accountType === "faculty" ? "Employee ID" : "Student ID"} <span className="font-normal text-muted">(optional)</span>
          </span>
          <input className="input" value={f.studentId} onChange={set("studentId")} maxLength={20} aria-invalid={!!errors.studentId || undefined} />
          {err("studentId")}
        </label>
        <label className="field">
          <span>
            Department <span className="font-normal text-muted">(optional)</span>
          </span>
          <input className="input" value={f.department} onChange={set("department")} maxLength={80} placeholder="CSE" />
        </label>
      </div>
      <div className="field">
        <label htmlFor="new-password" className="font-bold text-[0.9rem]">
          Password
        </label>
        <PasswordInput id="new-password" value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" invalid={!!errors.password} describedBy="pw-help" />
        <PasswordMeter password={f.password} />
        {err("password")}
      </div>
      <button className="btn btn-primary w-full" disabled={busy || !canSubmit}>
        {busy ? "Creating your account…" : "Create account"}
      </button>
      <p className="text-sm text-muted text-center">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-ink underline underline-offset-2">
          Log in
        </Link>
      </p>
    </form>
  );
}
