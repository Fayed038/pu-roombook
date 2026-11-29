import "server-only";
import { sql } from "./db";

// ---------------------------------------------------------------------
// Audit log — every security-relevant action is recorded (append-only).
// ---------------------------------------------------------------------
export type AuditAction =
  | "auth.register"
  | "auth.login"
  | "auth.login_failed"
  | "auth.account_locked"
  | "auth.logout"
  | "auth.logout_all"
  | "auth.password_changed"
  | "auth.rate_limited"
  | "security.forbidden"
  | "security.csrf_blocked"
  | "booking.created"
  | "booking.conflict_blocked"
  | "booking.cancelled"
  | "booking.approved"
  | "booking.rejected"
  | "room.created"
  | "room.updated"
  | "user.unlocked"
  | "user.deactivated"
  | "user.activated"
  | "export.csv";

export async function audit(entry: {
  action: AuditAction;
  actorId?: string | null;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
}) {
  try {
    await sql`
      insert into audit_logs (actor_id, action, target_type, target_id, details, ip, user_agent)
      values (${entry.actorId ?? null}, ${entry.action}, ${entry.targetType ?? null}, ${entry.targetId ?? null},
              ${sql.json((entry.details ?? {}) as Parameters<typeof sql.json>[0])}, ${entry.ip ?? null}, ${entry.userAgent ?? null})`;
  } catch (err) {
    console.error("[audit] failed to write", entry.action, err); // never break the request
  }
}

// ---------------------------------------------------------------------
// Rate limiting — fixed-window counter stored in Postgres, so it works
// across all serverless instances (an in-memory counter would not).
// ---------------------------------------------------------------------
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const [row] = await sql<{ count: number; reset_in: number }[]>`
    insert into rate_limits as r (key, count, window_start) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when r.window_start < now() - make_interval(secs => ${windowSeconds}::int) then 1 else r.count + 1 end,
      window_start = case when r.window_start < now() - make_interval(secs => ${windowSeconds}::int) then now() else r.window_start end
    returning count,
      greatest(0, ceil(extract(epoch from (window_start + make_interval(secs => ${windowSeconds}::int) - now()))))::int as reset_in`;
  return { ok: row.count <= limit, count: row.count, remaining: Math.max(0, limit - row.count), retryAfter: row.reset_in };
}

/** Read a counter without increasing it. */
export async function peekCount(key: string, windowSeconds: number) {
  const [row] = await sql<{ count: number; reset_in: number }[]>`
    select count,
      greatest(0, ceil(extract(epoch from (window_start + make_interval(secs => ${windowSeconds}::int) - now()))))::int as reset_in
    from rate_limits where key = ${key} and window_start > now() - make_interval(secs => ${windowSeconds}::int)`;
  return row ? { count: row.count, retryAfter: row.reset_in } : { count: 0, retryAfter: 0 };
}

/**
 * Brute-force lockout policy.
 * - perNetwork: wrong passwords for one account from one IP. Locks that account
 *   for that IP only, so an attacker can't lock the real owner out (lockout DoS).
 * - perAccount: wrong passwords for one account from ANY IP. Catches attacks
 *   spread over many networks and locks the account everywhere.
 */
export const LOCKOUT = { perNetwork: 5, perAccount: 30, minutes: 15, accountWindowMinutes: 60 } as const;
export const failKey = (userId: string, ip?: string) => (ip ? `loginfail:${userId}:${ip}` : `loginfail:${userId}`);
