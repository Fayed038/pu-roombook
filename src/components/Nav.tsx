import Link from "next/link";
import { Bell, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { APP_NAME } from "@/lib/constants";
import { LogoutButton } from "./client/LogoutButton";
import { NavLink } from "./client/NavLink";

export async function Nav() {
  const user = await getCurrentUser().catch(() => null);
  let unread = 0;
  let pending = 0;
  if (user) {
    const [n] = await sql<{ c: number }[]>`select count(*)::int as c from notifications where user_id = ${user.id} and not is_read`;
    unread = n.c;
    if (user.role === "admin") {
      const [p] = await sql<{ c: number }[]>`select count(*)::int as c from bookings where status = 'pending' and end_time > now()`;
      pending = p.c;
    }
  }

  return (
    <header className="no-print bg-ink text-white border-b-4 border-brand">
      <div className="mx-auto max-w-6xl px-4 min-h-16 py-2 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link href={user?.role === "admin" ? "/admin" : user ? "/rooms" : "/"} className="flex items-center gap-2.5 shrink-0">
          <span aria-hidden className="grid place-items-center size-8 rounded-[6px] bg-brand text-white font-display text-lg font-bold">
            PU
          </span>
          <span className="font-display text-2xl font-semibold tracking-wide">{APP_NAME.replace("PU ", "")}</span>
        </Link>

        <nav aria-label="Main" className="order-last w-full md:order-none md:w-auto flex items-center gap-1 text-[0.95rem] overflow-x-auto -mx-1 px-1">
          <NavLink href="/rooms">Find a room</NavLink>
          {user && <NavLink href="/bookings">My bookings</NavLink>}
          {user?.role === "admin" && (
            <>
              <NavLink href="/admin">
                Requests
                {pending > 0 && (
                  <span className="ml-1.5 rounded-full bg-brand text-white text-xs font-bold px-1.5 py-px tnum" aria-label={`${pending} pending`}>
                    {pending}
                  </span>
                )}
              </NavLink>
              <NavLink href="/admin/rooms">Rooms</NavLink>
              <NavLink href="/admin/users">Users</NavLink>
              <NavLink href="/admin/security">
                <ShieldCheck className="size-4 mr-1" aria-hidden />
                Security
              </NavLink>
            </>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {user ? (
            <>
              <Link href="/bookings#updates" className="relative p-2 rounded-md hover:bg-white/10" aria-label={`Updates${unread ? `, ${unread} unread` : ""}`}>
                <Bell className="size-5" aria-hidden />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-brand text-white text-[0.7rem] font-bold grid place-items-center tnum">
                    {unread}
                  </span>
                )}
              </Link>
              <Link href="/account" className="hidden sm:block text-right leading-tight hover:underline underline-offset-4">
                <span className="block text-sm font-bold">{user.club_name ?? user.name}</span>
                <span className="block text-xs text-white/70">{user.role === "admin" ? "Administrator" : user.email}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm font-bold whitespace-nowrap hover:underline underline-offset-4">
                Log in
              </Link>
              <Link href="/register" className="btn btn-sm btn-brand">
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
