import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { fmtDateTime } from "@/lib/time";
import { str } from "@/lib/view";

export const metadata: Metadata = { title: "Security centre" };

const CATEGORIES: Record<string, { label: string; prefix: string[] }> = {
  all: { label: "Everything", prefix: [] },
  threats: { label: "Threats", prefix: ["auth.login_failed", "auth.account_locked", "auth.rate_limited", "security."] },
  auth: { label: "Sign-ins", prefix: ["auth."] },
  booking: { label: "Bookings", prefix: ["booking."] },
  admin: { label: "Admin actions", prefix: ["room.", "user.", "export.", "booking.approved", "booking.rejected"] },
};

const ACTION_TEXT: Record<string, string> = {
  "auth.register": "Account created",
  "auth.login": "Logged in",
  "auth.login_failed": "Failed login",
  "auth.account_locked": "Account locked (brute-force protection)",
  "auth.logout": "Logged out",
  "auth.logout_all": "Signed out other devices",
  "auth.password_changed": "Password changed",
  "auth.rate_limited": "Rate limit hit",
  "security.forbidden": "Blocked: tried to open an admin page or API",
  "security.csrf_blocked": "Blocked cross-site request",
  "booking.created": "Booking requested",
  "booking.conflict_blocked": "Double booking blocked",
  "booking.cancelled": "Booking cancelled",
  "booking.approved": "Booking approved",
  "booking.rejected": "Booking rejected",
  "room.created": "Room added",
  "room.updated": "Room edited",
  "user.unlocked": "Account unlocked",
  "user.deactivated": "Account suspended",
  "user.activated": "Account reactivated",
  "export.csv": "Bookings exported",
  "system.seed": "Demo data loaded",
};

const isThreat = (a: string) => CATEGORIES.threats.prefix.some((p) => a.startsWith(p));

export default async function SecurityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/security");
  const sp = await searchParams;
  const cat = CATEGORIES[str(sp.cat) ?? ""] ? str(sp.cat)! : "all";
  const prefixes = CATEGORIES[cat].prefix.map((p) => (p.endsWith(".") ? p + "%" : p));

  const [[s], logs] = await Promise.all([
    sql<{ failed: number; locked: number; forbidden: number; conflicts: number; limited: number; sessions: number }[]>`
      select
        (select count(*)::int from audit_logs where action = 'auth.login_failed' and created_at > now() - interval '24 hours') as failed,
        (select count(*)::int from users u where u.locked_until > now() or exists (
           select 1 from rate_limits r where r.key like 'loginfail:' || u.id || ':%' and r.count >= 5
             and r.window_start > now() - interval '15 minutes')) as locked,
        (select count(*)::int from audit_logs where action = 'security.forbidden' and created_at > now() - interval '24 hours') as forbidden,
        (select count(*)::int from audit_logs where action = 'booking.conflict_blocked' and created_at > now() - interval '24 hours') as conflicts,
        (select count(*)::int from audit_logs where action = 'auth.rate_limited' and created_at > now() - interval '24 hours') as limited,
        (select count(*)::int from sessions where expires_at > now()) as sessions`,
    sql<{ id: number; action: string; details: Record<string, unknown>; ip: string | null; created_at: Date; target_type: string | null; actor: string | null; email: string | null }[]>`
      select a.id, a.action, a.details, a.ip, a.created_at, a.target_type, u.name as actor, u.email
      from audit_logs a left join users u on u.id = a.actor_id
      ${prefixes.length ? sql`where a.action like any(${prefixes})` : sql``}
      order by a.created_at desc limit 150`,
  ]);

  const stat = (label: string, value: number, alert = false) => (
    <div className={`panel p-4 ${alert && value > 0 ? "border-signal bg-signal-soft" : ""}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display text-5xl font-bold tnum leading-none mt-1">{value}</p>
    </div>
  );

  const controls = [
    ["Passwords hashed with bcrypt (cost 12)", "Plain passwords are never stored or logged."],
    ["Server-side sessions in HttpOnly, Secure, SameSite cookies", "Tokens are 256-bit random; only their SHA-256 hash is in the database, so they can be revoked instantly."],
    ["Role checks on every admin page and API", "Users get HTTP 403, and the attempt is logged here."],
    ["Brute-force lockout that attackers can't abuse", "5 wrong passwords lock the account only for the network they came from, so an attacker can't lock the real owner out. 30 from anywhere lock it everywhere for 15 minutes."],
    ["Double bookings impossible", "A PostgreSQL exclusion constraint rejects overlapping Pending/Approved slots, even under simultaneous requests."],
    ["CSRF protection", "Every change must come from this site's own origin."],
    ["Strict Content-Security-Policy with per-request nonce", "Blocks injected scripts (XSS) and clickjacking; HSTS forces HTTPS."],
    ["Validated, parameterised input", "Every request is checked by a schema; SQL is never built from strings."],
    ["Database locked from the public API", "Row-level security is on with no public policies."],
    ["Tamper-proof audit trail", "A database trigger refuses any edit or deletion of these log entries."],
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 grid gap-8">
      <div>
        <h1 className="text-5xl">Security centre</h1>
        <p className="text-muted mt-1">The last 24 hours, and every recorded action. Entries here cannot be edited or deleted, not even by administrators.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {stat("Failed logins", s.failed, true)}
        {stat("Accounts locked now", s.locked, true)}
        {stat("Admin access blocked", s.forbidden, true)}
        {stat("Double bookings blocked", s.conflicts)}
        {stat("Rate limits hit", s.limited, true)}
        {stat("Active sessions", s.sessions)}
      </div>

      <div className="grid lg:grid-cols-[1fr_20rem] gap-6 items-start">
        <section aria-labelledby="log-h" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="log-h" className="text-3xl">
              Audit log
            </h2>
            <nav aria-label="Filter log" className="flex flex-wrap gap-1.5">
              {Object.entries(CATEGORIES).map(([k, v]) => (
                <Link
                  key={k}
                  href={`/admin/security?cat=${k}`}
                  aria-current={cat === k ? "page" : undefined}
                  className={`rounded-md border-[1.5px] px-2.5 py-1 text-sm font-bold ${cat === k ? "bg-ink text-white border-ink" : "bg-card border-line hover:border-ink"}`}
                >
                  {v.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Audit log</caption>
              <thead className="text-left text-muted border-b border-line">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Time</th>
                  <th className="px-4 py-2.5 font-bold">What happened</th>
                  <th className="px-4 py-2.5 font-bold">Who</th>
                  <th className="px-4 py-2.5 font-bold">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((l) => (
                  <tr key={l.id} className={isThreat(l.action) ? "bg-signal-soft/50" : ""}>
                    <td className="px-4 py-2.5 whitespace-nowrap tnum text-muted">{fmtDateTime(l.created_at)}</td>
                    <td className="px-4 py-2.5">
                      <strong>{ACTION_TEXT[l.action] ?? l.action}</strong>
                      {Object.keys(l.details ?? {}).length > 0 && (
                        <span className="block text-xs text-muted break-all">
                          {Object.entries(l.details)
                            .filter(([, v]) => v !== null && v !== undefined)
                            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
                            .join(", ")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">{l.actor ? <span title={l.email ?? ""}>{l.actor}</span> : <span className="text-muted">Unknown</span>}</td>
                    <td className="px-4 py-2.5 tnum text-muted">{l.ip ?? ""}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-muted">
                      Nothing recorded in this category yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="panel p-4 grid gap-3" aria-labelledby="ctl-h">
          <h2 id="ctl-h" className="text-2xl">
            Protections in place
          </h2>
          <ul className="grid gap-3">
            {controls.map(([t, d]) => (
              <li key={t} className="flex gap-2.5">
                <span aria-hidden className="mt-1 size-4 shrink-0 rounded-full bg-free text-white grid place-items-center text-[0.65rem] font-bold">
                  ✓
                </span>
                <span>
                  <strong className="block text-sm">{t}</strong>
                  <span className="text-xs text-muted">{d}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
