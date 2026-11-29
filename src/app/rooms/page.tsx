import type { Metadata } from "next";
import Link from "next/link";
import { SearchX, Users } from "lucide-react";
import { daySlots, listBuildings, searchRooms } from "@/lib/bookings";
import { FACILITIES, FACILITY_LABEL, ROOM_TYPES, ROOM_TYPE_LABEL, prettyTime, timeOptions, toMinutes } from "@/lib/constants";
import { addDays, fmtDate, isValidDateString, todayDhaka } from "@/lib/time";
import { defaultBookingDate, nowMinutesIf, str, todayIsOver, toTimeline } from "@/lib/view";
import { DayTimeline, TimelineLegend } from "@/components/DayTimeline";

export const metadata: Metadata = { title: "Find a room" };

export default async function RoomsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const today = todayDhaka();
  const dateRaw = str(sp.date);
  const date = dateRaw && isValidDateString(dateRaw) && dateRaw >= today ? dateRaw : defaultBookingDate();
  const afterHours = date === today && todayIsOver();
  const times = timeOptions();
  let from = str(sp.from);
  let to = str(sp.to);
  if (!from || !to || !times.includes(from) || !times.includes(to) || toMinutes(to) <= toMinutes(from)) {
    from = undefined;
    to = undefined;
  }
  const type = (ROOM_TYPES as readonly string[]).includes(str(sp.type) ?? "") ? str(sp.type) : undefined;
  const facility = (FACILITIES as readonly string[]).includes(str(sp.facility) ?? "") ? str(sp.facility) : undefined;
  const cap = Number(str(sp.capacity));
  const minCapacity = Number.isInteger(cap) && cap > 0 && cap <= 2000 ? cap : undefined;
  const q = str(sp.q)?.slice(0, 60);
  const buildings = await listBuildings();
  const building = buildings.includes(str(sp.building) ?? "") ? str(sp.building) : undefined;

  const rooms = await searchRooms({ q, type, building, minCapacity, facility, date, from, to });
  const slots = await daySlots(rooms.map((r) => r.id), date);
  const now = nowMinutesIf(date);
  const bookQuery = (id: string) => `/rooms/${id}?date=${date}${from && to ? `&start=${from}&end=${to}` : ""}`;

  const quickDays = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(today, n));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-5xl">Find a room</h1>
          <p className="mt-1 text-muted">
            {fmtDate(new Date(`${date}T12:00:00+06:00`))}
            {from && to ? `, free ${prettyTime(from)} – ${prettyTime(to)}` : ""}. {rooms.length} {rooms.length === 1 ? "room" : "rooms"} match.
          </p>
          {afterHours && (
            <p className="mt-2 text-sm rounded-md bg-signal-soft border border-signal px-3 py-1.5 inline-block">
              Today&apos;s booking hours are over. <Link href={`/rooms?date=${addDays(today, 1)}`} className="font-bold underline">Show tomorrow</Link>
            </p>
          )}
        </div>
        <TimelineLegend />
      </div>

      <div className="grid lg:grid-cols-[17rem_1fr] gap-6 items-start">
        {/* Filters: a plain GET form, so it works without JavaScript and every search is a shareable link */}
        <form method="get" className="panel p-4 grid gap-4 lg:sticky lg:top-4" aria-label="Filter rooms">
          <label className="field">
            <span>Search</span>
            <input className="input" name="q" defaultValue={q} placeholder="Room name, code or building" maxLength={60} />
          </label>
          <label className="field">
            <span>Date</span>
            <input className="input tnum" type="date" name="date" defaultValue={date} min={today} max={addDays(today, 60)} />
          </label>
          <fieldset className="grid gap-1.5">
            <legend className="font-bold text-[0.9rem] mb-1.5">Free between</legend>
            <div className="grid grid-cols-2 gap-2">
              <select className="input tnum" name="from" defaultValue={from ?? ""} aria-label="From">
                <option value="">From</option>
                {times.slice(0, -1).map((t) => (
                  <option key={t} value={t}>
                    {prettyTime(t)}
                  </option>
                ))}
              </select>
              <select className="input tnum" name="to" defaultValue={to ?? ""} aria-label="To">
                <option value="">To</option>
                {times.slice(1).map((t) => (
                  <option key={t} value={t}>
                    {prettyTime(t)}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
          <label className="field">
            <span>Room type</span>
            <select className="input" name="type" defaultValue={type ?? ""}>
              <option value="">All types</option>
              {ROOM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ROOM_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Building</span>
            <select className="input" name="building" defaultValue={building ?? ""}>
              <option value="">All buildings</option>
              {buildings.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="field">
              <span>Seats</span>
              <input className="input tnum" type="number" name="capacity" min={1} max={2000} defaultValue={minCapacity} placeholder="Any" />
            </label>
            <label className="field">
              <span>Needs</span>
              <select className="input" name="facility" defaultValue={facility ?? ""}>
                <option value="">Any</option>
                {FACILITIES.map((f) => (
                  <option key={f} value={f}>
                    {FACILITY_LABEL[f]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn btn-primary">Show rooms</button>
          <Link href="/rooms" className="text-sm text-center text-muted underline underline-offset-2">
            Clear filters
          </Link>
        </form>

        <div className="grid gap-4">
          <nav aria-label="Pick a day" className="flex gap-2 overflow-x-auto pb-1">
            {quickDays.map((d) => {
              const label = d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(d));
              const params = new URLSearchParams(Object.entries({ q, type, building, facility, from, to, capacity: minCapacity?.toString(), date: d }).filter(([, v]) => v) as [string, string][]);
              return (
                <Link
                  key={d}
                  href={`/rooms?${params}`}
                  aria-current={d === date ? "date" : undefined}
                  className={`shrink-0 rounded-md border-[1.5px] px-3 py-1.5 text-sm font-bold ${d === date ? "bg-ink text-white border-ink" : "bg-card border-line hover:border-ink"}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          {rooms.length === 0 ? (
            <div className="panel p-10 text-center grid justify-items-center gap-3">
              <SearchX className="size-10 text-muted" aria-hidden />
              <h2 className="text-3xl">No rooms match</h2>
              <p className="text-muted max-w-sm">Try a different time, fewer facilities, or a smaller head-count. Seminar rooms and labs often have gaps in the afternoon.</p>
              <Link href={`/rooms?date=${date}`} className="btn btn-ghost">
                Show every room for this day
              </Link>
            </div>
          ) : (
            <ul className="grid gap-3">
              {rooms.map((r) => (
                <li key={r.id} className="panel p-4 sm:p-5 grid gap-3">
                  <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                    <span className="placard text-xl">{r.code}</span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-2xl">
                        <Link href={bookQuery(r.id)} className="hover:underline underline-offset-4">
                          {r.name}
                        </Link>
                      </h2>
                      <p className="text-sm text-muted">
                        {ROOM_TYPE_LABEL[r.type]} in {r.building}, floor {r.floor}
                      </p>
                    </div>
                    <span className="flex items-center gap-1.5 text-sm font-bold tnum" title="Seats">
                      <Users className="size-4" aria-hidden /> {r.capacity} seats
                    </span>
                    <Link href={bookQuery(r.id)} className="btn btn-primary btn-sm">
                      {from && to ? `Book ${prettyTime(from)}` : "View & book"}
                    </Link>
                  </div>
                  <DayTimeline label={`${r.name} schedule`} slots={toTimeline(slots.get(r.id), date)} highlight={from && to ? { start: from, end: to } : null} nowMinutes={now} />
                  {r.facilities.length > 0 && (
                    <p className="text-sm text-muted">{r.facilities.map((f) => FACILITY_LABEL[f as keyof typeof FACILITY_LABEL] ?? f).join(", ")}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
