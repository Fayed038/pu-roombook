import "server-only";
import { sql, pgCode, PG } from "./db";
import { POLICY, fromMinutes, toMinutes, type RoomType } from "./constants";
import { addDays, atDhaka, dayBounds, dhakaDate, dhakaTime, isValidDateString, todayDhaka } from "./time";

export type Room = {
  id: string;
  code: string;
  name: string;
  building: string;
  floor: number;
  type: RoomType;
  capacity: number;
  facilities: string[];
  description: string | null;
  is_active: boolean;
};

export type Slot = { id: string; room_id: string; start_time: Date; end_time: Date; status: "pending" | "approved" };

// ---------------------------------------------------------------------------
// Rooms & availability
// ---------------------------------------------------------------------------
export type RoomFilters = {
  q?: string;
  type?: string;
  building?: string;
  minCapacity?: number;
  facility?: string;
  date: string;
  from?: string;
  to?: string;
};

export async function searchRooms(f: RoomFilters): Promise<Room[]> {
  const q = f.q?.trim().slice(0, 60);
  const like = q ? `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  const freeFrom = f.from && f.to ? atDhaka(f.date, f.from) : null;
  const freeTo = f.from && f.to ? atDhaka(f.date, f.to) : null;

  return sql<Room[]>`
    select r.id, r.code, r.name, r.building, r.floor, r.type, r.capacity, r.facilities, r.description, r.is_active
    from rooms r
    where r.is_active
      ${like ? sql`and (r.name ilike ${like} or r.code ilike ${like} or r.building ilike ${like})` : sql``}
      ${f.type ? sql`and r.type = ${f.type}` : sql``}
      ${f.building ? sql`and r.building = ${f.building}` : sql``}
      ${f.minCapacity ? sql`and r.capacity >= ${f.minCapacity}` : sql``}
      ${f.facility ? sql`and ${f.facility} = any(r.facilities)` : sql``}
      ${
        freeFrom && freeTo
          ? sql`and not exists (
              select 1 from bookings b
              where b.room_id = r.id and b.status in ('pending','approved')
                and tstzrange(b.start_time, b.end_time, '[)') && tstzrange(${freeFrom}, ${freeTo}, '[)'))`
          : sql``
      }
    order by r.type, r.building, r.code`;
}

export async function getRoom(id: string): Promise<Room | null> {
  const rows = await sql<Room[]>`
    select id, code, name, building, floor, type, capacity, facilities, description, is_active
    from rooms where id = ${id}`;
  return rows[0] ?? null;
}

export async function listBuildings(): Promise<string[]> {
  const rows = await sql<{ building: string }[]>`select distinct building from rooms where is_active order by 1`;
  return rows.map((r) => r.building);
}

/** Pending + approved bookings on a given day for the given rooms (no personal data). */
export async function daySlots(roomIds: string[], date: string): Promise<Map<string, Slot[]>> {
  const map = new Map<string, Slot[]>();
  if (roomIds.length === 0) return map;
  const [from, to] = dayBounds(date);
  const rows = await sql<Slot[]>`
    select id, room_id, start_time, end_time, status from bookings
    where room_id = any(${roomIds}::uuid[]) and status in ('pending','approved')
      and start_time < ${to} and end_time > ${from}
    order by start_time`;
  for (const r of rows) {
    const list = map.get(r.room_id) ?? [];
    list.push(r);
    map.set(r.room_id, list);
  }
  return map;
}

/** Free gaps (in "HH:MM") within opening hours on a day, given the busy slots. */
export function freeGaps(busy: Slot[], date: string): { start: string; end: string }[] {
  const open = POLICY.openHour * 60;
  const close = POLICY.closeHour * 60;
  // don't offer time that has already passed today
  let cursor = open;
  if (date === todayDhaka()) {
    const now = toMinutes(dhakaTime(new Date()));
    cursor = Math.max(open, Math.ceil(now / POLICY.slotMinutes) * POLICY.slotMinutes);
  }
  const ranges = busy
    .map((b) => ({
      s: dhakaDate(b.start_time) < date ? 0 : toMinutes(dhakaTime(b.start_time)),
      e: dhakaDate(b.end_time) > date ? 24 * 60 : toMinutes(dhakaTime(b.end_time)),
    }))
    .sort((a, b) => a.s - b.s);
  const gaps: { start: string; end: string }[] = [];
  for (const r of ranges) {
    if (r.s > cursor) gaps.push({ start: fromMinutes(cursor), end: fromMinutes(Math.min(r.s, close)) });
    cursor = Math.max(cursor, r.e);
  }
  if (cursor < close) gaps.push({ start: fromMinutes(cursor), end: fromMinutes(close) });
  return gaps.filter((g) => toMinutes(g.end) - toMinutes(g.start) >= POLICY.minMinutes);
}

/** Up to 3 free slots of the same length, closest to the requested start time. */
export function suggestSlots(busy: Slot[], date: string, durationMin: number, preferredStart: string) {
  const pref = toMinutes(preferredStart);
  const options: { start: string; end: string }[] = [];
  for (const g of freeGaps(busy, date)) {
    const gs = toMinutes(g.start);
    const ge = toMinutes(g.end);
    for (let s = gs; s + durationMin <= ge; s += POLICY.slotMinutes) {
      options.push({ start: fromMinutes(s), end: fromMinutes(s + durationMin) });
    }
  }
  return options.sort((a, b) => Math.abs(toMinutes(a.start) - pref) - Math.abs(toMinutes(b.start) - pref)).slice(0, 3);
}

/** Other rooms of the same type, big enough, and free for the exact same time. */
export async function alternativeRooms(room: Room, start: Date, end: Date, attendees: number) {
  return sql<Pick<Room, "id" | "code" | "name" | "building" | "capacity">[]>`
    select r.id, r.code, r.name, r.building, r.capacity from rooms r
    where r.is_active and r.id <> ${room.id} and r.type = ${room.type} and r.capacity >= ${attendees}
      and not exists (
        select 1 from bookings b where b.room_id = r.id and b.status in ('pending','approved')
          and tstzrange(b.start_time, b.end_time, '[)') && tstzrange(${start}, ${end}, '[)'))
    order by r.capacity asc limit 3`;
}

// ---------------------------------------------------------------------------
// Booking rules
// ---------------------------------------------------------------------------
export function checkTimeRules(date: string, start: string, end: string): { error: string } | { start: Date; end: Date } {
  if (!isValidDateString(date)) return { error: "Invalid date" };
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s % POLICY.slotMinutes || e % POLICY.slotMinutes)
    return { error: `Times must be on ${POLICY.slotMinutes}-minute steps (e.g. 10:00, 10:30)` };
  if (e <= s) return { error: "End time must be after start time" };
  if (s < POLICY.openHour * 60 || e > POLICY.closeHour * 60)
    return { error: `Rooms can be booked between ${fromMinutes(POLICY.openHour * 60)} and ${fromMinutes(POLICY.closeHour * 60)}` };
  if (e - s < POLICY.minMinutes) return { error: `Minimum booking is ${POLICY.minMinutes} minutes` };
  if (e - s > POLICY.maxMinutes) return { error: `Maximum booking is ${POLICY.maxMinutes / 60} hours` };
  const startAt = atDhaka(date, start);
  const endAt = atDhaka(date, end);
  if (startAt.getTime() <= Date.now()) return { error: "You can't book a time that has already started" };
  if (date > addDays(todayDhaka(), POLICY.maxDaysAhead))
    return { error: `Bookings open up to ${POLICY.maxDaysAhead} days in advance` };
  return { start: startAt, end: endAt };
}

export type CreateResult =
  | { ok: true; id: string }
  | {
      ok: false;
      status: number;
      error: string;
      conflict?: { start: string; end: string; status: string };
      ownBooking?: { id: string; title: string; status: string; code: string; roomName: string; start: string; end: string };
      suggestions?: { start: string; end: string }[];
      alternatives?: Awaited<ReturnType<typeof alternativeRooms>>;
    };

export async function createBooking(input: {
  userId: string;
  roomId: string;
  date: string;
  start: string;
  end: string;
  title: string;
  attendees: number;
  purpose?: string;
}): Promise<CreateResult> {
  const times = checkTimeRules(input.date, input.start, input.end);
  if ("error" in times) return { ok: false, status: 422, error: times.error };

  const room = await getRoom(input.roomId);
  if (!room || !room.is_active) return { ok: false, status: 404, error: "Room not found or unavailable" };
  if (input.attendees > room.capacity)
    return { ok: false, status: 422, error: `${room.name} holds at most ${room.capacity} people` };

  const [{ active }] = await sql<{ active: number }[]>`
    select count(*)::int as active from bookings
    where user_id = ${input.userId} and status in ('pending','approved') and end_time > now()`;
  if (active >= POLICY.maxActivePerUser)
    return { ok: false, status: 429, error: `You already have ${active} upcoming bookings (limit ${POLICY.maxActivePerUser}). Cancel one first.` };

  // If the room itself is taken, say so first: that's the clash people need to see.
  const roomTaken = await sql`
    select 1 from bookings where room_id = ${room.id} and status in ('pending','approved')
      and tstzrange(start_time, end_time, '[)') && tstzrange(${times.start}, ${times.end}, '[)') limit 1`;

  // A person can't be in two rooms at once. Tell them exactly which booking is in the way
  // and offer times in this room that are free for the room AND for them.
  const [own] = await sql<{ id: string; title: string; status: string; start_time: Date; end_time: Date; code: string; room_name: string }[]>`
    select b.id, b.title, b.status, b.start_time, b.end_time, r.code, r.name as room_name
    from bookings b join rooms r on r.id = b.room_id
    where b.user_id = ${input.userId} and b.status in ('pending','approved')
      and tstzrange(b.start_time, b.end_time, '[)') && tstzrange(${times.start}, ${times.end}, '[)')
    order by b.start_time limit 1`;
  if (own && !roomTaken.length) {
    const [from, to] = dayBounds(input.date);
    const mine = await sql<Slot[]>`
      select id, room_id, start_time, end_time, status from bookings
      where user_id = ${input.userId} and status in ('pending','approved') and start_time < ${to} and end_time > ${from}`;
    const roomBusy = (await daySlots([room.id], input.date)).get(room.id) ?? [];
    return {
      ok: false,
      status: 409,
      error: "You already have another booking at this time",
      ownBooking: {
        id: own.id,
        title: own.title,
        status: own.status,
        code: own.code,
        roomName: own.room_name,
        start: dhakaTime(own.start_time),
        end: dhakaTime(own.end_time),
      },
      suggestions: suggestSlots([...roomBusy, ...mine], input.date, toMinutes(input.end) - toMinutes(input.start), input.start),
    };
  }

  const conflictResponse = async (): Promise<CreateResult> => {
    const slots = (await daySlots([room.id], input.date)).get(room.id) ?? [];
    const clash = slots.find((b) => b.start_time < times.end && b.end_time > times.start);
    const duration = toMinutes(input.end) - toMinutes(input.start);
    return {
      ok: false,
      status: 409,
      error: "This room is already booked for part of that time",
      conflict: clash ? { start: dhakaTime(clash.start_time), end: dhakaTime(clash.end_time), status: clash.status } : undefined,
      suggestions: suggestSlots(slots, input.date, duration, input.start),
      alternatives: await alternativeRooms(room, times.start, times.end, input.attendees),
    };
  };

  if (roomTaken.length) return conflictResponse();

  try {
    // The exclusion constraint in the database is the final word: even two
    // simultaneous requests can't both succeed.
    const [row] = await sql<{ id: string }[]>`
      insert into bookings (room_id, user_id, title, purpose, attendees, start_time, end_time)
      values (${room.id}, ${input.userId}, ${input.title}, ${input.purpose ?? null}, ${input.attendees}, ${times.start}, ${times.end})
      returning id`;
    return { ok: true, id: row.id };
  } catch (err) {
    if (pgCode(err) === PG.EXCLUSION_VIOLATION) return conflictResponse();
    throw err;
  }
}

export async function notify(userId: string, message: string, link?: string) {
  await sql`insert into notifications (user_id, message, link) values (${userId}, ${message}, ${link ?? null})`;
}
