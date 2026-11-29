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

const ROOMS = [
  ["MB-401", "Seminar Hall 401", "Main Building", 4, "seminar", 120, ["projector", "ac", "sound_system", "microphone", "wifi", "wheelchair_access"], "Main seminar hall used for workshops and guest talks."],
  ["MB-302", "Classroom 302", "Main Building", 3, "classroom", 50, ["projector", "ac", "whiteboard", "wifi"], null],
  ["MB-303", "Classroom 303", "Main Building", 3, "classroom", 50, ["projector", "whiteboard", "wifi"], null],
  ["MB-504", "Classroom 504", "Main Building", 5, "classroom", 60, ["smart_board", "ac", "wifi"], "Smart-board classroom."],
  ["AB-201", "Classroom 201", "Academic Building", 2, "classroom", 40, ["projector", "whiteboard", "wifi", "wheelchair_access"], null],
  ["AB-205", "Classroom 205", "Academic Building", 2, "classroom", 45, ["projector", "ac", "whiteboard"], null],
  ["AB-610", "Lecture Theatre 610", "Academic Building", 6, "classroom", 90, ["projector", "ac", "sound_system", "microphone", "wifi"], "Tiered lecture theatre."],
  ["CL-01", "Computer Lab 1", "Main Building", 2, "lab", 40, ["computers", "projector", "ac", "wifi"], "40 workstations, Windows + Ubuntu dual boot."],
  ["CL-02", "Computer Lab 2", "Main Building", 2, "lab", 40, ["computers", "projector", "ac", "wifi"], "40 workstations with VS Code, Python, Java."],
  ["NSL-01", "Networking & Security Lab", "Academic Building", 3, "lab", 30, ["computers", "ac", "wifi", "whiteboard"], "Cisco racks and an isolated network for security practice."],
  ["EL-01", "Electronics Lab", "Academic Building", 1, "lab", 30, ["ac", "whiteboard"], "Oscilloscopes, breadboards, power supplies."],
  ["AIR-01", "AI & Robotics Lab", "Innovation Centre", 1, "lab", 24, ["computers", "ac", "smart_board", "wifi"], "GPU workstations and robotics kits."],
  ["CR-01", "Conference Room", "Admin Building", 2, "seminar", 20, ["video_conference", "ac", "smart_board", "wifi"], "For meetings, vivas and interviews."],
  ["AUD", "Central Auditorium", "Main Building", 0, "seminar", 300, ["projector", "ac", "sound_system", "microphone", "wheelchair_access"], "Large events, convocation rehearsals, fests."],
];

// [roomCode, userKey, dayOffset, start, end, status, title, attendees, adminNote]
const BOOKINGS = [
  ["MB-401", "pucsc", -3, "10:00", "12:00", "approved", "Intro to CTF Workshop", 90],
  ["CL-01", "tanvir", -2, "14:00", "16:00", "approved", "Data Structures Study Group", 25],
  ["MB-302", "nusrat", -1, "09:00", "10:30", "rejected", "Debate Club Practice", 30, "Room reserved for a make-up class at that time."],
  ["AUD", "pucsc", -1, "15:00", "18:00", "approved", "Freshers' Orientation", 250],
  ["MB-401", "pucsc", 0, "09:00", "11:00", "approved", "WebFusion Practical Workshop", 100],
  ["MB-401", "tanvir", 0, "14:00", "16:00", "pending", "Thesis Pre-defence Rehearsal", 40],
  ["CL-01", "nusrat", 0, "10:00", "12:00", "approved", "Python Bootcamp (Day 1)", 35],
  ["NSL-01", "pucsc", 0, "13:00", "15:00", "pending", "Wireshark Hands-on Session", 25],
  ["MB-302", "tanvir", 1, "08:30", "10:00", "approved", "Algorithms Make-up Tutorial", 45],
  ["MB-401", "pucsc", 1, "11:00", "13:00", "pending", "Hackathon Team Briefing", 80],
  ["AIR-01", "nusrat", 1, "15:00", "17:00", "approved", "Robotics Team Meetup", 18],
  ["CR-01", "tanvir", 1, "10:00", "11:00", "cancelled", "Project Group Meeting", 8],
  ["AB-610", "nusrat", 2, "09:00", "12:00", "pending", "Model UN Rehearsal", 70],
  ["CL-02", "pucsc", 2, "13:00", "16:00", "approved", "Capture The Flag Practice", 38],
  ["CR-01", "tanvir", 2, "16:00", "17:00", "approved", "FYP Supervisor Meeting", 6],
  ["AUD", "pucsc", 3, "10:00", "13:00", "pending", "CSE Fest Opening Ceremony", 280],
  ["EL-01", "tanvir", 3, "14:00", "16:00", "approved", "Circuit Lab Extra Session", 28],
  ["MB-504", "nusrat", 4, "11:00", "12:30", "pending", "Photography Club Exhibition Planning", 30],
  ["MB-401", "tanvir", 5, "15:00", "17:00", "rejected", "Movie Screening Night", 100, "Seminar hall is not available for entertainment events on weekdays."],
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
