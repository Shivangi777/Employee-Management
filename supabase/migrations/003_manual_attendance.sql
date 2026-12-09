-- Staff can add a missed day's times themselves, for any day, as long as that day has
-- no record yet and check-out is after check-in. Run after 002.
create or replace function public.set_my_attendance(
  p_work_date date,
  p_check_in time,
  p_check_out time default null,
  p_note text default null
) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  me    uuid := my_employee_id();
  ci    timestamptz;
  co    timestamptz;
  rec   public.attendance;
begin
  if me is null then raise exception 'No staff record is linked to this login.'; end if;
  if exists (select 1 from public.attendance where employee_id = me and work_date = p_work_date) then
    raise exception 'There is already a record for that day. Ask an admin to change it.';
  end if;
  ci := (p_work_date + p_check_in) at time zone 'Asia/Kathmandu';
  co := case when p_check_out is null then null else (p_work_date + p_check_out) at time zone 'Asia/Kathmandu' end;
  if co is not null and co <= ci then raise exception 'Check-out must be after check-in.'; end if;
  insert into public.attendance (employee_id, work_date, check_in, check_out, note)
  values (me, p_work_date, ci, co, nullif(trim(coalesce(p_note, '')), ''))
  returning * into rec;
  return rec;
end $$;

revoke all on function public.set_my_attendance(date, time, time, text) from anon, public;
grant execute on function public.set_my_attendance(date, time, time, text) to authenticated;
