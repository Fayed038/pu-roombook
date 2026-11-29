import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ACCOUNT_TYPE_LABEL } from "@/lib/constants";
import { relativeTime } from "@/lib/time";
import { ActionButton } from "@/components/client/ActionButton";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage() {
  const admin = await requireAdmin("/admin/users");
  const users = await sql<
    { id: string; name: string; email: string; role: string; account_type: string; club_name: string | null; department: string | null; is_active: boolean; locked_until: Date | null; failed_logins: number; last_login_at: Date | null; bookings: number; net_locks: number }[]
  >`
    select u.id, u.name, u.email, u.role, u.account_type, u.club_name, u.department, u.is_active, u.locked_until, u.failed_logins, u.last_login_at,
      (select count(*)::int from bookings b where b.user_id = u.id) as bookings,
      (select count(*)::int from rate_limits r where r.key like 'loginfail:' || u.id || ':%'
         and r.count >= 5 and r.window_start > now() - interval '15 minutes') as net_locks
    from users u order by u.role desc, u.created_at desc limit 500`;
  const now = Date.now();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 grid gap-6">
      <div>
        <h1 className="text-5xl">Users</h1>
        <p className="text-muted mt-1">Unlock accounts after a lockout, or suspend an account that misuses bookings. Suspending signs them out everywhere at once.</p>
      </div>
      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Users</caption>
          <thead className="text-left text-muted border-b border-line">
            <tr>
              <th className="px-4 py-3 font-bold">Person</th>
              <th className="px-4 py-3 font-bold">Type</th>
              <th className="px-4 py-3 font-bold text-right">Bookings</th>
              <th className="px-4 py-3 font-bold">Last login</th>
              <th className="px-4 py-3 font-bold">Status</th>
              <th className="px-4 py-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => {
              const lockedEverywhere = !!u.locked_until && u.locked_until.getTime() > now;
              const locked = lockedEverywhere || u.net_locks > 0;
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <strong>{u.club_name ?? u.name}</strong>
                    {u.club_name && <span className="text-muted"> ({u.name})</span>}
                    <br />
                    <span className="text-muted break-all">{u.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    {u.role === "admin" ? <strong>Administrator</strong> : ACCOUNT_TYPE_LABEL[u.account_type]}
                    {u.department && <span className="text-muted">, {u.department}</span>}
                  </td>
                  <td className="px-4 py-3 text-right tnum">{u.bookings}</td>
                  <td className="px-4 py-3 text-muted">{u.last_login_at ? relativeTime(u.last_login_at) : "Never"}</td>
                  <td className="px-4 py-3">
                    {!u.is_active ? (
                      <span className="font-bold text-stop">Suspended</span>
                    ) : locked ? (
                      <span className="font-bold text-ink bg-signal-soft border border-signal rounded-full px-2 py-0.5">
                        {lockedEverywhere ? "Locked" : `Locked on ${u.net_locks} network${u.net_locks > 1 ? "s" : ""}`}
                      </span>
                    ) : (
                      <span className="text-free font-bold">Active</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {locked && (
                      <ActionButton url={`/api/admin/users/${u.id}`} body={{ action: "unlock" }} doneMessage="Unlocked">
                        Unlock
                      </ActionButton>
                    )}{" "}
                    {u.role !== "admin" && u.id !== admin.id &&
                      (u.is_active ? (
                        <ActionButton url={`/api/admin/users/${u.id}`} body={{ action: "deactivate" }} confirm="Suspend and sign out?" className="btn btn-danger btn-sm">
                          Suspend
                        </ActionButton>
                      ) : (
                        <ActionButton url={`/api/admin/users/${u.id}`} body={{ action: "activate" }}>
                          Reactivate
                        </ActionButton>
                      ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
