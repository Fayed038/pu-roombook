// Shared constants (safe to import from client and server code).

export const APP_NAME = "PU RoomBook";
export const UNIVERSITY = "Presidency University";

export const ROOM_TYPES = ["classroom", "lab", "seminar"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const ROOM_TYPE_LABEL: Record<RoomType, string> = {
  classroom: "Classroom",
  lab: "Lab",
  seminar: "Seminar room",
};

export const FACILITIES = [
  "projector",
  "ac",
  "whiteboard",
  "smart_board",
  "computers",
  "sound_system",
  "microphone",
  "video_conference",
  "wifi",
  "wheelchair_access",
] as const;
export type Facility = (typeof FACILITIES)[number];
export const FACILITY_LABEL: Record<Facility, string> = {
  projector: "Projector",
  ac: "Air-conditioned",
  whiteboard: "Whiteboard",
  smart_board: "Smart board",
  computers: "Computers",
  sound_system: "Sound system",
  microphone: "Microphone",
  video_conference: "Video conferencing",
  wifi: "Wi-Fi",
  wheelchair_access: "Wheelchair access",
};

export const BOOKING_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const ACCOUNT_TYPES = ["student", "club", "faculty"] as const; // "staff" is admin-only
export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  student: "Student",
  club: "Club / Society",
  faculty: "Faculty",
  staff: "Staff",
};

// Booking policy — the university can tune these with environment variables.
function num(v: string | undefined, d: number) {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== "" ? n : d;
}
export const POLICY = {
  openHour: num(process.env.NEXT_PUBLIC_BOOKING_OPEN_HOUR, 8), // 08:00
  closeHour: num(process.env.NEXT_PUBLIC_BOOKING_CLOSE_HOUR, 21), // 21:00
  slotMinutes: 30,
  minMinutes: 30,
  maxMinutes: num(process.env.NEXT_PUBLIC_BOOKING_MAX_HOURS, 4) * 60,
  maxDaysAhead: num(process.env.NEXT_PUBLIC_BOOKING_MAX_DAYS_AHEAD, 60),
  maxActivePerUser: num(process.env.NEXT_PUBLIC_BOOKING_MAX_ACTIVE, 8),
};

/** "08:00", "08:30", … "21:00" */
export function timeOptions(): string[] {
  const out: string[] = [];
  for (let m = POLICY.openHour * 60; m <= POLICY.closeHour * 60; m += POLICY.slotMinutes) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
export function fromMinutes(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
/** "14:30" -> "2:30 PM" */
export function prettyTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}
