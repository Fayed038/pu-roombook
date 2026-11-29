-- =====================================================================
-- PU RoomBook — database schema (PostgreSQL 15+ / Supabase)
-- Safe to run more than once: every statement is idempotent.
-- =====================================================================

-- btree_gist: lets "=" and "&&" share one GiST index (the overlap guard)
-- citext:     case-insensitive emails
-- On Supabase they go in the "extensions" schema (keeps "public" clean, per the security advisor).
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    create extension if not exists btree_gist with schema extensions;
    create extension if not exists citext with schema extensions;
  else
    create extension if not exists btree_gist;
    create extension if not exists citext;
  end if;
end $$;

-- ---------- Enums ----------------------------------------------------
do $$ begin
  create type user_role as enum ('user', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type account_type as enum ('student', 'club', 'faculty', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin
  create type room_type as enum ('classroom', 'lab', 'seminar');
exception when duplicate_object then null; end $$;

do $$ begin
  create type booking_status as enum ('pending', 'approved', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

-- ---------- Users ----------------------------------------------------
create table if not exists users (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 2 and 80),
  email           citext not null unique check (char_length(email) <= 120),
  password_hash   text not null,
  role            user_role not null default 'user',
  account_type    account_type not null default 'student',
  student_id      text check (student_id is null or char_length(student_id) <= 20),
  department      text check (department is null or char_length(department) <= 80),
  club_name       text check (club_name is null or char_length(club_name) <= 80),
  is_active       boolean not null default true,
  failed_logins   int not null default 0,
  locked_until    timestamptz,
  last_login_at   timestamptz,
  password_changed_at timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

-- ---------- Sessions (server-side, revocable) ------------------------
-- The browser only holds a random 256-bit token; we store its SHA-256 hash.
-- A stolen database dump therefore cannot be replayed as a live session.
create table if not exists sessions (
  id          text primary key,                 -- sha256(token) hex
  user_id     uuid not null references users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at  timestamptz not null,
  ip          text,
  user_agent  text
);
create index if not exists sessions_user_idx on sessions(user_id);
create index if not exists sessions_expiry_idx on sessions(expires_at);

-- ---------- Rooms ----------------------------------------------------
create table if not exists rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (char_length(code) between 2 and 20),
  name        text not null check (char_length(name) between 2 and 80),
  building    text not null check (char_length(building) between 1 and 60),
  floor       int  not null default 0 check (floor between -2 and 50),
  type        room_type not null,
  capacity    int  not null check (capacity between 1 and 2000),
  facilities  text[] not null default '{}',
  description text check (description is null or char_length(description) <= 500),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists rooms_type_idx on rooms(type) where is_active;

-- ---------- Bookings -------------------------------------------------
create table if not exists bookings (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references rooms(id) on delete restrict,
  user_id       uuid not null references users(id) on delete cascade,
  title         text not null check (char_length(title) between 3 and 100),
  purpose       text check (purpose is null or char_length(purpose) <= 500),
  attendees     int  not null check (attendees between 1 and 2000),
  start_time    timestamptz not null,
  end_time      timestamptz not null,
  status        booking_status not null default 'pending',
  admin_note    text check (admin_note is null or char_length(admin_note) <= 300),
  reviewed_by   uuid references users(id) on delete set null,
  reviewed_at   timestamptz,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  constraint booking_time_order check (end_time > start_time),
  constraint booking_max_length check (end_time - start_time <= interval '12 hours')
);
create index if not exists bookings_room_time_idx on bookings(room_id, start_time);
create index if not exists bookings_user_idx on bookings(user_id, start_time desc);
create index if not exists bookings_status_idx on bookings(status, start_time);

-- THE double-booking guard. The database itself refuses two Pending/Approved
-- bookings for the same room whose [start, end) ranges overlap — even if two
-- requests arrive at the same millisecond. Rejected/Cancelled rows are ignored.
do $$ begin
  alter table bookings add constraint bookings_no_overlap
    exclude using gist (
      room_id with =,
      tstzrange(start_time, end_time, '[)') with &&
    ) where (status in ('pending', 'approved'));
exception when duplicate_object or duplicate_table then null; end $$;

-- ---------- Notifications -------------------------------------------
create table if not exists notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  message     text not null,
  link        text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications(user_id, is_read, created_at desc);

-- ---------- Audit log (append-only) ----------------------------------
create table if not exists audit_logs (
  id          bigserial primary key,
  actor_id    uuid references users(id) on delete set null,
  action      text not null,
  target_type text,
  target_id   text,
  details     jsonb not null default '{}'::jsonb,
  ip          text,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_logs(created_at desc);
create index if not exists audit_action_idx on audit_logs(action, created_at desc);

-- Audit rows can be added but never edited or deleted, even by the app.
create or replace function audit_logs_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
drop trigger if exists audit_logs_no_update on audit_logs;
create trigger audit_logs_no_update before update or delete on audit_logs
  for each row execute function audit_logs_immutable();

-- ---------- Rate limiting (fixed window counters) ---------------------
create table if not exists rate_limits (
  key          text primary key,
  count        int not null,
  window_start timestamptz not null
);

-- ---------- Lock the tables away from Supabase's public REST API -------
-- The app talks to Postgres directly with the server-side connection string.
-- Turning on RLS with no policies means Supabase's auto-generated REST/GraphQL
-- API (anon / authenticated keys) can read or write NOTHING.
alter table users          enable row level security;
alter table sessions       enable row level security;
alter table rooms          enable row level security;
alter table bookings       enable row level security;
alter table notifications  enable row level security;
alter table audit_logs     enable row level security;
alter table rate_limits    enable row level security;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on all tables in schema public from authenticated';
    execute 'revoke all on all sequences in schema public from authenticated';
  end if;
end $$;
