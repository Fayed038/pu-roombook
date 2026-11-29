// All times are stored as UTC timestamps and shown in the university's timezone.
export const TZ = "Asia/Dhaka";
export const TZ_OFFSET = "+06:00"; // Bangladesh has no daylight-saving time

const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const prettyDateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const prettyTimeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const prettyDateTimeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

export const todayDhaka = (): string => dateFmt.format(new Date());
export const dhakaDate = (d: Date): string => dateFmt.format(d);
export const dhakaTime = (d: Date): string => timeFmt.format(d).replace(/^24/, "00");

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** ("2026-12-01", "14:30") -> Date at 14:30 Dhaka time */
export const atDhaka = (date: string, hhmm: string): Date => new Date(`${date}T${hhmm}:00${TZ_OFFSET}`);

export const dayBounds = (date: string): [Date, Date] => [atDhaka(date, "00:00"), atDhaka(addDays(date, 1), "00:00")];

export const fmtDate = (d: Date) => prettyDateFmt.format(d);
export const fmtTime = (d: Date) => prettyTimeFmt.format(d);
export const fmtDateTime = (d: Date) => prettyDateTimeFmt.format(d);
export const fmtRange = (s: Date, e: Date) => `${fmtTime(s)} – ${fmtTime(e)}`;

export function isValidDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function relativeTime(d: Date): string {
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return fmtDate(d);
}
