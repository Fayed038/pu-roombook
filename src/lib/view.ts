import "server-only";
import type { Slot } from "./bookings";
import type { TimelineSlot } from "@/components/DayTimeline";
import { dhakaDate, dhakaTime, todayDhaka } from "./time";
import { toMinutes } from "./constants";

export function toTimeline(slots: Slot[] | undefined, date: string): TimelineSlot[] {
  return (slots ?? []).map((s) => ({
    start: dhakaDate(s.start_time) < date ? "00:00" : dhakaTime(s.start_time),
    end: dhakaDate(s.end_time) > date ? "23:59" : dhakaTime(s.end_time),
    status: s.status,
  }));
}

export function nowMinutesIf(date: string): number | null {
  return date === todayDhaka() ? toMinutes(dhakaTime(new Date())) : null;
}

export function str(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" ? v : undefined;
}
