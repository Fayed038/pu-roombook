import type { Metadata } from "next";
import { Monitor } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ACCOUNT_TYPE_LABEL } from "@/lib/constants";
import { relativeTime } from "@/lib/time";
import { ChangePasswordForm } from "@/components/client/AccountForms";
import { ActionButton } from "@/components/client/ActionButton";

export const metadata: Metadata = { title: "Account" };

function deviceName(ua: string | null) {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return `${browser}${os ? ` on ${os}` : ""}`;
}

export default async function AccountPage() {
  const user = await requireUser("/account");
  const sessions = await sql<{ id: string; created_at: Date; last_seen_at: Date; ip: string | null; user_agent: string | null }[]>`
    select id, created_at, last_seen_at, ip, user_agent from sessions
    where user_id = ${user.id} and expires_at > now() order by last_seen_at desc`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 grid gap-8">
      <div>
        <h1 className="text-5xl">Your account</h1>
        <p className="text-muted mt-1">
          {user.name}
          {user.club_name ? ` for ${user.club_name}` : ""}, {user.role === "admin" ? "Administrator" : ACCOUNT_TYPE_LABEL[user.account_type]}. {user.email}
        </p>
      </div>

      <section className="panel p-5 grid gap-4" aria-labelledby="dev-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="dev-h" className="text-3xl">
            Where you&apos;re signed in
          </h2>
          {sessions.length > 1 && (
            <ActionButton url="/api/auth/logout-others" confirm="Sign out every other device?" className="btn btn-danger btn-sm" doneMessage="Other devices signed out">
              Sign out other devices
            </ActionButton>
          )}
        </div>
        <ul className="divide-y divide-line">
          {sessions.map((s) => (
            <li key={s.id} className="py-3 flex items-center gap-3">
              <Monitor className="size-5 text-muted shrink-0" aria-hidden />
              <div className="flex-1">
                <p className="font-bold">
                  {deviceName(s.user_agent)}
                  {s.id === user.session_id && <span className="ml-2 text-xs bg-free-soft text-free rounded-full px-2 py-0.5">This device</span>}
                </p>
                <p className="text-sm text-muted">
                  Signed in {relativeTime(s.created_at)}, active {relativeTime(s.last_seen_at)}
                  {s.ip ? `, IP ${s.ip}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-5 grid gap-4" aria-labelledby="pw-h">
        <h2 id="pw-h" className="text-3xl">
          Change password
        </h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
