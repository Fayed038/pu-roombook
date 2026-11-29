import "server-only";
import type { Slot } from "./bookings";
import type { TimelineSlot } from "@/components/DayTimeline";
import { addDays, dhakaDate, dhakaTime, todayDhaka } from "./time";
import { POLICY, toMinutes } from "./constants";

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

/** True when no bookable start time is left today (e.g. after 8:30 PM). */
export function todayIsOver(): boolean {
  const now = toMinutes(dhakaTime(new Date()));
  return now >= POLICY.closeHour * 60 - POLICY.minMinutes;
}

/** The day to show by default: today, or tomorrow once today's booking hours are over. */
export function defaultBookingDate(): string {
  const today = todayDhaka();
  return todayIsOver() ? addDays(today, 1) : today;
}
