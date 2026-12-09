-- =====================================================================
-- Breaks (e.g. the daily 1-hour lunch break) within an open attendance day.
-- Run after 002 and 003. Does not drop anything.
-- =====================================================================

create table if not exists public.attendance_breaks (
  id            uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  employee_id   uuid not null references public.employees(id) on delete cascade,
  break_start   timestamptz not null default now(),
  break_end     timestamptz,
  note          text check (note is null or length(note) <= 300),
  created_at    timestamptz not null default now(),
  constraint break_out_after_in check (break_end is null or break_end >= break_start)
);
create index if not exists attendance_breaks_attendance_idx on public.attendance_breaks (attendance_id);
-- only one open break per attendance day
create unique index if not exists attendance_breaks_one_open on public.attendance_breaks (attendance_id) where break_end is null;

alter table public.attendance_breaks enable row level security;
drop policy if exists ab_read on public.attendance_breaks;
create policy ab_read on public.attendance_breaks for select to authenticated using (is_admin() or employee_id = my_employee_id());
-- no direct insert/update/delete policies: all writes go through start_break() / end_break() (security definer)

create or replace function public.start_break(p_note text default null) returns public.attendance_breaks
language plpgsql security definer set search_path = public as $$
declare
  me  uuid := my_employee_id();
  att public.attendance;
  rec public.attendance_breaks;
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  select * into att from public.attendance where employee_id = me and check_out is null order by check_in desc limit 1;
  if not found then raise exception 'You need to be checked in to start a break.'; end if;
  if exists (select 1 from public.attendance_breaks where attendance_id = att.id and break_end is null) then
    raise exception 'You are already on a break.';
  end if;
  insert into public.attendance_breaks (attendance_id, employee_id, break_start, note)
  values (att.id, me, now(), nullif(trim(coalesce(p_note, '')), ''))
  returning * into rec;
  return rec;
end $$;

create or replace function public.end_break(p_note text default null) returns public.attendance_breaks
language plpgsql security definer set search_path = public as $$
declare
  me  uuid := my_employee_id();
  rec public.attendance_breaks;
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  select b.* into rec from public.attendance_breaks b
    join public.attendance a on a.id = b.attendance_id
   where b.employee_id = me and b.break_end is null and a.check_out is null
   order by b.break_start desc limit 1 for update;
  if not found then raise exception 'You are not on a break right now.'; end if;
  update public.attendance_breaks
     set break_end = now(), note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note)
   where id = rec.id
  returning * into rec;
  return rec;
end $$;

-- checking out while on break automatically ends the break first, so a forgotten
-- "resume" never leaves an open break behind
create or replace function public.check_out(p_note text default null) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  me  uuid := my_employee_id();
  rec public.attendance;
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  select * into rec from public.attendance where employee_id = me and check_out is null order by check_in desc limit 1 for update;
  if not found then raise exception 'You are not checked in right now.'; end if;
  update public.attendance_breaks set break_end = now() where attendance_id = rec.id and break_end is null;
  update public.attendance
     set check_out = now(),
         note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note)
   where id = rec.id
  returning * into rec;
  return rec;
end $$;

revoke all on function public.start_break(text), public.end_break(text) from anon, public;
grant execute on function public.start_break(text), public.end_break(text) to authenticated;
revoke all on public.attendance_breaks from anon;
grant select on public.attendance_breaks to authenticated;
