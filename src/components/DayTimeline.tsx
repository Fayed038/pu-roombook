import { POLICY, prettyTime, toMinutes } from "@/lib/constants";

export type TimelineSlot = { start: string; end: string; status: "pending" | "approved" };

/**
 * A room's day at a glance, read like a departures board:
 * navy = approved, hatched yellow = waiting for approval, white = free.
 * Optional `highlight` outlines the time the user is asking about.
 */
export function DayTimeline({
  slots,
  highlight,
  nowMinutes,
  size = "md",
  label,
  clash = false,
}: {
  slots: TimelineSlot[];
  highlight?: { start: string; end: string } | null;
  nowMinutes?: number | null;
  size?: "sm" | "md" | "lg";
  label: string;
  clash?: boolean;
}) {
  const open = POLICY.openHour * 60;
  const close = POLICY.closeHour * 60;
  const span = close - open;
  const pct = (m: number) => `${((Math.min(Math.max(m, open), close) - open) / span) * 100}%`;
  const width = (s: number, e: number) => `${((Math.min(e, close) - Math.max(s, open)) / span) * 100}%`;
  const h = size === "lg" ? "h-12" : size === "sm" ? "h-5" : "h-8";
  const hours: number[] = [];
  for (let hr = POLICY.openHour; hr <= POLICY.closeHour; hr++) hours.push(hr);
  const step = size === "sm" ? 3 : size === "md" ? 2 : 1;

  const description =
    slots.length === 0
      ? "Free all day"
      : slots.map((s) => `${prettyTime(s.start)} to ${prettyTime(s.end)} ${s.status === "approved" ? "booked" : "requested"}`).join("; ");

  return (
    <div role="img" aria-label={`${label}: ${description}`}>
      <div className={`relative ${h} rounded-[5px] bg-card border border-line overflow-hidden`}>
        {hours.slice(1, -1).map((hr) => (
          <span key={hr} aria-hidden className="absolute top-0 bottom-0 w-px bg-line" style={{ left: pct(hr * 60) }} />
        ))}
        {slots.map((s, i) => {
          const sm = toMinutes(s.start);
          const em = toMinutes(s.end) || 24 * 60;
          if (em <= open || sm >= close) return null;
          return (
            <span
              key={i}
              aria-hidden
              title={`${prettyTime(s.start)} – ${prettyTime(s.end)} (${s.status === "approved" ? "booked" : "awaiting approval"})`}
              className={`absolute top-0 bottom-0 ${s.status === "approved" ? "bg-ink" : "hatch"} border-x border-white/60`}
              style={{ left: pct(sm), width: width(sm, em) }}
            />
          );
        })}
        {highlight && (
          <span
            aria-hidden
            className={`absolute -top-px -bottom-px rounded-[3px] outline-[3px] -outline-offset-1 ${clash ? "outline-stop bg-stop/25" : "outline-free bg-free/15"}`}
            style={{ left: pct(toMinutes(highlight.start)), width: width(toMinutes(highlight.start), toMinutes(highlight.end)) }}
          />
        )}
        {nowMinutes != null && nowMinutes > open && nowMinutes < close && (
          <span aria-hidden className="absolute -top-px -bottom-px w-0.5 bg-stop" style={{ left: pct(nowMinutes) }} />
        )}
      </div>
      {size !== "sm" && (
        <div aria-hidden className="relative h-5 mt-1 text-[0.72rem] text-muted tnum">
          {hours
            .filter((hr) => (hr - POLICY.openHour) % step === 0)
            .map((hr) => (
              <span
                key={hr}
                className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
                style={{ left: pct(hr * 60) }}
              >
                {hr > 12 ? hr - 12 : hr}
                {hr >= 12 ? "pm" : "am"}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}

export function TimelineLegend() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block size-3.5 rounded-sm bg-ink" /> Booked
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block size-3.5 rounded-sm hatch" /> Awaiting approval (also blocked)
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block size-3.5 rounded-sm bg-card border border-line" /> Free
      </span>
    </div>
  );
}
