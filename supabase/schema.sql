-- =====================================================================
-- GTeams Staff Portal — database schema (Supabase / Postgres 15+)
-- Run once in: Supabase Dashboard → SQL Editor → New query → Run
-- ⚠ Running it again ERASES all portal data (staff, leave, logins links).
--   It only touches the portal's own tables — nothing else in the project.
--
-- Security model
--   • Nobody can sign up. Logins are created by an admin (Accounts page)
--     or by the bootstrap script.
--   • Every table has Row Level Security.
--       admin    → sees and edits everything
--       employee → sees only their own record, their own leave, public
--                  holidays and notices; can apply for / cancel leave and
--                  update their own contact details (through functions).
--   • The anon (logged-out) role has no access to anything.
--   • Every change to staff records, leave and logins is written to
--     audit_log by triggers (sensitive values are never copied there).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- clean slate (portal objects only) ----------
drop table if exists public.portal_notifications, public.audit_log, public.notices, public.holidays,
  public.leave_requests, public.leave_types, public.employment_history, public.portal_users, public.employees cascade;
drop function if exists public.is_admin() cascade;
drop function if exists public.my_employee_id() cascade;
drop function if exists public.business_days(date, date, boolean) cascade;
drop function if exists public.update_my_contact(text, text, text, text, text, text) cascade;
drop function if exists public.cancel_my_leave(uuid) cascade;
drop function if exists public.review_leave(uuid, text, text) cascade;

-- =====================================================================
-- Tables
-- =====================================================================
create table public.employees (
  id                  uuid primary key default gen_random_uuid(),
  employee_code       text unique,
  full_name           text not null check (length(full_name) between 1 and 120),
  category            text not null default 'staff' check (category in ('staff', 'ai_intern')),
  status              text not null default 'active' check (status in ('active', 'on_leave', 'former')),
  job_title           text,
  email               text,
  phone               text,
  guardian_phone      text,
  guardian_relation   text,
  date_of_birth       date,
  address             text,
  -- identity & bank (sensitive)
  pan_number          text,
  citizenship_number  text,
  cit_number          text,
  bank_name           text,
  account_number      text,
  account_holder_name text,
  salary_ctc          numeric(12, 2) check (salary_ctc is null or salary_ctc >= 0),
  -- employment
  start_date_ad       date,
  start_date_bs       text check (start_date_bs is null or start_date_bs ~ '^\d{4}-\d{2}-\d{2}$'),
  end_date            date,
  -- placement (mostly AI interns)
  client_company      text,
  reporting_manager   text,
  manager_contact     text,
  working_hours       text,
  working_days        text,
  work_location       text,
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  created_by          uuid,
  updated_by          uuid
);
create index on public.employees (category, status);

create table public.employment_history (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.employees(id) on delete cascade,
  category      text not null check (category in ('staff', 'ai_intern')),
  title         text,
  start_date    date,
  start_date_bs text,
  end_date      date,
  salary        numeric(12, 2),
  note          text,
  created_at    timestamptz not null default now()
);
create index on public.employment_history (employee_id);

-- one row per login (auth.users). Admin accounts need not be employees.
create table public.portal_users (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9._-]{2,40}$'),
  display_name text not null,
  role         text not null default 'employee' check (role in ('admin', 'employee')),
  employee_id  uuid unique references public.employees(id) on delete set null,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.leave_types (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique,
  color            text not null default '#1593b8' check (color ~ '^#[0-9a-fA-F]{6}$'),
  annual_allowance numeric(5, 1),          -- null = no fixed limit
  paid             boolean not null default true,
  active           boolean not null default true,
  position         int not null default 0,
  created_at       timestamptz not null default now()
);

create table public.leave_requests (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.employees(id) on delete cascade,
  leave_type_id uuid not null references public.leave_types(id),
  start_date    date not null,
  end_date      date not null,
  half_day      boolean not null default false,
  days          numeric(5, 1) not null default 0,
  reason        text not null check (length(reason) between 1 and 1000),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  admin_note    text check (admin_note is null or length(admin_note) <= 1000),
  reviewed_by   uuid references public.portal_users(id) on delete set null,
  reviewed_at   timestamptz,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_date >= start_date),
  check (not half_day or start_date = end_date)
);
create index on public.leave_requests (employee_id, start_date);
create index on public.leave_requests (status);

create table public.holidays (
  id         uuid primary key default gen_random_uuid(),
  date       date not null unique,
  name       text not null check (length(name) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.notices (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (length(title) between 1 and 160),
  body       text not null default '' check (length(body) <= 5000),
  pinned     boolean not null default false,
  created_by uuid references public.portal_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.portal_notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.portal_users(id) on delete cascade,
  kind         text not null,
  title        text not null,
  body         text,
  link         text,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index on public.portal_notifications (recipient_id, created_at desc);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  actor_name text,
  action     text not null,          -- created / updated / deleted / approved …
  entity     text not null,          -- employee / leave / login / holiday / notice / leave_type
  entity_id  uuid,
  summary    text not null,
  fields     text[],                 -- names of changed fields (values are never stored)
  created_at timestamptz not null default now()
);
create index on public.audit_log (created_at desc);

-- =====================================================================
-- Helper functions
-- =====================================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from portal_users where id = auth.uid() and role = 'admin' and active)
$$;

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select employee_id from portal_users where id = auth.uid() and active
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from portal_users where id = auth.uid() and active)
$$;

create or replace function public.actor_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select display_name from portal_users where id = auth.uid()), 'System')
$$;

-- Mon–Fri working days between two dates, minus public holidays
create or replace function public.business_days(d1 date, d2 date, half boolean default false) returns numeric
language sql stable security definer set search_path = public as $$
  select case when half then
           case when extract(isodow from d1) < 6 and not exists (select 1 from holidays where date = d1) then 0.5 else 0 end
         else (
           select count(*)::numeric from generate_series(d1, d2, interval '1 day') g(d)
           where extract(isodow from g.d) < 6 and not exists (select 1 from holidays h where h.date = g.d::date)
         ) end
$$;

-- =====================================================================
-- Triggers
-- =====================================================================
create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.employees_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
create trigger employees_stamp before insert or update on public.employees for each row execute function public.employees_stamp();
create trigger profiles_touch before update on public.portal_users for each row execute function public.touch();
create trigger notices_touch before update on public.notices for each row execute function public.touch();

-- leave: server-side validation (days are always recalculated here; employees can't fake them)
create or replace function public.leave_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare overlap int;
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if not is_admin() then
      new.status := 'pending'; new.reviewed_by := null; new.reviewed_at := null; new.admin_note := null;
    end if;
  end if;
  if new.half_day then new.end_date := new.start_date; end if;
  new.days := business_days(new.start_date, new.end_date, new.half_day);
  if new.days = 0 and new.status in ('pending', 'approved') then
    raise exception 'The selected dates are all weekends or holidays.';
  end if;
  if new.status in ('pending', 'approved') then
    select count(*) into overlap from leave_requests
     where employee_id = new.employee_id and id <> new.id and status in ('pending', 'approved')
       and daterange(start_date, end_date, '[]') && daterange(new.start_date, new.end_date, '[]');
    if overlap > 0 then raise exception 'This overlaps with another leave request.'; end if;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger leave_validate before insert or update on public.leave_requests for each row execute function public.leave_validate();

-- notifications
create or replace function public.notify_leave() returns trigger
language plpgsql security definer set search_path = public as $$
declare emp text; who uuid; typ text; span text;
begin
  select full_name into emp from employees where id = new.employee_id;
  select name into typ from leave_types where id = new.leave_type_id;
  span := case when new.start_date = new.end_date then to_char(new.start_date, 'Mon FMDD')
               else to_char(new.start_date, 'Mon FMDD') || ' – ' || to_char(new.end_date, 'Mon FMDD') end;
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into portal_notifications (recipient_id, kind, title, body, link)
    select p.id, 'leave_requested', emp || ' requested ' || typ, span || ' · ' || new.days || ' day(s)', '/leave?id=' || new.id
      from portal_users p where p.role = 'admin' and p.active and p.id is distinct from auth.uid();
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    select id into who from portal_users where employee_id = new.employee_id and active;
    if new.status in ('approved', 'rejected') and who is not null and who is distinct from auth.uid() then
      insert into portal_notifications (recipient_id, kind, title, body, link)
      values (who, 'leave_' || new.status, 'Your ' || typ || ' was ' || new.status,
              span || coalesce(' · ' || nullif(new.admin_note, ''), ''), '/leave?id=' || new.id);
    elsif new.status = 'cancelled' and old.status in ('pending', 'approved') then
      insert into portal_notifications (recipient_id, kind, title, body, link)
      select p.id, 'leave_cancelled', emp || ' cancelled ' || typ, span, '/leave?id=' || new.id
        from portal_users p where p.role = 'admin' and p.active and p.id is distinct from auth.uid();
    end if;
  end if;
  return new;
end $$;
create trigger notify_leave after insert or update on public.leave_requests for each row execute function public.notify_leave();

create or replace function public.notify_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into portal_notifications (recipient_id, kind, title, body, link)
  select p.id, 'notice', 'New notice: ' || new.title, left(new.body, 140), '/notices'
    from portal_users p where p.active and p.id is distinct from auth.uid();
  return new;
end $$;
create trigger notify_notice after insert on public.notices for each row execute function public.notify_notice();

-- audit trail (field names only — never the values of bank / ID numbers)
create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ent text := tg_argv[0];
  rec jsonb := to_jsonb(coalesce(new, old));
  label text;
  changed text[];
  act text := case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end;
begin
  label := coalesce(rec ->> 'full_name', rec ->> 'name', rec ->> 'title', rec ->> 'username', '');
  if ent = 'leave' then
    select e.full_name || ' · ' || lt.name || ' · ' || to_char((rec ->> 'start_date')::date, 'Mon FMDD')
      into label from employees e, leave_types lt
     where e.id = (rec ->> 'employee_id')::uuid and lt.id = (rec ->> 'leave_type_id')::uuid;
  elsif ent = 'holiday' then
    label := (rec ->> 'name') || ' (' || to_char((rec ->> 'date')::date, 'Mon FMDD, YYYY') || ')';
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into changed
      from jsonb_each(to_jsonb(new)) n(k, v)
     where k not in ('updated_at', 'updated_by', 'reviewed_at', 'reviewed_by', 'days')
       and n.v is distinct from (to_jsonb(old) -> k);
    if changed is null then return new; end if;
    if ent = 'leave' then
      if new.status is distinct from old.status then act := new.status; end if;
    end if;
  end if;
  insert into audit_log (actor_id, actor_name, action, entity, entity_id, summary, fields)
  values (auth.uid(), actor_name(), act, ent, (rec ->> 'id')::uuid, coalesce(label, ''), changed);
  return coalesce(new, old);
end $$;
create trigger audit_employees after insert or update or delete on public.employees for each row execute function public.audit('employee');
create trigger audit_history after insert or update or delete on public.employment_history for each row execute function public.audit('history');
create trigger audit_leave after insert or update or delete on public.leave_requests for each row execute function public.audit('leave');
create trigger audit_profiles after insert or update or delete on public.portal_users for each row execute function public.audit('login');
create trigger audit_holidays after insert or update or delete on public.holidays for each row execute function public.audit('holiday');
create trigger audit_notices after insert or update or delete on public.notices for each row execute function public.audit('notice');
create trigger audit_leave_types after insert or update or delete on public.leave_types for each row execute function public.audit('leave_type');

-- =====================================================================
-- Functions employees may call
-- =====================================================================
create or replace function public.update_my_contact(p_phone text, p_email text, p_guardian_phone text, p_guardian_relation text, p_address text, p_dob text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := my_employee_id();
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  if length(coalesce(p_phone, '')) > 30 or length(coalesce(p_guardian_phone, '')) > 30 or length(coalesce(p_email, '')) > 120
     or length(coalesce(p_guardian_relation, '')) > 40 or length(coalesce(p_address, '')) > 300 then
    raise exception 'One of the values is too long.';
  end if;
  update employees set phone = nullif(trim(p_phone), ''), email = nullif(lower(trim(p_email)), ''),
         guardian_phone = nullif(trim(p_guardian_phone), ''), guardian_relation = nullif(trim(p_guardian_relation), ''),
         address = nullif(trim(p_address), ''), date_of_birth = nullif(p_dob, '')::date
   where id = me;
end $$;

create or replace function public.cancel_my_leave(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update leave_requests set status = 'cancelled'
   where id = p_id and employee_id = my_employee_id()
     and (status = 'pending' or (status = 'approved' and start_date > current_date));
  if not found then raise exception 'This request can no longer be cancelled.'; end if;
end $$;

create or replace function public.review_leave(p_id uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only admins can review leave.'; end if;
  if p_decision not in ('approved', 'rejected', 'pending', 'cancelled') then raise exception 'Invalid decision.'; end if;
  update leave_requests set status = p_decision, admin_note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
  if not found then raise exception 'Request not found.'; end if;
end $$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.employees          enable row level security;
alter table public.employment_history enable row level security;
alter table public.portal_users           enable row level security;
alter table public.leave_types        enable row level security;
alter table public.leave_requests     enable row level security;
alter table public.holidays           enable row level security;
alter table public.notices            enable row level security;
alter table public.portal_notifications      enable row level security;
alter table public.audit_log          enable row level security;

-- employees
create policy emp_read  on public.employees for select to authenticated using (is_admin() or id = my_employee_id());
create policy emp_write on public.employees for all    to authenticated using (is_admin()) with check (is_admin());
-- history
create policy hist_read  on public.employment_history for select to authenticated using (is_admin() or employee_id = my_employee_id());
create policy hist_write on public.employment_history for all    to authenticated using (is_admin()) with check (is_admin());
-- profiles: everyone sees their own; admins see all. Writes go through the server (service key) or admins.
create policy prof_read  on public.portal_users for select to authenticated using (id = auth.uid() or is_admin());
create policy prof_write on public.portal_users for update to authenticated using (is_admin()) with check (is_admin());
-- leave types / holidays / notices: any active user reads, admins write
create policy lt_read  on public.leave_types for select to authenticated using (is_active_user());
create policy lt_write on public.leave_types for all    to authenticated using (is_admin()) with check (is_admin());
create policy hol_read  on public.holidays for select to authenticated using (is_active_user());
create policy hol_write on public.holidays for all    to authenticated using (is_admin()) with check (is_admin());
create policy not_read  on public.notices for select to authenticated using (is_active_user());
create policy not_write on public.notices for all    to authenticated using (is_admin()) with check (is_admin());
-- leave requests
create policy lr_read   on public.leave_requests for select to authenticated using (is_admin() or employee_id = my_employee_id());
create policy lr_insert on public.leave_requests for insert to authenticated with check (is_admin() or employee_id = my_employee_id());
create policy lr_admin  on public.leave_requests for update to authenticated using (is_admin()) with check (is_admin());
create policy lr_delete on public.leave_requests for delete to authenticated using (is_admin());
-- notifications: only your own; you may only mark them read
create policy ntf_read   on public.portal_notifications for select to authenticated using (recipient_id = auth.uid());
create policy ntf_update on public.portal_notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy ntf_delete on public.portal_notifications for delete to authenticated using (recipient_id = auth.uid());
-- audit log: admins read; nobody writes directly
create policy audit_read on public.audit_log for select to authenticated using (is_admin());

-- =====================================================================
-- Privileges: anon gets nothing; authenticated gets only what RLS allows
-- =====================================================================
revoke all on all tables    in schema public from anon;
revoke all on all functions in schema public from anon, public;
revoke all on all sequences in schema public from anon;
revoke all on public.audit_log from authenticated;
grant select on public.audit_log to authenticated;
revoke update on public.portal_notifications from authenticated;
grant update (read_at) on public.portal_notifications to authenticated;
revoke insert, delete on public.portal_users from authenticated;
revoke update on public.portal_users from authenticated;
grant update (role, active, display_name, employee_id) on public.portal_users to authenticated;
grant execute on function public.is_admin(), public.my_employee_id(), public.is_active_user(), public.business_days(date, date, boolean),
  public.update_my_contact(text, text, text, text, text, text), public.cancel_my_leave(uuid), public.review_leave(uuid, text, text) to authenticated;

-- =====================================================================
-- Realtime (leave + notifications update live)
-- =====================================================================
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.leave_requests; exception when others then null; end;
    begin alter publication supabase_realtime add table public.portal_notifications; exception when others then null; end;
    begin alter publication supabase_realtime add table public.notices; exception when others then null; end;
  end if;
end $$;

-- =====================================================================
-- Default leave types (edit them later on the Settings page)
-- =====================================================================
insert into public.leave_types (name, color, annual_allowance, paid, position) values
  ('Casual leave',  '#1593b8', 12, true, 1),
  ('Sick leave',    '#e8483a', 12, true, 2),
  ('Unpaid leave',  '#8592a3', null, false, 3),
  ('Work from home','#16a34a', null, true, 4)
on conflict (name) do nothing;
