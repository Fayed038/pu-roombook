import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { daySlots } from "@/lib/bookings";
import { ACCOUNT_TYPE_LABEL, POLICY } from "@/lib/constants";
import { addDays, dayBounds, dhakaDate, dhakaTime, fmtDate, fmtRange, relativeTime, todayDhaka } from "@/lib/time";
import { toTimeline } from "@/lib/view";
import { DayTimeline } from "@/components/DayTimeline";
import { Decision } from "@/components/client/Decision";

export const metadata: Metadata = { title: "Booking requests" };

type Pending = {
  id: string;
  title: string;
  purpose: string | null;
  attendees: number;
  start_time: Date;
  end_time: Date;
  created_at: Date;
  room_id: string;
  code: string;
  room: string;
  capacity: number;
  name: string;
  email: string;
  account_type: string;
  club_name: string | null;
  department: string | null;
  past_approved: number;
};

export default async function AdminPage() {
  await requireAdmin("/admin");
  const today = todayDhaka();
  const [dayStart, dayEnd] = dayBounds(today);
  const weekEnd = dayBounds(addDays(today, 6))[1];

  const [pending, [stats], busiest] = await Promise.all([
    sql<Pending[]>`
      select b.id, b.title, b.purpose, b.attendees, b.start_time, b.end_time, b.created_at,
             r.id as room_id, r.code, r.name as room, r.capacity,
             u.name, u.email, u.account_type, u.club_name, u.department,
             (select count(*)::int from bookings x where x.user_id = u.id and x.status = 'approved') as past_approved
      from bookings b join rooms r on r.id = b.room_id join users u on u.id = b.user_id
      where b.status = 'pending' and b.end_time > now()
      order by b.start_time asc limit 100`,
    sql<{ pending: number; today: number; in_use: number; rooms: number; week_hours: number }[]>`
      select
        (select count(*)::int from bookings where status = 'pending' and end_time > now()) as pending,
        (select count(*)::int from bookings where status = 'approved' and start_time < ${dayEnd} and end_time > ${dayStart}) as today,
        (select count(distinct room_id)::int from bookings where status = 'approved' and start_time <= now() and end_time > now()) as in_use,
        (select count(*)::int from rooms where is_active) as rooms,
        (select coalesce(sum(extract(epoch from (end_time - start_time)) / 3600), 0)::float
           from bookings where status = 'approved' and start_time >= ${dayStart} and start_time < ${weekEnd}) as week_hours`,
    sql<{ code: string; name: string; hours: number }[]>`
      select r.code, r.name, coalesce(sum(extract(epoch from (b.end_time - b.start_time)) / 3600), 0)::float as hours
      from rooms r left join bookings b on b.room_id = r.id and b.status in ('approved','pending')
        and b.start_time >= ${dayStart} and b.start_time < ${weekEnd}
      where r.is_active group by r.id order by hours desc, r.code limit 5`,
  ]);

  const openHoursWeek = stats.rooms * (POLICY.closeHour - POLICY.openHour) * 7;
  const utilisation = openHoursWeek ? Math.round((stats.week_hours / openHoursWeek) * 100) : 0;

  // Day timelines for each pending request's room, so reviewers see context
  const byDate = new Map<string, string[]>();
  for (const p of pending) {
    const d = dhakaDate(p.start_time);
    byDate.set(d, [...(byDate.get(d) ?? []), p.room_id]);
  }
  const timelines = new Map<string, ReturnType<typeof toTimeline>>();
  await Promise.all(
    [...byDate].map(async ([d, ids]) => {
      const m = await daySlots([...new Set(ids)], d);
      for (const id of ids) timelines.set(`${id}|${d}`, toTimeline(m.get(id), d));
    }),
  );
  const maxHours = Math.max(1, ...busiest.map((b) => b.hours));

  const stat = (label: string, value: string | number, note?: string) => (
    <div className="panel p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display text-5xl font-bold tnum leading-none mt-1">{value}</p>
      {note && <p className="text-xs text-muted mt-1">{note}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl">Booking requests</h1>
          <p className="text-muted mt-1">Soonest first. Each request already holds its slot, so approving can never create a double booking.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/bookings" className="btn btn-ghost">
            All bookings
          </Link>
          <a href="/api/admin/export" className="btn btn-ghost" download>
            Export CSV
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stat("Waiting for you", stats.pending)}
        {stat("Approved for today", stats.today)}
        {stat("Rooms in use right now", `${stats.in_use}/${stats.rooms}`)}
        {stat("Booked this week", `${utilisation}%`, `${Math.round(stats.week_hours)} of ${openHoursWeek} open room-hours`)}
      </div>

      <div className="grid lg:grid-cols-[1fr_17rem] gap-6 items-start">
        <section aria-labelledby="q-h" className="grid gap-3">
          <h2 id="q-h" className="sr-only">
            Pending requests
          </h2>
          {pending.length === 0 ? (
            <div className="panel p-10 text-center grid justify-items-center gap-2">
              <Inbox className="size-10 text-muted" aria-hidden />
              <p className="text-2xl font-display font-bold">All caught up</p>
              <p className="text-muted">New requests will appear here.</p>
            </div>
          ) : (
            <ul className="grid gap-3">
              {pending.map((p) => {
                const date = dhakaDate(p.start_time);
                return (
                  <li key={p.id} className="panel p-4 sm:p-5 grid gap-3 border-l-4 border-l-signal">
                    <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                      <Link href={`/rooms/${p.room_id}?date=${date}`} className="placard text-lg">
                        {p.code}
                      </Link>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-2xl">{p.title}</h3>
                        <p className="text-sm tnum">
                          <strong>{fmtDate(p.start_time)}</strong>, {fmtRange(p.start_time, p.end_time)} in {p.room}
                        </p>
                      </div>
                      <span className="text-xs text-muted">requested {relativeTime(p.created_at)}</span>
                    </div>
                    <dl className="grid sm:grid-cols-3 gap-x-4 gap-y-1 text-sm">
                      <div>
                        <dt className="text-muted">Requested by</dt>
                        <dd className="font-bold">
                          {p.club_name ?? p.name}
                          <span className="font-normal text-muted">
                            {" "}
                            ({ACCOUNT_TYPE_LABEL[p.account_type]}
                            {p.department ? `, ${p.department}` : ""})
                          </span>
                        </dd>
                        <dd className="text-muted break-all">{p.email}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">People</dt>
                        <dd className="font-bold tnum">
                          {p.attendees} of {p.capacity} seats
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">History</dt>
                        <dd className="font-bold tnum">{p.past_approved} approved before</dd>
                      </div>
                    </dl>
                    {p.purpose && <p className="text-sm bg-paper rounded-md px-3 py-2">{p.purpose}</p>}
                    <DayTimeline
                      label={`${p.room} on ${date}`}
                      size="sm"
                      slots={(timelines.get(`${p.room_id}|${date}`) ?? []).filter((s) => !(s.start === dhakaTime(p.start_time) && s.end === dhakaTime(p.end_time)))}
                      highlight={{ start: dhakaTime(p.start_time), end: dhakaTime(p.end_time) }}
                    />
                    <Decision id={p.id} title={p.title} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="panel p-4 grid gap-3" aria-labelledby="busy-h">
          <h2 id="busy-h" className="text-2xl">
            Busiest rooms, next 7 days
          </h2>
          <ul className="grid gap-2.5">
            {busiest.map((b) => (
              <li key={b.code} className="grid gap-1">
                <div className="flex justify-between text-sm">
                  <span>
                    <strong>{b.code}</strong> {b.name}
                  </span>
                  <span className="tnum text-muted">{b.hours.toFixed(1)} h</span>
                </div>
                <span className="h-2 rounded-full bg-paper overflow-hidden">
                  <span className="block h-full bg-ink rounded-full" style={{ width: `${(b.hours / maxHours) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
