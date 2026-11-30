#!/usr/bin/env node
/**
 * PU RoomBook — database setup & seed.
 *
 *   npm run db:setup              -> create/upgrade schema, seed only if the DB is empty
 *   npm run db:setup -- --reset   -> wipe all data and re-seed (demo reset)
 *
 * Reads DATABASE_URL from the environment or from .env.local / .env.
 * Booking dates are generated relative to "today" (Asia/Dhaka) so the demo
 * always shows a realistic, current schedule.
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import postgres from "postgres";
import bcrypt from "bcryptjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// --- tiny .env loader (no extra dependency) ---------------------------
for (const file of [".env.local", ".env"]) {
  const p = path.join(root, file);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}
const isLocal = /localhost|127\.0\.0\.1|host=\/tmp/.test(url);
const sql = postgres(url, { ssl: isLocal ? false : "require", prepare: false, max: 1, onnotice: () => {} });

const args = new Set(process.argv.slice(2));
const RESET = args.has("--reset");
const SEED_ONLY = args.has("--seed-only");

// --- seed data -----------------------------------------------------------
const PASSWORDS = { admin: "Admin@2026", user: "User@2026" };

const USERS = [
  { key: "admin", name: "Facilities Office (Admin)", email: "admin@pu.edu.bd", role: "admin", account_type: "staff", department: "Facilities & Estate" },
  { key: "tanvir", name: "Tanvir Ahmed", email: "tanvir@pu.edu.bd", role: "user", account_type: "student", student_id: "2231001", department: "CSE" },
  { key: "nusrat", name: "Nusrat Jahan", email: "nusrat@pu.edu.bd", role: "user", account_type: "student", student_id: "2232045", department: "EEE" },
  { key: "pucsc", name: "Rafi Hasan", email: "pucsc@pu.edu.bd", role: "user", account_type: "club", club_name: "PU Cyber Security Club", department: "CSE" },
];

// Real rooms of Presidency University's Gulshan campus, recorded on a walk-through
// on 30 Nov 2026 (door signs). Room numbers, names, types and floors are real.
// Seat counts and facilities are ESTIMATES: confirm with the Facilities Office.
// [code, name, building, floor, type, seats, facilities, description]
const B = "Main Campus";
const ROOMS = [
  ["401", "University Auditorium", B, 4, "seminar", 250, ["projector", "ac", "sound_system", "microphone", "wifi"], "Main auditorium near Lift 3. Workshops, guest talks, fests."],
  ["323", "Advanced Research Lab", B, 3, "lab", 20, ["computers", "ac", "wifi", "whiteboard"], "Research space for thesis and project groups."],
  ["502", "Computer Lab", B, 5, "lab", 40, ["computers", "projector", "ac", "wifi"], "Computer & Data Analytics lab for all departments."],
  ["510", "Digital Logic Design & Electronics Lab", B, 5, "lab", 30, ["ac", "whiteboard"], "EEE/CSE lab for digital logic and electronics."],
  ["513", "Electrical Circuit & Control Lab", B, 5, "lab", 30, ["ac", "whiteboard"], "EEE lab for circuits and control systems."],
  ["413", "Communication & Microprocessor Lab", B, 4, "lab", 30, ["computers", "ac", "whiteboard"], "EEE lab for communication and microprocessors."],
  ["410", "Electrical Machine & Energy Conversion Lab", B, 4, "lab", 30, ["ac", "whiteboard"], "EEE lab for machines and energy conversion."],
  ["125", "Water Resources Engineering Lab (Hydraulics)", B, 1, "lab", 30, ["whiteboard"], "Civil Engineering hydraulics lab."],
  ["104", "Structural Engineering Lab (SM Lab)", B, 1, "lab", 30, ["whiteboard"], "Civil Engineering structural mechanics lab."],
  ["105", "Physics, Chemistry & Water/Wastewater Lab", B, 1, "lab", 30, ["whiteboard"], "Shared lab for physics, chemistry and environmental engineering."],
  ["324", "Classroom 324", B, 3, "classroom", 50, ["projector", "ac", "whiteboard"], null],
  ["419", "Classroom 419", B, 4, "classroom", 45, ["projector", "whiteboard"], null],
  ["520", "Classroom 520", B, 5, "classroom", 45, ["projector", "whiteboard"], null],
  ["524", "Classroom 524", B, 5, "classroom", 50, ["projector", "whiteboard", "wifi"], null],
  ["601", "Classroom 601", B, 6, "classroom", 50, ["projector", "whiteboard"], null],
  ["605", "Classroom 605", B, 6, "classroom", 50, ["projector", "whiteboard"], null],
  ["610", "Classroom 610", B, 6, "classroom", 60, ["projector", "whiteboard"], null],
  ["612", "Classroom 612", B, 6, "classroom", 45, ["projector", "whiteboard"], null],
];

// [roomCode, userKey, dayOffset, start, end, status, title, attendees, adminNote]
const BOOKINGS = [
  ["401", "pucsc", -3, "10:00", "12:00", "approved", "Intro to CTF Workshop", 90],
  ["502", "tanvir", -2, "14:00", "16:00", "approved", "Data Structures Study Group", 25],
  ["324", "nusrat", -1, "09:00", "10:30", "rejected", "Debate Club Practice", 30, "Room reserved for a make-up class at that time."],
  ["401", "pucsc", -1, "15:00", "18:00", "approved", "Freshers' Orientation", 220],
  ["401", "pucsc", 0, "09:00", "11:00", "approved", "WebFusion Practical Workshop", 100],
  ["401", "tanvir", 0, "14:00", "16:00", "pending", "Thesis Pre-defence Rehearsal", 40],
  ["502", "nusrat", 0, "10:00", "12:00", "approved", "Python Bootcamp (Day 1)", 35],
  ["413", "pucsc", 0, "13:00", "15:00", "pending", "Wireshark Hands-on Session", 25],
  ["324", "tanvir", 1, "08:30", "10:00", "approved", "Algorithms Make-up Tutorial", 45],
  ["401", "pucsc", 1, "11:00", "13:00", "pending", "Hackathon Team Briefing", 80],
  ["323", "nusrat", 1, "15:00", "17:00", "approved", "Robotics Team Meetup", 18],
  ["520", "tanvir", 1, "10:00", "11:00", "cancelled", "Project Group Meeting", 8],
  ["610", "nusrat", 2, "09:00", "12:00", "pending", "Model UN Rehearsal", 55],
  ["502", "pucsc", 2, "13:00", "16:00", "approved", "Capture The Flag Practice", 38],
  ["520", "tanvir", 2, "16:00", "17:00", "approved", "FYP Supervisor Meeting", 6],
  ["401", "pucsc", 3, "10:00", "13:00", "pending", "CSE Fest Opening Ceremony", 240],
  ["513", "tanvir", 3, "14:00", "16:00", "approved", "Circuit Lab Extra Session", 28],
  ["524", "nusrat", 4, "11:00", "12:30", "pending", "Photography Club Exhibition Planning", 30],
  ["401", "tanvir", 5, "15:00", "17:00", "rejected", "Movie Screening Night", 100, "The auditorium is not available for entertainment events on weekdays."],
];

function dhakaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const at = (date, time) => new Date(`${date}T${time}:00+06:00`);

async function main() {
  if (!SEED_ONLY) {
    console.log("• Applying schema …");
    await sql.unsafe(readFileSync(path.join(root, "db", "schema.sql"), "utf8"));
    console.log("  ✓ schema ready");
  }

  if (RESET) {
    console.log("• --reset: wiping data …");
    await sql`alter table audit_logs disable trigger audit_logs_no_update`;
    await sql`truncate audit_logs, notifications, bookings, sessions, rate_limits, rooms, users restart identity cascade`;
    await sql`alter table audit_logs enable trigger audit_logs_no_update`;
  }

  const [{ count }] = await sql`select count(*)::int as count from rooms`;
  if (count > 0) {
    console.log(`• Database already has ${count} rooms — skipping seed (use --reset to re-seed).`);
    return;
  }

  console.log("• Seeding users, rooms and bookings …");
  const adminHash = await bcrypt.hash(PASSWORDS.admin, 12);
  const userHash = await bcrypt.hash(PASSWORDS.user, 12);
  const userIds = {};
  for (const u of USERS) {
    const [row] = await sql`
      insert into users (name, email, password_hash, role, account_type, student_id, department, club_name)
      values (${u.name}, ${u.email}, ${u.role === "admin" ? adminHash : userHash}, ${u.role},
              ${u.account_type}, ${u.student_id ?? null}, ${u.department ?? null}, ${u.club_name ?? null})
      returning id`;
    userIds[u.key] = row.id;
  }

  const roomIds = {};
  for (const [code, name, building, floor, type, capacity, facilities, description] of ROOMS) {
    const [row] = await sql`
      insert into rooms (code, name, building, floor, type, capacity, facilities, description)
      values (${code}, ${name}, ${building}, ${floor}, ${type}, ${capacity}, ${facilities}, ${description})
      returning id`;
    roomIds[code] = row.id;
  }

  const today = dhakaToday();
  for (const [code, userKey, offset, start, end, status, title, attendees, note] of BOOKINGS) {
    const date = addDays(today, offset);
    const reviewed = status === "approved" || status === "rejected";
    await sql`
      insert into bookings (room_id, user_id, title, attendees, start_time, end_time, status,
                            admin_note, reviewed_by, reviewed_at, cancelled_at)
      values (${roomIds[code]}, ${userIds[userKey]}, ${title}, ${attendees}, ${at(date, start)}, ${at(date, end)},
              ${status}, ${note ?? null}, ${reviewed ? userIds.admin : null}, ${reviewed ? new Date() : null},
              ${status === "cancelled" ? new Date() : null})`;
  }

  await sql`insert into audit_logs (action, details) values ('system.seed', ${sql.json({ rooms: ROOMS.length, bookings: BOOKINGS.length, users: USERS.length })})`;

  console.log(`  ✓ ${USERS.length} users, ${ROOMS.length} rooms, ${BOOKINGS.length} bookings`);
  console.log("\n  Demo logins:");
  console.log(`   Admin : admin@pu.edu.bd   / ${PASSWORDS.admin}`);
  console.log(`   User  : tanvir@pu.edu.bd  / ${PASSWORDS.user}`);
  console.log(`   User  : nusrat@pu.edu.bd  / ${PASSWORDS.user}`);
  console.log(`   Club  : pucsc@pu.edu.bd   / ${PASSWORDS.user}`);
}

main()
  .then(() => sql.end())
  .catch(async (err) => {
    console.error("✖ Setup failed:", err.message);
    await sql.end();
    process.exit(1);
  });
