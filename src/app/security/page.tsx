import type { Metadata } from "next";

export const metadata: Metadata = { title: "How we protect your data" };

const ITEMS: [string, string][] = [
  ["Your password", "We store only a bcrypt hash (cost 12), never the password itself. Five wrong attempts lock the account for 15 minutes on the network they came from, so someone else can't lock you out by guessing; many wrong attempts from different places lock it everywhere."],
  ["Your session", "After you log in, your browser holds a random 256-bit token in a cookie that scripts can't read, that only travels over HTTPS, and that other sites can't send. We keep only a hash of it, so you can sign out other devices instantly from your account page."],
  ["Who can do what", "Students, clubs and faculty can only see and change their own bookings. Approving, rejecting and managing rooms is limited to Facilities Office administrators, and that is checked on the server for every page and every request. Blocked attempts are logged."],
  ["What others see", "Room schedules show when a room is taken, never who booked it. The lobby board and door signs show times only."],
  ["Fair, reliable bookings", "The database itself refuses two overlapping pending or approved bookings for one room, even if two people press the button at the same moment."],
  ["Protection against web attacks", "Every form is validated on the server; database queries are parameterised; a strict Content-Security-Policy blocks injected scripts; the site refuses to be framed by other sites; cross-site requests are rejected; and HTTPS is enforced with HSTS."],
  ["Accountability", "Sign-ins, bookings, decisions and admin changes are written to an audit log that cannot be edited or deleted, even by administrators."],
];

export default function SecurityInfoPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 grid gap-8">
      <div>
        <h1 className="text-5xl">How we protect your data</h1>
        <p className="mt-2 text-muted">PU RoomBook keeps the minimum it needs: your name, university email, optional student ID and department, and your bookings.</p>
      </div>
      <dl className="grid gap-6">
        {ITEMS.map(([t, d]) => (
          <div key={t} className="border-l-4 border-ink pl-4">
            <dt className="text-2xl font-display font-bold">{t}</dt>
            <dd className="mt-1">{d}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">Found a security problem? Please report it to the Facilities Office or the PU Cyber Security Club rather than testing it on live data.</p>
    </div>
  );
}
