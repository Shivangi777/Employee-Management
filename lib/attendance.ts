import type { Attendance, AttendanceBreak, Employee, LeaveRequest } from './types';
import { addDays, hoursBetween, iso, parseDate } from './utils';

/** What a single day means for one person. */
export type DayStatus = 'present' | 'open' | 'leave' | 'holiday' | 'absent' | 'off' | 'today';

export const DAY_META: Record<DayStatus, { label: string; cls: string; dot: string }> = {
  present: { label: 'Present', cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  open: { label: 'Checked in', cls: 'bg-brand-50 text-brand-700', dot: 'bg-brand-500' },
  leave: { label: 'Leave', cls: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  holiday: { label: 'Holiday', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-400' },
  absent: { label: 'Absent', cls: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
  today: { label: 'Today', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  off: { label: 'Off', cls: 'text-ink-3', dot: 'bg-slate-300' },
};

export const isWeekend = (s: string) => { const d = parseDate(s).getDay(); return d === 0 || d === 6; };

/** Every date of an approved leave request, for one person, as a Set of YYYY-MM-DD. */
export function approvedLeaveDates(employeeId: string, leaves: LeaveRequest[]) {
  const set = new Set<string>();
  for (const l of leaves) {
    if (l.employee_id !== employeeId || l.status !== 'approved') continue;
    for (let d = parseDate(l.start_date); iso(d) <= l.end_date; d.setDate(d.getDate() + 1)) set.add(iso(d));
  }
  return set;
}

export function dayStatus(args: {
  date: string;
  today: string;
  record?: Attendance;
  onLeave: boolean;
  holiday: boolean;
  employee?: Pick<Employee, 'start_date_ad' | 'end_date'>;
}): DayStatus {
  const { date, today, record, onLeave, holiday, employee } = args;
  if (record) return record.check_out ? 'present' : 'open';
  if (onLeave) return 'leave';
  if (holiday || isWeekend(date)) return 'off';
  if (date === today) return 'today';
  if (date > today) return 'off';
  if (employee?.start_date_ad && date < employee.start_date_ad) return 'off';
  if (employee?.end_date && date > employee.end_date) return 'off';
  return 'absent';
}

/** Total break time for one attendance day, in hours. A still-open break counts up to `asOf` (default: now). */
export function breakHours(breaks: AttendanceBreak[], attendanceId: string, asOf = new Date().toISOString()) {
  return breaks.filter(b => b.attendance_id === attendanceId)
    .reduce((s, b) => s + hoursBetween(b.break_start, b.break_end ?? asOf), 0);
}
export const isOnBreak = (breaks: AttendanceBreak[], attendanceId: string) =>
  breaks.some(b => b.attendance_id === attendanceId && !b.break_end);

/** Days from `first` to `last` inclusive. */
export function daysBetween(first: string, last: string) {
  const out: string[] = [];
  for (let s = first; s <= last; s = addDays(s, 1)) out.push(s);
  return out;
}

export interface MonthSummary {
  present: number;     // finished days
  open: number;        // checked in, not out yet
  leave: number;
  absent: number;
  hours: number;
  daysWithHours: number;
}

/** Totals for one person over a month, counting only days up to today. Pass `breaks` to subtract break time from hours. */
export function monthSummary(args: {
  employee: Pick<Employee, 'start_date_ad' | 'end_date'>;
  records: Attendance[];
  leaveDates: Set<string>;
  holidays: Set<string>;
  first: string;
  last: string;
  today: string;
  breaks?: AttendanceBreak[];
}): MonthSummary {
  const { employee, records, leaveDates, holidays, first, last, today, breaks = [] } = args;
  const byDate = new Map(records.map(r => [r.work_date, r]));
  const s: MonthSummary = { present: 0, open: 0, leave: 0, absent: 0, hours: 0, daysWithHours: 0 };
  for (const date of daysBetween(first, last > today ? today : last)) {
    const record = byDate.get(date);
    const st = dayStatus({ date, today, record, onLeave: leaveDates.has(date), holiday: holidays.has(date), employee });
    if (st === 'present') s.present++;
    else if (st === 'open') s.open++;
    else if (st === 'leave') s.leave++;
    else if (st === 'absent') s.absent++;
    if (record) {
      s.hours += Math.max(0, hoursBetween(record.check_in, record.check_out) - breakHours(breaks, record.id));
      if (record.check_out) s.daysWithHours++;
    }
  }
  return s;
}
