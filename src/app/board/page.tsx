import type { Metadata } from "next";
import { daySlots, searchRooms } from "@/lib/bookings";
import { ROOM_TYPE_LABEL, prettyTime } from "@/lib/constants";
import { fmtDate, todayDhaka } from "@/lib/time";
import { nowMinutesIf, toTimeline } from "@/lib/view";
import { DayTimeline, TimelineLegend } from "@/components/DayTimeline";
import { toMinutes } from "@/lib/constants";

export const metadata: Metadata = { title: "Today's room board" };

/** A public, read-only display for lobby screens. Shows times only, never who booked. */
export default async function BoardPage() {
  const date = todayDhaka();
  const rooms = await searchRooms({ date });
  const slots = await daySlots(rooms.map((r) => r.id), date);
  const now = nowMinutesIf(date) ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 grid gap-5">
      {/* Auto-refresh every minute so a lobby TV stays current */}
      <meta httpEquiv="refresh" content="60" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-6xl">Today&apos;s rooms</h1>
          <p className="text-muted text-lg">
            {fmtDate(new Date())}. Updates every minute. The red line is now.
          </p>
        </div>
        <TimelineLegend />
      </div>
      <ul className="panel divide-y divide-line">
        {rooms.map((r) => {
          const tl = toTimeline(slots.get(r.id), date);
          const current = tl.find((s) => toMinutes(s.start) <= now && (toMinutes(s.end) || 1440) > now);
          const next = tl.find((s) => toMinutes(s.start) > now);
          return (
            <li key={r.id} className="grid md:grid-cols-[14rem_9rem_1fr] gap-x-5 gap-y-2 items-center px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="placard text-xl">{r.code}</span>
                <span className="leading-tight">
                  <strong className="block">{r.name}</strong>
                  <span className="text-xs text-muted">{ROOM_TYPE_LABEL[r.type]}, {r.capacity} seats</span>
                </span>
              </div>
              <div className="text-sm">
                {current ? (
                  <span className="font-bold text-ink">
                    In use until <span className="tnum">{prettyTime(current.end)}</span>
                  </span>
                ) : (
                  <span className="font-bold text-free">
                    Free now
                    {next && <span className="block font-normal text-muted tnum">until {prettyTime(next.start)}</span>}
                  </span>
                )}
              </div>
              <DayTimeline label={`${r.name} today`} slots={tl} nowMinutes={now} size="md" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
