# PU RoomBook

**A secure room booking system for Presidency University.** Students, clubs and faculty find a free classroom, lab or seminar room and request it; the Facilities Office approves or rejects. Double bookings are impossible: the database itself refuses them.

Built for **WebFusion 2026 (Hackathon 2.0)** by the PU Cyber Security Club, Dept. of CSE.

| | |
|---|---|
| **Live site** | https://pu-roombook.vercel.app |
| **Demo video** | YOUR-VIDEO-LINK |
| **Team** | Md. Hammad Ullah Fayed (team lead) and Md. Majharul Islam Shimul |

---

## Demo accounts

| Role | Email | Password |
|---|---|---|
| **Admin** (Facilities Office) | `admin@pu.edu.bd` | `Admin@2026` |
| User (student) | `tanvir@pu.edu.bd` | `User@2026` |
| User (student) | `nusrat@pu.edu.bd` | `User@2026` |
| User (club: PU Cyber Security Club) | `pucsc@pu.edu.bd` | `User@2026` |

You can also register a new user account at `/register`. Admin accounts can't be self-registered.

> Tip for judges: to see the brute-force lockout, enter a wrong password 5 times for `tanvir@pu.edu.bd` (please keep `nusrat@pu.edu.bd` for normal testing). Then log in as admin and unlock him from **Users**.

---

## Requirements checklist

| Handbook requirement | Where it is |
|---|---|
| **Login & roles**: separate User and Admin; users can't open admin pages or APIs | Server-side sessions plus a role check in every admin page (`requireAdmin`) and every admin API (`apiAdmin`). Users get a real **HTTP 403**, and the attempt is logged. |
| **Room search**: browse and filter classrooms, labs, seminar rooms; see booked times | `/rooms`: filter by date, *free between* time range, type, building, seats and facility. Every room shows a timeline of booked and pending slots. |
| **No overlaps**: server rejects clashes with Pending/Approved | A PostgreSQL **exclusion constraint** (`bookings_no_overlap`), plus a friendly pre-check that suggests free slots and alternative rooms. |
| **≥1 dedicated security feature** | Brute-force **account lockout** (attacker-proof: per network + per account) and **Security Centre** with a tamper-proof audit log, plus the 8 other protections listed below. |
| **Real database, live on HTTPS** | PostgreSQL (Supabase), deployed on Vercel. Seed data: **18 real PU rooms (from a campus walk-through), 19 bookings, 4 users**. |

### Demo steps (as shown in the video)
1. **Register & log in as User**: `/register` with a live password-strength meter.
2. **Search & check room slots**: `/rooms`. Pick a day and *free between* time; the timelines show booked (navy) and awaiting approval (hatched yellow).
3. **Request a booking**: open a room, pick a time, send the request.
4. **Overlap blocked**: request an overlapping time (e.g. Classroom 324 tomorrow 9:30–10:30, which clashes with 8:30–10:00). The server refuses with **409** and a *Room not available* pop-up shows the clashing slot, free times of the same length, and similar free rooms.
5. **Approve as Admin**: `/admin` lists requests soonest-first, each with that room's day timeline. Approve, or reject with a reason; the user is notified.
6. **View & cancel**: `/bookings` shows updates, upcoming and past bookings, cancel, and *Add to calendar*.
7. **Security feature**: open `/admin` as a user (403, logged); lock an account with 5 wrong passwords; review it all in `/admin/security`.
8. **Bonus features**: listed below.

---

## Security

| Protection | How |
|---|---|
| Password storage | bcrypt, cost 12. Policy: 8+ chars, upper, lower, number, and must not contain the email name. |
| Sessions | 256-bit random token in an `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-` cookie. Only its **SHA-256 hash** is stored, so a database leak can't be replayed. Sessions are revocable (*sign out other devices*, suspension, password change). A new session is created on every login (no session fixation). |
| Brute force | **5 failed logins from one network → that account is locked on that network for 15 min**, so an attacker can't lock the real owner out (lockout-DoS protection). **30 failures from anywhere in an hour → locked everywhere.** Plus per-network rate limits on login and register, stored in Postgres so they work across serverless instances. Admin can unlock. |
| Account enumeration | Same generic error for unknown email and wrong password. A dummy bcrypt compare keeps response times equal. |
| Authorization (RBAC) | Role checked on the server for every admin page and API. IDOR-safe: users can only touch rows where `user_id` is their own. |
| Double booking | `EXCLUDE USING gist (room_id WITH =, tstzrange(start,end) WITH &&) WHERE status IN ('pending','approved')`. Tested: 5 simultaneous requests for the same slot give exactly 1 success and 4 rejections. |
| CSRF | Every state-changing API checks the `Origin` header, plus SameSite cookies. |
| XSS | React escaping, plus a strict **Content-Security-Policy with a per-request nonce** (`strict-dynamic`, `object-src 'none'`, `frame-ancestors 'none'`). |
| Injection | Every request body is validated by a **zod** schema (unknown fields stripped, sizes capped at 16 KB). All SQL uses parameterised tagged templates; nothing is concatenated. |
| Security headers | HSTS (preload), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP/CORP. `X-Powered-By` removed. |
| Open redirect | The post-login `next` parameter only allows same-site paths. |
| CSV/formula injection | Admin export prefixes cells starting with `= + - @`. |
| Database exposure | Row-Level Security is enabled on every table with no public policies, so Supabase's auto-generated REST API exposes nothing. |
| Audit trail | Logins, failures, lockouts, blocked access, bookings, decisions and admin changes are logged with IP and user agent. A **database trigger blocks UPDATE/DELETE** on `audit_logs`. |
| Error handling | Unhandled errors return a generic message; stack traces never reach the browser. |
| Dependencies | `npm audit`: 0 vulnerabilities. |

## Bonus features

- **Smart conflict resolution**: when a slot is taken, a pop-up offers the nearest free slots of the same length, and similar rooms (same type, enough seats) that are free at the requested time. One click rebooks.
- **No room hoarding**: one person can't hold two rooms at the same time. The pop-up names the booking that's in the way and offers times that suit both the room and the user.
- **"Free between" search**: find every room free for a specific time window.
- **QR door signs**: a printable A4 sign per room. Scan it at the door to see today's schedule and book.
- **Live lobby board** (`/board`): every room today with *Free now / In use until*, auto-refreshing for a TV screen. It shows times only, never who booked.
- **In-app notifications**: approvals and rejections (with the admin's reason) appear under the bell.
- **Add to calendar**: `.ics` download for Google Calendar, Outlook and Apple.
- **Admin dashboard**: pending queue with each room's day timeline, requester history, today's numbers, weekly utilisation, and busiest rooms.
- **Room management**: add, edit, or close rooms for renovation without touching code.
- **User management**: unlock locked accounts, suspend misuse (signs the user out everywhere immediately).
- **CSV export** for the Facilities Office (opens in Excel).
- **Security Centre**: 24-hour threat counters and a filterable audit log.
- **Account page**: active devices with *sign out other devices*, and password change.
- **Booking policy**: opening hours, 30-minute steps, 4-hour max, 60 days ahead, max 8 active per person, can't be in two rooms at once, attendees ≤ capacity, no past bookings. All configurable by environment variable.
- **Accessibility**: keyboard focus styles, skip link, screen-reader descriptions of every timeline, a high-legibility font (Atkinson Hyperlegible), patterns as well as colour for pending slots, and reduced-motion support.
- **Mobile-friendly** from 360 px up.

---

## Tech stack

- **Next.js 16** (App Router, React 19, TypeScript): pages and API in one codebase
- **PostgreSQL** on **Supabase**, accessed with `postgres.js`
- **Tailwind CSS 4**, lucide icons, self-hosted fonts (no third-party requests)
- **zod** validation, **bcryptjs** hashing, **qrcode**
- Hosted on **Vercel** (HTTPS)

## Database design

```
users ─┬─< sessions          (hashed session tokens, revocable)
       ├─< bookings >── rooms
       ├─< notifications
       └─< audit_logs        (append-only, trigger-protected)
rate_limits                  (fixed-window counters)
```

- `bookings.status`: `pending | approved | rejected | cancelled`
- `bookings_no_overlap`: GiST exclusion constraint on `(room_id, tstzrange(start_time, end_time))` for pending and approved rows
- Check constraints on every length, range and time order; enums for roles, room types and statuses
- Full schema: [`db/schema.sql`](db/schema.sql)

## Run locally

```bash
npm install
cp .env.example .env.local      # put your DATABASE_URL in it
npm run db:setup                # creates tables and loads demo data
npm run dev                     # http://localhost:3000
```

`npm run db:setup -- --reset` wipes and reloads the demo data. Booking dates are generated relative to today, so the demo always looks current.

Run the end-to-end check (41 tests covering all 8 demo steps and the security controls) against any deployment:

```bash
BASE_URL=https://pu-roombook.vercel.app node scripts/smoke-test.mjs
```

## Deploy (about 10 minutes)

1. Create a Supabase project. Copy **Connect → Transaction pooler** URI (port 6543).
2. Run `npm run db:setup` once with that `DATABASE_URL`.
3. Import the GitHub repo in Vercel. Add the env vars `DATABASE_URL` and `APP_URL`, then deploy.
4. For the real university rollout, also set `ALLOWED_EMAIL_DOMAINS=pu.edu.bd`, change the admin password and the database password, and confirm each room's seats and facilities with the Facilities Office in **Admin → Rooms** (the 18 rooms are real; seat counts are estimates).

## Project structure

```
db/schema.sql              tables, constraints, RLS, audit trigger
scripts/db-setup.mjs       schema + demo seed
scripts/smoke-test.mjs     41 end-to-end checks
src/proxy.ts               CSP nonce + login redirect
src/lib/                   auth, db, booking rules, validation, security helpers
src/app/api/               JSON APIs (auth, bookings, admin)
src/app/                   pages (rooms, bookings, admin, board, account)
src/components/            UI components
```

## AI usage

As the handbook allows, we used AI coding assistants (Claude) to help write and review code. The two of us designed the features, tested every flow, and can explain any part of the code.

## Credits

Fonts: Atkinson Hyperlegible (Braille Institute) and Barlow Condensed (Jeremy Tribby), both under the SIL Open Font License.
