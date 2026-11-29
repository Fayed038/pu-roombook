#!/usr/bin/env node
/**
 * End-to-end smoke test for the 8 demo steps + security checks.
 *   BASE_URL=https://your-site.vercel.app node scripts/smoke-test.mjs
 * Run against a freshly seeded database. Creates one test user.
 */
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const ORIGIN = new URL(BASE).origin;
let pass = 0;
let failCount = 0;

function check(name, cond, extra = "") {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    failCount++;
    console.log(`  ✖ ${name} ${extra}`);
  }
}

let ipCounter = 10;
function client() {
  let cookie = "";
  const ip = `10.0.0.${ipCounter++}`; // each simulated person on their own network (ignored behind Vercel)
  return async function req(path, { method = "GET", body, origin = ORIGIN } = {}) {
    const headers = { cookie, "x-real-ip": ip };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (origin) headers.origin = origin;
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const [pair] = c.split(";");
      if (/=$/.test(pair) || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) cookie = "";
      else cookie = pair;
    }
    let data = null;
    const ct = res.headers.get("content-type") ?? "";
    data = ct.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
}

function dhakaDate(offset) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

const user = client();
const admin = client();
const anon = client();
const email = `test${Date.now()}@pu.edu.bd`;
const date = dhakaDate(7);

console.log(`Testing ${BASE}\n`);

console.log("1. Register & log in as User");
let r = await user("/api/auth/register", { method: "POST", body: { name: "Test Student", email, password: "Weak", accountType: "student" } });
check("weak password rejected (422)", r.status === 422, JSON.stringify(r.data));
r = await user("/api/auth/register", { method: "POST", body: { name: "Test Student", email, password: "Testing@2026", accountType: "student", department: "CSE" } });
check("register succeeds (201)", r.status === 201, JSON.stringify(r.data));
r = await user("/api/auth/logout", { method: "POST", body: {} });
r = await user("/api/auth/login", { method: "POST", body: { email, password: "Testing@2026" } });
check("login succeeds", r.status === 200 && r.data.redirect === "/rooms", JSON.stringify(r.data));

console.log("2. Search & check room slots");
r = await anon("/rooms?type=lab");
check("room search page renders", r.status === 200 && r.data.includes("Computer Lab"));
const roomId = (r.data.match(/\/rooms\/([0-9a-f-]{36})/) ?? [])[1];
check("found a room id", !!roomId);
r = await anon(`/api/rooms/${roomId}/availability?date=${date}`);
check("availability API returns free gaps", r.status === 200 && Array.isArray(r.data.free), JSON.stringify(r.data));

console.log("3. Request a room booking");
r = await user("/api/bookings", { method: "POST", body: { roomId, date, start: "10:00", end: "12:00", title: "Smoke test meeting", attendees: 10 } });
check("booking created (201)", r.status === 201, JSON.stringify(r.data));
const bookingId = r.data.id;

console.log("4. Show overlap blocked");
const other = client();
const email2 = `test2${Date.now()}@pu.edu.bd`;
await other("/api/auth/register", { method: "POST", body: { name: "Second Student", email: email2, password: "Testing@2026", accountType: "student" } });
r = await other("/api/bookings", { method: "POST", body: { roomId, date, start: "11:00", end: "13:00", title: "Clashing meeting", attendees: 5 } });
check("overlapping booking blocked (409)", r.status === 409, JSON.stringify(r.data));
check("conflict response suggests free slots", Array.isArray(r.data.suggestions) && r.data.suggestions.length > 0, JSON.stringify(r.data.suggestions));
r = await other("/api/bookings", { method: "POST", body: { roomId, date, start: "12:00", end: "13:00", title: "Back-to-back meeting", attendees: 5 } });
check("back-to-back booking (12:00 after 10-12) allowed", r.status === 201, JSON.stringify(r.data));
// concurrency: 5 different people request the same free slot at the same instant — exactly one may win
const tanvir = client();
const club = client();
await tanvir("/api/auth/login", { method: "POST", body: { email: "tanvir@pu.edu.bd", password: "User@2026" } });
await club("/api/auth/login", { method: "POST", body: { email: "pucsc@pu.edu.bd", password: "User@2026" } });
await admin("/api/auth/login", { method: "POST", body: { email: "admin@pu.edu.bd", password: "Admin@2026" } });
const third = client();
await third("/api/auth/register", { method: "POST", body: { name: "Third Student", email: `test3${Date.now()}@pu.edu.bd`, password: "Testing@2026", accountType: "student" } });
const results = await Promise.all([tanvir, club, admin, other, third].map((c) => c("/api/bookings", { method: "POST", body: { roomId, date, start: "15:00", end: "16:00", title: "Race", attendees: 2 } })));
check("5 people, same slot, same instant: exactly 1 succeeds, 4 get 409", results.filter((x) => x.status === 201).length === 1 && results.filter((x) => x.status === 409).length === 4, results.map((x) => x.status).join(","));

console.log("5. Approve request as Admin");
r = await user(`/api/admin/bookings/${bookingId}`, { method: "PATCH", body: { action: "approve" } });
check("normal user gets 403 on admin API", r.status === 403, JSON.stringify(r.data));
r = await user("/admin");
check("normal user gets 403 on admin page", r.status === 403, String(r.status));
r = await anon("/admin");
check("anonymous visitor redirected to login", r.status === 307 || r.status === 308, String(r.status));
r = await admin("/api/auth/login", { method: "POST", body: { email: "admin@pu.edu.bd", password: "Admin@2026" } });
check("admin login", r.status === 200 && r.data.redirect === "/admin", JSON.stringify(r.data));
r = await admin(`/api/admin/bookings/${bookingId}`, { method: "PATCH", body: { action: "reject" } });
check("reject without reason refused (422)", r.status === 422, JSON.stringify(r.data));
r = await admin(`/api/admin/bookings/${bookingId}`, { method: "PATCH", body: { action: "approve" } });
check("admin approves (200)", r.status === 200, JSON.stringify(r.data));
r = await admin(`/api/admin/bookings/${bookingId}`, { method: "PATCH", body: { action: "reject", note: "late" } });
check("can't decide twice (409)", r.status === 409, JSON.stringify(r.data));
r = await user("/bookings");
check("user sees approval notification", r.status === 200 && r.data.includes("Approved"));

console.log("6. View & cancel in My Bookings");
r = await other("/api/bookings/" + bookingId + "/cancel", { method: "POST", body: {} });
check("can't cancel someone else's booking (404)", r.status === 404, JSON.stringify(r.data));
r = await user("/api/bookings/" + bookingId + "/cancel", { method: "POST", body: {} });
check("owner cancels (200)", r.status === 200, JSON.stringify(r.data));
r = await other("/api/bookings", { method: "POST", body: { roomId, date, start: "10:00", end: "11:00", title: "Takes freed slot", attendees: 5 } });
check("cancelled slot becomes free again", r.status === 201, JSON.stringify(r.data));

console.log("7. Security features");
r = await user("/api/bookings", { method: "POST", body: { roomId, date, start: "17:00", end: "18:00", title: "CSRF", attendees: 1 }, origin: "https://evil.example" });
check("cross-site request blocked (403)", r.status === 403, JSON.stringify(r.data));
r = await user("/api/bookings", { method: "POST", body: { roomId: "' OR 1=1 --", date, start: "17:00", end: "18:00", title: "x", attendees: 1 } });
check("SQL-injection-shaped input rejected by validation (422)", r.status === 422);
r = await user("/api/bookings", { method: "POST", body: { roomId, date, start: "17:00", end: "18:00", title: "<script>alert(1)</script>", attendees: 1 } });
check("HTML in titles is stored as text (React escapes it)", r.status === 201);
const page = await user("/bookings");
check("script tag is escaped in page", !page.data.includes("<script>alert(1)</script>"));
const victim = client();
for (let i = 0; i < 5; i++) r = await victim("/api/auth/login", { method: "POST", body: { email: "nusrat@pu.edu.bd", password: "wrong-" + i } });
check("5th wrong password locks the account on this network (423)", r.status === 423, JSON.stringify(r.data));
r = await victim("/api/auth/login", { method: "POST", body: { email: "nusrat@pu.edu.bd", password: "User@2026" } });
check("even the right password is refused while locked", r.status === 423);
r = await anon("/api/auth/login", { method: "POST", body: { email: "nobody@pu.edu.bd", password: "x" } });
check("unknown email gives the same generic error", r.status === 401 && r.data.error === "Invalid email or password");
r = await anon("/rooms");
check("CSP header present", (r.headers.get("content-security-policy") ?? "").includes("nonce-"));
check("X-Frame-Options DENY", r.headers.get("x-frame-options") === "DENY");
check("no X-Powered-By", !r.headers.get("x-powered-by"));
r = await anon("/api/auth/login", { method: "POST", body: "x".repeat(20000) });
check("oversized body rejected (413)", r.status === 413, String(r.status));

console.log("8. Bonus features");
r = await user(`/api/bookings/${bookingId}/ics`);
check("calendar (.ics) download", r.status === 200 && String(r.data).includes("BEGIN:VCALENDAR"));
r = await admin("/api/admin/export");
check("admin CSV export", r.status === 200 && String(r.data).includes("Booking ID"));
r = await user("/api/admin/export");
check("CSV export is admin-only", r.status === 403);
r = await anon("/board");
check("public room board", r.status === 200 && r.data.includes("Today"));
r = await anon(`/rooms/${roomId}/sign`);
check("printable QR door sign", r.status === 200 && r.data.includes("data:image/png;base64"));
r = await admin("/admin/security");
check("security centre shows lockout", r.status === 200 && r.data.includes("Account locked"));
r = await admin("/admin/users");
check("users page shows the network lock", r.status === 200 && r.data.includes("Locked on 1 network"));
r = await admin(`/api/admin/users/${"00000000-0000-0000-0000-000000000000"}`, { method: "POST", body: { action: "unlock" } });
check("unlock unknown user -> 404", r.status === 404);

console.log(`\n${pass} passed, ${failCount} failed`);
process.exit(failCount ? 1 : 0);
