-- =====================================================================
-- GTeams Staff Portal — attendance, weekly reports, billing claims, file uploads
-- Run once in: Supabase Dashboard → SQL Editor → New query → Run
-- Run AFTER schema.sql. Unlike schema.sql this does NOT drop anything,
-- so it is safe to run on a portal that already has data.
-- =====================================================================

-- ---------- attendance ----------
-- One row per person per working day (the day is worked out in Asia/Kathmandu on the server).
create table if not exists public.attendance (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  work_date   date not null,
  check_in    timestamptz not null default now(),
  check_out   timestamptz,
  note        text check (note is null or length(note) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint attendance_one_per_day unique (employee_id, work_date),
  constraint attendance_out_after_in check (check_out is null or check_out >= check_in)
);
create index if not exists attendance_work_date_idx on public.attendance (work_date);
create index if not exists attendance_open_idx on public.attendance (employee_id) where check_out is null;

drop trigger if exists attendance_touch on public.attendance;
create trigger attendance_touch before update on public.attendance for each row execute function public.touch();

alter table public.attendance enable row level security;
drop policy if exists att_read on public.attendance;
drop policy if exists att_insert on public.attendance;
drop policy if exists att_update on public.attendance;
drop policy if exists att_delete on public.attendance;
create policy att_read   on public.attendance for select to authenticated using (is_admin() or employee_id = my_employee_id());
create policy att_insert on public.attendance for insert to authenticated with check (is_admin());   -- staff use check_in()
create policy att_update on public.attendance for update to authenticated using (is_admin()) with check (is_admin());
create policy att_delete on public.attendance for delete to authenticated using (is_admin());

create or replace function public.check_in(p_note text default null) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  me    uuid := my_employee_id();
  today date := (now() at time zone 'Asia/Kathmandu')::date;
  open_rec public.attendance;
  rec   public.attendance;
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  select * into open_rec from public.attendance where employee_id = me and check_out is null order by check_in desc limit 1;
  if found then raise exception 'You are still checked in from %. Check out first.', open_rec.work_date; end if;
  if exists (select 1 from public.attendance where employee_id = me and work_date = today) then
    raise exception 'You have already checked in and out today.';
  end if;
  insert into public.attendance (employee_id, work_date, check_in, note)
  values (me, today, now(), nullif(trim(coalesce(p_note, '')), ''))
  returning * into rec;
  return rec;
end $$;

create or replace function public.check_out(p_note text default null) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  me  uuid := my_employee_id();
  rec public.attendance;
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  select * into rec from public.attendance where employee_id = me and check_out is null order by check_in desc limit 1 for update;
  if not found then raise exception 'You are not checked in right now.'; end if;
  update public.attendance
     set check_out = now(),
         note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note)
   where id = rec.id
  returning * into rec;
  return rec;
end $$;

revoke all on function public.check_in(text) from anon, public;
revoke all on function public.check_out(text) from anon, public;
grant execute on function public.check_in(text), public.check_out(text) to authenticated;

-- ---------- weekly reports ----------
-- One report per person per week (week_start = the Monday). Text, a file, or both.
create table if not exists public.weekly_reports (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.employees(id) on delete cascade,
  week_start   date not null check (extract(isodow from week_start) = 1),
  body         text not null default '' check (length(body) <= 10000),
  file_path    text,
  file_name    text check (file_name is null or length(file_name) <= 200),
  file_type    text,
  file_size    bigint check (file_size is null or file_size >= 0),
  submitted_at timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint weekly_one_per_week unique (employee_id, week_start),
  constraint weekly_has_content check (length(trim(body)) > 0 or file_path is not null)
);
create index if not exists weekly_reports_week_idx on public.weekly_reports (week_start);

drop trigger if exists weekly_reports_touch on public.weekly_reports;
create trigger weekly_reports_touch before update on public.weekly_reports for each row execute function public.touch();

alter table public.weekly_reports enable row level security;
drop policy if exists wr_read   on public.weekly_reports;
drop policy if exists wr_insert on public.weekly_reports;
drop policy if exists wr_update on public.weekly_reports;
drop policy if exists wr_delete on public.weekly_reports;
create policy wr_read   on public.weekly_reports for select to authenticated using (is_admin() or employee_id = my_employee_id());
create policy wr_insert on public.weekly_reports for insert to authenticated with check (is_admin() or employee_id = my_employee_id());
create policy wr_update on public.weekly_reports for update to authenticated
  using (is_admin() or employee_id = my_employee_id()) with check (is_admin() or employee_id = my_employee_id());
create policy wr_delete on public.weekly_reports for delete to authenticated using (is_admin() or employee_id = my_employee_id());

create or replace function public.notify_weekly_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare emp text;
begin
  select full_name into emp from employees where id = new.employee_id;
  insert into portal_notifications (recipient_id, kind, title, body, link)
  select p.id, 'report_submitted', emp || ' submitted a weekly report',
         'Week of ' || to_char(new.week_start, 'Mon FMDD'), '/reports'
    from portal_users p where p.role = 'admin' and p.active and p.id is distinct from auth.uid();
  return new;
end $$;
drop trigger if exists notify_weekly_report on public.weekly_reports;
create trigger notify_weekly_report after insert on public.weekly_reports for each row execute function public.notify_weekly_report();

-- ---------- billing claims (subscriptions, invoices, receipts) ----------
create table if not exists public.billing_claims (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.employees(id) on delete cascade,
  title         text not null check (length(title) between 1 and 160),
  vendor        text check (vendor is null or length(vendor) <= 160),
  kind          text not null default 'subscription' check (kind in ('subscription', 'software', 'training', 'travel', 'equipment', 'other')),
  amount        numeric(12, 2) not null check (amount >= 0),
  currency      text not null default 'NPR' check (currency ~ '^[A-Z]{3}$'),
  billing_cycle text not null default 'one_time' check (billing_cycle in ('one_time', 'monthly', 'quarterly', 'yearly')),
  purchased_on  date not null,
  note          text check (note is null or length(note) <= 1000),
  file_path     text not null,
  file_name     text not null check (length(file_name) between 1 and 200),
  file_type     text,
  file_size     bigint check (file_size is null or file_size >= 0),
  status        text not null default 'submitted' check (status in ('submitted', 'reviewed')),
  reviewed_by   uuid references public.portal_users(id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists billing_claims_employee_idx on public.billing_claims (employee_id, created_at desc);
create index if not exists billing_claims_status_idx on public.billing_claims (status);

drop trigger if exists billing_claims_touch on public.billing_claims;
create trigger billing_claims_touch before update on public.billing_claims for each row execute function public.touch();

-- staff can only create claims for themselves and cannot set the review fields; admins review
create or replace function public.billing_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    if tg_op = 'INSERT' then new.employee_id := my_employee_id(); end if;
    new.status := 'submitted';
    new.reviewed_by := null;
    new.reviewed_at := null;
  elsif new.status = 'reviewed' and (tg_op = 'INSERT' or old.status is distinct from 'reviewed') then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  elsif new.status = 'submitted' then
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;
drop trigger if exists billing_guard on public.billing_claims;
create trigger billing_guard before insert or update on public.billing_claims for each row execute function public.billing_guard();

alter table public.billing_claims enable row level security;
drop policy if exists bc_read   on public.billing_claims;
drop policy if exists bc_insert on public.billing_claims;
drop policy if exists bc_update on public.billing_claims;
drop policy if exists bc_delete on public.billing_claims;
create policy bc_read   on public.billing_claims for select to authenticated using (is_admin() or employee_id = my_employee_id());
create policy bc_insert on public.billing_claims for insert to authenticated with check (is_admin() or employee_id = my_employee_id());
-- staff may fix a claim only while it is still awaiting review; admins can always update
create policy bc_update on public.billing_claims for update to authenticated
  using (is_admin() or (employee_id = my_employee_id() and status = 'submitted'))
  with check (is_admin() or (employee_id = my_employee_id() and status = 'submitted'));
create policy bc_delete on public.billing_claims for delete to authenticated
  using (is_admin() or (employee_id = my_employee_id() and status = 'submitted'));

create or replace function public.notify_billing_claim() returns trigger
language plpgsql security definer set search_path = public as $$
declare emp text;
begin
  select full_name into emp from employees where id = new.employee_id;
  insert into portal_notifications (recipient_id, kind, title, body, link)
  select p.id, 'claim_submitted', emp || ' submitted a ' || new.kind || ' claim',
         new.title || ' · ' || new.currency || ' ' || new.amount, '/billing'
    from portal_users p where p.role = 'admin' and p.active and p.id is distinct from auth.uid();
  return new;
end $$;
drop trigger if exists notify_billing_claim on public.billing_claims;
create trigger notify_billing_claim after insert on public.billing_claims for each row execute function public.notify_billing_claim();

-- audit trail for billing claims: add a readable label (field names only, never values)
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
  elsif ent = 'billing' then
    select e.full_name || ' · ' || (rec ->> 'title') || ' · ' || (rec ->> 'currency') || ' ' || (rec ->> 'amount')
      into label from employees e where e.id = (rec ->> 'employee_id')::uuid;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into changed
      from jsonb_each(to_jsonb(new)) n(k, v)
     where k not in ('updated_at', 'updated_by', 'reviewed_at', 'reviewed_by', 'days')
       and n.v is distinct from (to_jsonb(old) -> k);
    if changed is null then return new; end if;
    if ent = 'leave' then
      if new.status is distinct from old.status then act := new.status; end if;
    elsif ent = 'billing' then
      if new.status is distinct from old.status then act := new.status; end if;
    end if;
  end if;
  insert into audit_log (actor_id, actor_name, action, entity, entity_id, summary, fields)
  values (auth.uid(), actor_name(), act, ent, (rec ->> 'id')::uuid, coalesce(label, ''), changed);
  return coalesce(new, old);
end $$;
drop trigger if exists audit_billing on public.billing_claims;
create trigger audit_billing after insert or update or delete on public.billing_claims for each row execute function public.audit('billing');

-- ---------- file storage (private bucket, any file type, 15 MB) ----------
-- Files live at  <employee_id>/<area>/<uuid>-<name>  so the first folder decides who may read them.
insert into storage.buckets (id, name, public, file_size_limit)
values ('portal-files', 'portal-files', false, 15728640)
on conflict (id) do update set public = false, file_size_limit = 15728640;

drop policy if exists "portal files read" on storage.objects;
drop policy if exists "portal files upload" on storage.objects;
drop policy if exists "portal files delete" on storage.objects;
create policy "portal files read" on storage.objects for select to authenticated
  using (bucket_id = 'portal-files' and (is_admin() or (storage.foldername(name))[1] = my_employee_id()::text));
create policy "portal files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'portal-files' and (is_admin() or (storage.foldername(name))[1] = my_employee_id()::text));
create policy "portal files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portal-files' and (is_admin() or (storage.foldername(name))[1] = my_employee_id()::text));

-- ---------- privileges: anon gets nothing ----------
revoke all on public.attendance, public.weekly_reports, public.billing_claims from anon;
grant select, insert, update, delete on public.attendance, public.weekly_reports, public.billing_claims to authenticated;
