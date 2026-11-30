"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, CalendarX2, TriangleAlert } from "lucide-react";
import { api } from "@/lib/client";
import { POLICY, prettyTime, timeOptions, toMinutes, fromMinutes } from "@/lib/constants";
import { DayTimeline, type TimelineSlot } from "@/components/DayTimeline";

const prettyDate = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

type Conflict = {
  error: string;
  conflict?: { start: string; end: string; status: string };
  ownBooking?: { id: string; title: string; status: string; code: string; roomName: string; start: string; end: string };
  suggestions?: { start: string; end: string }[];
  alternatives?: { id: string; code: string; name: string; building: string; capacity: number }[];
};

export function BookingForm({
  roomId,
  roomName,
  capacity,
  date,
  today,
  tomorrow,
  maxDate,
  slots,
  initialStart,
  initialEnd,
  nowMinutes,
  loggedIn,
}: {
  roomId: string;
  roomName: string;
  capacity: number;
  date: string;
  today: string;
  tomorrow: string;
  maxDate: string;
  slots: TimelineSlot[];
  initialStart?: string;
  initialEnd?: string;
  nowMinutes: number | null;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const times = timeOptions();
  const [start, setStart] = useState(initialStart && times.includes(initialStart) ? initialStart : "");
  const [end, setEnd] = useState(initialEnd && times.includes(initialEnd) ? initialEnd : "");
  const [title, setTitle] = useState("");
  const [attendees, setAttendees] = useState("");
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [done, setDone] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Pop the "Room not available" dialog whenever the server reports a clash
  useEffect(() => {
    if (conflict && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [conflict]);

  const validRange = start && end && toMinutes(end) > toMinutes(start);
  const overlaps = useMemo(
    () => (validRange ? slots.some((s) => toMinutes(s.start) < toMinutes(end) && (toMinutes(s.end) || 1440) > toMinutes(start)) : false),
    [slots, start, end, validRange],
  );
  const pastStart = nowMinutes != null && start !== "" && toMinutes(start) <= nowMinutes;
  // No start time left today (e.g. it's already 8:30 PM or later)
  const dayOver = nowMinutes != null && nowMinutes >= POLICY.closeHour * 60 - POLICY.minMinutes;
  const tooLong = validRange && toMinutes(end) - toMinutes(start) > POLICY.maxMinutes;

  function pickStart(v: string) {
    setStart(v);
    setConflict(null);
    if (!end || toMinutes(end) <= toMinutes(v)) setEnd(fromMinutes(Math.min(toMinutes(v) + 60, POLICY.closeHour * 60)));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    setConflict(null);
    const r = await api("/api/bookings", { roomId, date, start, end, title, attendees: Number(attendees), purpose });
    setBusy(false);
    if (!r.ok) {
      if (r.status === 409) setConflict({ ...(r.data as Conflict), error: r.error });
      else {
        setError(r.error);
        setFields(r.fields ?? {});
      }
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <div className="panel p-6 grid gap-3 border-free" role="status">
        <CalendarCheck className="size-9 text-free" aria-hidden />
        <h2 className="text-3xl">Request sent</h2>
        <p>
          <strong>{title}</strong> in {roomName}, {prettyTime(start)} – {prettyTime(end)}. The time is now held for you while the Facilities Office reviews it. You&apos;ll get an
          update in My bookings.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/bookings" className="btn btn-primary">
            Go to My bookings
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setDone(false);
              setTitle("");
              setPurpose("");
              setStart("");
              setEnd("");
            }}
          >
            Book another time
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <section className="panel p-4 sm:p-5 grid gap-3" aria-labelledby="day-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="day-h" className="text-2xl">
            Schedule
          </h2>
          <input
            type="date"
            className="input tnum w-auto"
            aria-label="Date"
            value={date}
            min={today}
            max={maxDate}
            onChange={(e) => e.target.value && router.push(`/rooms/${roomId}?date=${e.target.value}`, { scroll: false })}
          />
        </div>
        <DayTimeline label={`${roomName} schedule`} size="lg" slots={slots} highlight={validRange ? { start, end } : null} clash={overlaps} nowMinutes={nowMinutes} />
        {slots.length > 0 ? (
          <ul className="text-sm grid gap-1">
            {slots.map((s, i) => (
              <li key={i} className="flex items-center gap-2 tnum">
                <span aria-hidden className={`inline-block size-3 rounded-sm ${s.status === "approved" ? "bg-ink" : "hatch"}`} />
                {prettyTime(s.start)} – {prettyTime(s.end)}
                <span className="text-muted">{s.status === "approved" ? "booked" : "awaiting approval"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-free font-bold">Free all day.</p>
        )}
      </section>

      <form onSubmit={submit} className="panel p-4 sm:p-5 grid gap-4" aria-labelledby="req-h" noValidate>
        <h2 id="req-h" className="text-2xl">
          Request this room
        </h2>

        {!loggedIn && (
          <div className="rounded-md bg-signal-soft border border-signal px-3 py-2.5 text-sm">
            You need an account to send a request.{" "}
            <Link href={`/login?next=${encodeURIComponent(`/rooms/${roomId}?date=${date}`)}`} className="font-bold underline">
              Log in
            </Link>{" "}
            or{" "}
            <Link href="/register" className="font-bold underline">
              create one
            </Link>
            .
          </div>
        )}

        {dayOver && (
          <div className="rounded-md bg-signal-soft border border-signal px-3 py-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-2" role="status">
            <span>
              Booking hours for today are over (rooms can be booked until {prettyTime(fromMinutes(POLICY.closeHour * 60))}).
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => router.push(`/rooms/${roomId}?date=${tomorrow}`, { scroll: false })}>
              Book tomorrow instead
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="field">
            <span>Start</span>
            <select className="input tnum" value={start} onChange={(e) => pickStart(e.target.value)} required disabled={dayOver}>
              <option value="">Choose</option>
              {times.slice(0, -1).map((t) => (
                <option key={t} value={t} disabled={nowMinutes != null && toMinutes(t) <= nowMinutes}>
                  {prettyTime(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>End</span>
            <select className="input tnum" value={end} onChange={(e) => (setEnd(e.target.value), setConflict(null))} required disabled={dayOver}>
              <option value="">Choose</option>
              {times.slice(1).map((t) => (
                <option key={t} value={t} disabled={!!start && toMinutes(t) <= toMinutes(start)}>
                  {prettyTime(t)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {validRange && overlaps && !conflict && (
          <p className="flex gap-2 text-sm font-bold text-ink bg-signal-soft border border-signal rounded-md px-3 py-2">
            <TriangleAlert className="size-4 shrink-0 mt-0.5" aria-hidden /> This overlaps a slot that&apos;s already taken. The server will refuse it.
          </p>
        )}
        {pastStart && <p className="err">That start time has already passed today.</p>}
        {tooLong && <p className="err">Bookings can be at most {POLICY.maxMinutes / 60} hours.</p>}

        <label className="field">
          <span>What is it for?</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Cyber club weekly meetup" maxLength={100} required aria-invalid={!!fields.title || undefined} />
          {fields.title && <span className="err">{fields.title}</span>}
        </label>
        <label className="field">
          <span>Expected people</span>
          <input
            className="input tnum"
            type="number"
            min={1}
            max={capacity}
            value={attendees}
            onChange={(e) => setAttendees(e.target.value)}
            required
            aria-describedby="cap-hint"
            aria-invalid={!!fields.attendees || Number(attendees) > capacity || undefined}
          />
          <span id="cap-hint" className={Number(attendees) > capacity ? "err" : "hint"}>
            This room seats {capacity}.
          </span>
        </label>
        <label className="field">
          <span>
            Details for the reviewer <span className="font-normal text-muted">(optional)</span>
          </span>
          <textarea className="input min-h-20" value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={500} placeholder="Equipment you need, guest speakers, setup time…" />
        </label>

        {error && (
          <p role="alert" className="rounded-md border border-stop/40 bg-stop-soft text-stop px-3 py-2.5 text-sm font-bold">
            {error}
          </p>
        )}

        {conflict && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stop/40 bg-stop-soft px-3 py-2.5 text-sm">
            <span className="font-bold text-stop">
              {conflict.ownBooking
                ? `You already have room ${conflict.ownBooking.code} booked at this time. Pick another time.`
                : "That time isn't available. Pick another time or room."}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialogRef.current?.showModal()}>
              Show free options
            </button>
          </div>
        )}

        {/* "Room not available" pop-up: native <dialog> = focus trapped, Esc closes, announced by screen readers */}
        <dialog
          ref={dialogRef}
          aria-labelledby="clash-title"
          aria-describedby="clash-desc"
          className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-xl border-0 p-0 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] backdrop:bg-ink/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) dialogRef.current?.close(); // click on the dimmed backdrop
          }}
        >
          {conflict && (
            <div className="grid gap-5 p-6 sm:p-7">
              <div className="flex items-start gap-4">
                <span aria-hidden className="grid place-items-center size-12 shrink-0 rounded-full bg-stop-soft text-stop">
                  <CalendarX2 className="size-6" />
                </span>
                <div className="grid gap-1.5">
                  <h2 id="clash-title" className="text-4xl">
                    {conflict.ownBooking ? "You're already booked at this time" : conflict.conflict ? "Room not available" : "Time not available"}
                  </h2>
                  {conflict.ownBooking ? (
                    <div id="clash-desc" className="grid gap-3 text-[1.02rem]">
                      <p>
                        You already have{" "}
                        <strong>
                          {conflict.ownBooking.roomName.includes(conflict.ownBooking.code)
                            ? conflict.ownBooking.roomName
                            : `${conflict.ownBooking.code} ${conflict.ownBooking.roomName}`}
                        </strong>{" "}
                        on <strong>{prettyDate(date)}</strong>,{" "}
                        <strong className="tnum">
                          {prettyTime(conflict.ownBooking.start)} – {prettyTime(conflict.ownBooking.end)}
                        </strong>{" "}
                        ({conflict.ownBooking.status === "pending" ? "awaiting approval" : "approved"}).
                      </p>
                      <p className="rounded-md bg-signal-soft border border-signal px-3 py-2 text-sm">
                        One account can hold only one room at a time, so nobody can block several rooms they can&apos;t use at once. To book this
                        room for that time, cancel the other booking first. If your event really needs two rooms, contact the Facilities Office.
                      </p>
                    </div>
                  ) : !conflict.conflict ? (
                    <p id="clash-desc" className="text-[1.02rem]">
                      {conflict.error}. Please choose another time.
                    </p>
                  ) : (
                  <p id="clash-desc" className="text-[1.02rem]">
                    <strong>{roomName}</strong> is already {conflict.conflict?.status === "pending" ? "requested by someone else" : "booked"}
                    {conflict.conflict ? (
                      <>
                        {" "}
                        on <strong>{prettyDate(date)}</strong>,{" "}
                        <strong className="tnum">
                          {prettyTime(conflict.conflict.start)} – {prettyTime(conflict.conflict.end)}
                        </strong>
                      </>
                    ) : null}
                    . Please try another time or another room.
                  </p>
                  )}
                </div>
              </div>

              {conflict.suggestions && conflict.suggestions.length > 0 && (
                <section className="grid gap-2" aria-labelledby="clash-times">
                  <h3 id="clash-times" className="text-xl">
                    {conflict.ownBooking ? "Times that work for you in this room" : "Free times in this room"}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {conflict.suggestions.map((s) => (
                      <button
                        key={s.start}
                        type="button"
                        className="btn btn-ghost tnum"
                        onClick={() => {
                          setStart(s.start);
                          setEnd(s.end);
                          setConflict(null);
                          dialogRef.current?.close();
                        }}
                      >
                        {prettyTime(s.start)} – {prettyTime(s.end)}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {conflict.alternatives && conflict.alternatives.length > 0 && (
                <section className="grid gap-2" aria-labelledby="clash-rooms">
                  <h3 id="clash-rooms" className="text-xl">
                    Similar rooms free at {prettyTime(start)} – {prettyTime(end)}
                  </h3>
                  <ul className="grid gap-2">
                    {conflict.alternatives.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`/rooms/${a.id}?date=${date}&start=${start}&end=${end}`}
                          className="flex items-center gap-3 rounded-md border border-line px-3 py-2 hover:border-ink"
                        >
                          <span className="placard text-sm">{a.code}</span>
                          <span className="flex-1 font-bold">{a.name}</span>
                          <span className="text-sm text-muted tnum">{a.capacity} seats</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                {conflict.ownBooking ? (
                  <Link href="/bookings" className="btn btn-ghost">
                    Open My bookings
                  </Link>
                ) : (
                  <Link href={`/rooms?date=${date}&from=${start}&to=${end}`} className="btn btn-ghost">
                    See all free rooms
                  </Link>
                )}
                <button type="button" className="btn btn-primary" autoFocus onClick={() => dialogRef.current?.close()}>
                  Choose another time
                </button>
              </div>
            </div>
          )}
        </dialog>

        <button className="btn btn-primary" disabled={!loggedIn || busy || !validRange || !title || !attendees}>
          {busy ? "Sending request…" : "Send booking request"}
        </button>
        <p className="hint">
          Bookable {prettyTime(fromMinutes(POLICY.openHour * 60))} – {prettyTime(fromMinutes(POLICY.closeHour * 60))}, in {POLICY.slotMinutes}-minute steps, up to {POLICY.maxMinutes / 60} hours and{" "}
          {POLICY.maxDaysAhead} days ahead.
        </p>
      </form>
    </div>
  );
}
