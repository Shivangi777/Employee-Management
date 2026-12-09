'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, ChevronLeft, ChevronRight, Clock, Download, LogIn, LogOut, Pause, Pencil, Play, Plus, StickyNote, Trash2, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Avatar, Button, EmptyState, IconButton, Modal, Skeleton, Tag } from './ui';
import { PageHeader, Stat, Tabs } from './bits';
import { DatePicker, Picker, TimePicker } from './pickers';
import { getSupabase } from '@/lib/supabase/client';
import { COMPANY_TZ } from '@/lib/utils';
import { DAY_META, approvedLeaveDates, breakHours, daysBetween, dayStatus, isOnBreak, isWeekend, monthSummary, type DayStatus } from '@/lib/attendance';
import { adToBs, cn, companyToday, downloadCsv, fmtBs, fmtHours, fmtTime, hoursBetween, iso, parseDate } from '@/lib/utils';
import type { Attendance, AttendanceBreak, Employee } from '@/lib/types';

const monthBounds = (m: Date) => ({
  first: iso(new Date(m.getFullYear(), m.getMonth(), 1)),
  last: iso(new Date(m.getFullYear(), m.getMonth() + 1, 0)),
});
const currentMonth = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };

/** Re-renders every minute so "3h 10m so far" stays current. */
function useNow(ms = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Records for a month, plus today's rows, any check-in still open from an earlier day, and their breaks. */
function useAttendance(first: string, last: string, today: string) {
  const sb = getSupabase();
  const [records, setRecords] = useState<Attendance[]>([]);
  const [todayRows, setTodayRows] = useState<Attendance[]>([]);
  const [breaks, setBreaks] = useState<AttendanceBreak[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const [m, t] = await Promise.all([
      sb.from('attendance').select('*').gte('work_date', first).lte('work_date', last).order('check_in'),
      sb.from('attendance').select('*').or(`work_date.eq.${today},check_out.is.null`).order('check_in'),
    ]);
    const err = m.error ?? t.error;
    if (err) { toast.error(err.message); setLoading(false); return; }
    const recs = (m.data ?? []) as Attendance[], todays = (t.data ?? []) as Attendance[];
    setRecords(recs); setTodayRows(todays);
    const ids = [...new Set([...recs, ...todays].map(r => r.id))];
    if (ids.length) {
      const b = await sb.from('attendance_breaks').select('*').in('attendance_id', ids);
      if (!b.error) setBreaks((b.data ?? []) as AttendanceBreak[]);
    } else setBreaks([]);
    setLoading(false);
  }, [sb, first, last, today]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);
  return { records, todayRows, breaks, loading, reload: load };
}

/* =============================== page =============================== */
export function AttendancePage() {
  const hr = useHr();
  if (hr.isAdmin) return <AdminAttendance />;
  if (!hr.myEmployee) return <div className="surface mx-auto max-w-lg"><EmptyState icon={Clock} title="No staff record linked" body="Ask the admin to link your login to your staff record." /></div>;
  return <MyAttendance employee={hr.myEmployee} />;
}

/* =============================== staff =============================== */
function MyAttendance({ employee }: { employee: Employee }) {
  const hr = useHr();
  const sb = getSupabase();
  const today = companyToday();
  const now = useNow();
  const [month, setMonth] = useState(currentMonth);
  const [view, setView] = useState<'calendar' | 'list'>('calendar');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [pauseModal, setPauseModal] = useState(false);
  const [resuming, setResuming] = useState(false);
  const { first, last } = monthBounds(month);
  const { records, todayRows, breaks, loading, reload } = useAttendance(first, last, today);

  const todayRec = todayRows.find(r => r.work_date === today);
  const openRec = todayRows.find(r => !r.check_out);
  const onBreak = !!openRec && isOnBreak(breaks, openRec.id);
  const openBreak = openRec ? breaks.find(b => b.attendance_id === openRec.id && !b.break_end) : undefined;
  const leaveDates = useMemo(() => approvedLeaveDates(employee.id, hr.db.leaves), [employee.id, hr.db.leaves]);
  const summary = monthSummary({ employee, records, leaveDates, holidays: hr.holidaySet, first, last, today, breaks });
  const rows = dayRows({ employee, records, leaveDates, holidays: hr.holidaySet, first, last, today, breaks });

  const act = async (kind: 'check_in' | 'check_out') => {
    setBusy(true);
    const { error } = await sb.rpc(kind, { p_note: note.trim() || null });
    setBusy(false);
    if (error) { toast.error(error.message.replace(/^.*?ERROR:\s*/, '')); return; }
    setNote('');
    toast.success(kind === 'check_in' ? 'Checked in. Have a good day!' : 'Checked out. Thanks for today!');
    reload();
  };
  const netHours = (rec: Attendance) => Math.max(0, hoursBetween(rec.check_in, rec.check_out ?? new Date(now).toISOString()) - breakHours(breaks, rec.id, new Date(now).toISOString()));
  const resume = async () => {
    setResuming(true);
    const { error } = await sb.rpc('end_break', { p_note: null });
    setResuming(false);
    if (error) { toast.error(error.message.replace(/^.*?ERROR:\s*/, '')); return; }
    toast.success('Welcome back!');
    reload();
  };

  const exportMine = () => downloadCsv(`my-attendance-${first.slice(0, 7)}.csv`, [
    ['Date (AD)', 'Date (BS)', 'Day', 'Check in', 'Check out', 'Hours', 'Status', 'Note'],
    ...rows.map(r => [r.date, fmtBs(adToBs(r.date)), parseDate(r.date).toLocaleDateString('en-US', { weekday: 'short' }), r.record ? fmtTime(r.record.check_in) : '',
      r.record?.check_out ? fmtTime(r.record.check_out) : '', r.hours ? r.hours.toFixed(2) : '', DAY_META[r.status].label, r.record?.note ?? '']),
    [], ['', 'Total hours', '', '', '', summary.hours.toFixed(2)],
  ]);

  const done = !!todayRec && !!todayRec.check_out;
  const headline = onBreak ? 'On a break' : openRec
    ? 'You’re checked in'
    : done ? 'Done for today' : 'Not checked in yet';
  const sub = onBreak
    ? `Since ${fmtTime(openBreak!.break_start)} · ${fmtHours(netHours(openRec!))} worked so far`
    : openRec
    ? `Since ${fmtTime(openRec.check_in)} · ${fmtHours(netHours(openRec))} so far`
    : done ? `${fmtTime(todayRec!.check_in)} – ${fmtTime(todayRec!.check_out)} · ${fmtHours(Math.max(0, hoursBetween(todayRec!.check_in, todayRec!.check_out) - breakHours(breaks, todayRec!.id)))}`
    : 'Tap check in when you start work.';

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Attendance" subtitle={`Check in and out each day. Today is ${parseDate(today).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.`}
        actions={<Button onClick={() => setManual(true)}><Pencil className="h-4 w-4" />Add manual time</Button>} />

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', openRec ? 'bg-brand-50 text-brand-700' : done ? 'bg-emerald-50 text-emerald-700' : 'bg-chip text-ink-2')}>
            <Clock className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-display text-[18px] font-bold text-ink">{headline}</div>
            <p className="mt-0.5 text-[13px] text-ink-3 tabular">{loading ? 'Loading…' : sub}</p>
          </div>
          {!done && (
            <div className="flex flex-wrap items-center gap-2">
              {openRec && (onBreak
                ? <Button disabled={busy || loading || resuming} onClick={() => resume()} className="border-brand-300 text-brand-700"><Play className="h-4 w-4" />Resume</Button>
                : <Button disabled={busy || loading} onClick={() => setPauseModal(true)}><Pause className="h-4 w-4" />Pause</Button>)}
              {openRec
                ? <Button variant="primary" disabled={busy || loading} onClick={() => act('check_out')}><LogOut className="h-4 w-4" />Check out</Button>
                : <Button variant="primary" disabled={busy || loading} onClick={() => act('check_in')}><LogIn className="h-4 w-4" />Check in</Button>}
            </div>
          )}
        </div>
        {!done && (
          <div className="border-t border-line px-5 py-3">
            <label htmlFor="att-note" className="sr-only">Note (optional)</label>
            <input id="att-note" value={note} maxLength={500} onChange={e => setNote(e.target.value)} className="input h-9 text-[13px]"
              placeholder={openRec ? 'Note for check-out (optional)' : 'Note for check-in, e.g. Working from home (optional)'} />
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Days present" value={summary.present + summary.open} icon={CalendarCheck} tone="emerald" sub={monthLabel(month)} />
        <Stat label="Hours this month" value={fmtHours(summary.hours)} icon={Clock} tone="brand" sub={`${summary.daysWithHours} finished day${summary.daysWithHours === 1 ? '' : 's'}`} />
        <Stat label="Leave days" value={summary.leave} icon={CalendarCheck} tone="amber" sub="Approved leave" />
        <Stat label="Absent days" value={summary.absent} icon={UserX} tone={summary.absent ? 'rose' : 'navy'} sub="Working days with no check-in" />
      </div>

      <div className="mt-6 mb-3 flex flex-wrap items-center gap-3">
        <MonthNav month={month} onChange={setMonth} />
        <Tabs value={view} onChange={setView} options={[{ value: 'calendar', label: 'Calendar' }, { value: 'list', label: 'List' }]} />
        <div className="flex-1" />
        <Button onClick={exportMine} disabled={loading}><Download className="h-4 w-4" />Download month</Button>
      </div>

      {manual && <ManualTimeModal onSaved={reload} onClose={() => setManual(false)} />}
      {pauseModal && <PauseModal onSaved={reload} onClose={() => setPauseModal(false)} />}

      {loading ? <Skeleton className="h-96" /> : view === 'calendar'
        ? <AttendanceCalendar month={month} records={records} employeeId={employee.id} />
        : <DayTable rows={rows} breaks={breaks} />}
    </div>
  );
}

/* =============================== admin =============================== */
type AdminTab = 'today' | 'calendar' | 'report';
const TODAY_ORDER: Record<string, number> = { absent: 0, open: 1, present: 2, leave: 3, off: 4 };

function AdminAttendance() {
  const hr = useHr();
  const today = companyToday();
  const now = useNow();
  const [tab, setTab] = useState<AdminTab>('today');
  const [month, setMonth] = useState(currentMonth);
  const [who, setWho] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ employeeId?: string; date: string; rec?: Attendance } | null>(null);
  const [viewing, setViewing] = useState<Attendance | null>(null);
  const { first, last } = monthBounds(month);
  const { records, todayRows, breaks, loading, reload } = useAttendance(first, last, today);

  const active = useMemo(() => hr.db.employees.filter(e => e.status !== 'former'), [hr.db.employees]);
  const workday = !isWeekend(today) && !hr.holidaySet.has(today);
  const leaveToday = useMemo(() => new Set(active.filter(e => approvedLeaveDates(e.id, hr.db.leaves).has(today)).map(e => e.id)), [active, hr.db.leaves, today]);

  // Today's status for each active person, sorted so people still to check in come first
  const todayList = active.map(e => {
    const rec = todayRows.find(r => r.employee_id === e.id && r.work_date === today);
    const openEarlier = todayRows.find(r => r.employee_id === e.id && !r.check_out && r.work_date !== today);
    const status: DayStatus = rec ? (rec.check_out ? 'present' : 'open') : leaveToday.has(e.id) ? 'leave' : !workday ? 'off' : 'absent';
    return { e, rec, openEarlier, status };
  }).sort((a, b) => (TODAY_ORDER[a.status] - TODAY_ORDER[b.status]) || a.e.full_name.localeCompare(b.e.full_name));

  const counts = {
    in: todayList.filter(x => x.status === 'open').length,
    out: todayList.filter(x => x.status === 'present').length,
    missing: todayList.filter(x => x.status === 'absent').length,
  };

  const summaries = useMemo(() => active.map(e => ({
    e,
    s: monthSummary({ employee: e, records: records.filter(r => r.employee_id === e.id), leaveDates: approvedLeaveDates(e.id, hr.db.leaves), holidays: hr.holidaySet, first, last, today, breaks }),
  })), [active, records, hr.db.leaves, hr.holidaySet, first, last, today, breaks]);

  const exportSummary = () => downloadCsv(`attendance-summary-${first.slice(0, 7)}.csv`, [
    ['Name', 'Employee code', 'Type', 'Days present', 'Checked in (not out yet)', 'Leave days', 'Absent days', 'Total hours', 'Average hours per day'],
    ...summaries.map(({ e, s }) => [e.full_name, e.employee_code, e.category === 'staff' ? 'Staff' : 'AI Intern', s.present, s.open, s.leave, s.absent,
      s.hours.toFixed(2), s.daysWithHours ? (s.hours / s.daysWithHours).toFixed(2) : '']),
  ]);

  const exportDetail = () => {
    const header = ['Name', 'Employee code', 'Type', 'Date (AD)', 'Date (BS)', 'Day', 'Check in', 'Check out', 'Hours', 'Status', 'Note'];
    const body = active.flatMap(e => dayRows({
      employee: e, records: records.filter(r => r.employee_id === e.id), leaveDates: approvedLeaveDates(e.id, hr.db.leaves),
      holidays: hr.holidaySet, first, last, today, breaks,
    }).map(r => [e.full_name, e.employee_code, e.category === 'staff' ? 'Staff' : 'AI Intern', r.date, fmtBs(adToBs(r.date)),
      parseDate(r.date).toLocaleDateString('en-US', { weekday: 'short' }), r.record ? fmtTime(r.record.check_in) : '',
      r.record?.check_out ? fmtTime(r.record.check_out) : '', r.hours ? r.hours.toFixed(2) : '', DAY_META[r.status].label, r.record?.note ?? '']));
    downloadCsv(`attendance-detail-${first.slice(0, 7)}.csv`, [header, ...body]);
  };

  return (
    <div className="mx-auto max-w-[1300px]">
      <PageHeader title="Attendance" subtitle={`${counts.in} checked in now · ${counts.out} finished today · ${counts.missing} not checked in yet`}
        actions={tab === 'today' ? <Button variant="primary" onClick={() => setEditing({ date: today })}><Plus className="h-4 w-4" />Set time manually</Button>
          : tab === 'report' ? <>
          <Button onClick={exportSummary} disabled={loading || !summaries.length}><Download className="h-4 w-4" />Summary CSV</Button>
          <Button variant="primary" onClick={exportDetail} disabled={loading || !summaries.length}><Download className="h-4 w-4" />Detailed CSV</Button>
        </> : undefined} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs value={tab} onChange={setTab} options={[
          { value: 'today', label: 'Today', count: counts.missing || undefined },
          { value: 'calendar', label: 'Calendar' },
          { value: 'report', label: 'Monthly report' },
        ]} />
        {tab !== 'today' && <MonthNav month={month} onChange={setMonth} />}
        {tab === 'calendar' && (
          <Picker variant="chip" value={who} onChange={setWho} placeholder="Everyone" clearable searchable width={260}
            options={active.map(e => ({ value: e.id, label: e.full_name, icon: <Avatar name={e.full_name} size={18} /> }))} />
        )}
        {tab === 'today' && <Button size="sm" className="ml-auto" onClick={() => reload()}>Refresh</Button>}
      </div>

      {loading ? <Skeleton className="h-80" /> : tab === 'today' ? (
        <div className="surface overflow-hidden">
          {!workday && <div className="border-b border-line bg-surface-2 px-5 py-2.5 text-[12.5px] text-ink-3">Today is a weekend or a public holiday — nobody needs to check in.</div>}
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13.5px]">
              <thead className="border-b border-line bg-surface-2 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
                <tr><th className="py-3 pl-5">Person</th><th className="px-3 py-3">Check in</th><th className="px-3 py-3">Check out</th><th className="px-3 py-3 text-right">Hours</th><th className="py-3 pr-5 pl-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {todayList.map(({ e, rec, openEarlier, status }) => {
                  const hours = rec ? Math.max(0, hoursBetween(rec.check_in, rec.check_out ?? new Date(now).toISOString()) - breakHours(breaks, rec.id, new Date(now).toISOString())) : 0;
                  const onBreak = rec ? isOnBreak(breaks, rec.id) : false;
                  const hasNotes = !!rec && (!!rec.note || breaks.some(b => b.attendance_id === rec.id && b.note));
                  return (
                    <tr key={e.id} onClick={() => rec && setViewing(rec)} className={cn('hover:bg-surface-2', rec && 'cursor-pointer')}>
                      <td className="py-2.5 pl-5">
                        <Link href={`/people/${e.id}`} className="flex items-center gap-2.5">
                          <Avatar name={e.full_name} size={28} />
                          <span className="min-w-0"><span className="block truncate font-medium text-ink hover:underline">{e.full_name}</span>
                            <span className="block text-[11.5px] text-ink-3">{e.category === 'staff' ? 'Staff' : 'AI Intern'}{openEarlier ? ` · still checked in since ${openEarlier.work_date}` : ''}</span></span>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 tabular text-ink-2">{rec ? fmtTime(rec.check_in) : <span className="text-ink-3">—</span>}</td>
                      <td className="px-3 py-2.5 tabular text-ink-2">{rec?.check_out ? fmtTime(rec.check_out) : <span className="text-ink-3">{rec ? 'Still in' : '—'}</span>}</td>
                      <td className="px-3 py-2.5 text-right tabular text-ink-2">{rec ? fmtHours(hours) : '—'}</td>
                      <td className="py-2.5 pr-5 pl-3">
                        <div className="flex items-center justify-end gap-2" onClick={ev => ev.stopPropagation()}>
                          {hasNotes && <StickyNote className="h-3.5 w-3.5 text-brand-600" />}
                          {onBreak && <Tag className="h-6 bg-amber-50 px-2 text-[12px] text-amber-700">On break</Tag>}
                          <StatusChip status={status} />
                          <IconButton aria-label={`Set times for ${e.full_name}`} onClick={() => setEditing({ employeeId: e.id, date: today, rec })}><Pencil className="h-3.5 w-3.5" /></IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!todayList.length && <EmptyState icon={CalendarCheck} title="No one to show yet" />}
        </div>
      ) : tab === 'calendar' ? (
        <AttendanceCalendar month={month} records={records} employeeId={who ?? undefined} />
      ) : (
        <div className="surface overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13.5px]">
              <thead className="border-b border-line bg-surface-2 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
                <tr><th className="py-3 pl-5">Person</th><th className="px-3 py-3 text-right">Present</th><th className="px-3 py-3 text-right">Still in</th><th className="px-3 py-3 text-right">Leave</th><th className="px-3 py-3 text-right">Absent</th><th className="px-3 py-3 text-right">Total hours</th><th className="py-3 pr-5 pl-3 text-right">Avg / day</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {summaries.map(({ e, s }) => (
                  <tr key={e.id} className="hover:bg-surface-2">
                    <td className="py-2.5 pl-5"><Link href={`/people/${e.id}`} className="flex items-center gap-2.5"><Avatar name={e.full_name} size={26} /><span className="font-medium text-ink hover:underline">{e.full_name}</span></Link></td>
                    <td className="px-3 py-2.5 text-right tabular">{s.present}</td>
                    <td className="px-3 py-2.5 text-right tabular text-ink-3">{s.open || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular">{s.leave || <span className="text-ink-3">—</span>}</td>
                    <td className="px-3 py-2.5 text-right tabular">{s.absent ? <Tag className="bg-red-50 text-red-700">{s.absent}</Tag> : <span className="text-ink-3">—</span>}</td>
                    <td className="px-3 py-2.5 text-right tabular font-medium text-ink">{fmtHours(s.hours)}</td>
                    <td className="py-2.5 pr-5 pl-3 text-right tabular text-ink-2">{s.daysWithHours ? fmtHours(s.hours / s.daysWithHours) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-5 py-3 text-[12px] text-ink-3">Counts run up to today. Absent = a working day with no check-in and no approved leave, after the person’s start date.</p>
        </div>
      )}
      {editing && <TimeEditor initial={editing} onSaved={reload} onClose={() => setEditing(null)} />}
      {viewing && <DayDetail record={viewing} breaks={breaks.filter(b => b.attendance_id === viewing.id)} onClose={() => setViewing(null)} />}
    </div>
  );
}

/* =============================== manual time editor (admin) =============================== */
/** Nepal has no daylight saving, so the offset is fixed. */
const stamp = (date: string, time: string) => `${date}T${time}:00+05:45`;
const hhmm = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: COMPANY_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

function TimeEditor({ initial, onSaved, onClose }: { initial: { employeeId?: string; date: string; rec?: Attendance }; onSaved: () => void; onClose: () => void }) {
  const hr = useHr();
  const sb = getSupabase();
  const existing = initial.rec;
  const [employeeId, setEmployeeId] = useState<string | null>(existing?.employee_id ?? initial.employeeId ?? null);
  const [date, setDate] = useState<string | null>(existing?.work_date ?? initial.date);
  const [checkIn, setCheckIn] = useState(existing ? hhmm(existing.check_in) : '09:00');
  const [checkOut, setCheckOut] = useState(existing?.check_out ? hhmm(existing.check_out) : '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [saving, setSaving] = useState(false);
  const people = hr.db.employees.filter(e => e.status !== 'former').sort((a, b) => a.full_name.localeCompare(b.full_name));
  const name = employeeId ? hr.emp(employeeId)?.full_name : undefined;

  const save = async () => {
    if (!employeeId || !date || !checkIn) { toast.error('Choose a person, a date and a check-in time'); return; }
    const ci = stamp(date, checkIn);
    const co = checkOut ? stamp(date, checkOut) : null;
    if (co && new Date(co) <= new Date(ci)) { toast.error('Check-out must be after check-in'); return; }
    setSaving(true);
    // one row per person per day: this creates it, or overwrites that day's times
    const { error } = await sb.from('attendance').upsert(
      { employee_id: employeeId, work_date: date, check_in: ci, check_out: co, note: note.trim() || null },
      { onConflict: 'employee_id,work_date' });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Attendance saved');
    onSaved();
    onClose();
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await hr.confirm({ title: 'Delete this attendance record?', body: 'The check-in and check-out for this day will be removed.', danger: true, confirm: 'Delete' });
    if (!ok) return;
    setSaving(true);
    const { error } = await sb.from('attendance').delete().eq('id', existing.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Record deleted');
    onSaved();
    onClose();
  };

  return (
    <Modal title={existing ? 'Edit attendance' : 'Set attendance manually'} subtitle={name ? `${name} · ${date ?? ''}` : 'Add a check-in and check-out for someone'} onClose={onClose} width={520}
      footer={<>
        {existing && <Button className="mr-auto text-red-700" onClick={remove} disabled={saving}><Trash2 className="h-4 w-4" />Delete</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={saving || !employeeId || !date}>{saving ? 'Saving…' : 'Save times'}</Button>
      </>}>
      <div className="space-y-4">
        {!existing && (
          <div>
            <span className="label">Person</span>
            <Picker value={employeeId} onChange={setEmployeeId} placeholder="Choose a person" searchable width="anchor"
              options={people.map(e => ({ value: e.id, label: e.full_name, hint: e.category === 'staff' ? 'Staff' : 'Intern' }))} />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Date</span>
            {existing ? <div className="input flex items-center text-ink-2">{existing.work_date}</div> : <DatePicker value={date} onChange={setDate} showBs />}
          </div>
          <div />
          <div>
            <label className="label">Check in</label>
            <TimePicker value={checkIn || null} onChange={v => setCheckIn(v ?? '')} label="Check in" />
          </div>
          <div>
            <label className="label">Check out <span className="normal-case tracking-normal text-ink-3">(leave empty if still in)</span></label>
            <TimePicker value={checkOut || null} onChange={v => setCheckOut(v ?? '')} label="Check out" clearable placeholder="Not yet" />
          </div>
        </div>
        <div>
          <label htmlFor="att-note" className="label">Note (optional)</label>
          <input id="att-note" value={note} maxLength={500} onChange={e => setNote(e.target.value)} className="input" placeholder="e.g. Forgot to check in, client visit" />
        </div>
        <p className="text-[12px] text-ink-3">Times are Nepal time (UTC+05:45). Saving replaces whatever was recorded for that day.</p>
      </div>
    </Modal>
  );
}

type DayRow = { date: string; record?: Attendance; status: DayStatus; hours: number };

/** One row per day of the month (up to today) with the status worked out for that person. Pass `breaks` to subtract break time. */
function dayRows(args: { employee: Pick<Employee, 'start_date_ad' | 'end_date'>; records: Attendance[]; leaveDates: Set<string>; holidays: Set<string>; first: string; last: string; today: string; breaks?: AttendanceBreak[] }): DayRow[] {
  const { employee, records, leaveDates, holidays, first, last, today, breaks = [] } = args;
  const byDate = new Map(records.map(r => [r.work_date, r]));
  return daysBetween(first, last > today ? today : last).map(date => {
    const record = byDate.get(date);
    const status = dayStatus({ date, today, record, onLeave: leaveDates.has(date), holiday: holidays.has(date), employee });
    return { date, record, status, hours: record ? Math.max(0, hoursBetween(record.check_in, record.check_out) - breakHours(breaks, record.id)) : 0 };
  });
}

function StatusChip({ status }: { status: DayStatus }) {
  const label = status === 'absent' ? 'Not checked in' : status === 'open' ? 'Checked in' : status === 'present' ? 'Done' : status === 'leave' ? 'On leave' : status === 'off' ? 'Off today' : DAY_META[status].label;
  const cls = status === 'absent' ? DAY_META.absent.cls : status === 'open' ? DAY_META.open.cls : status === 'present' ? DAY_META.present.cls : status === 'leave' ? DAY_META.leave.cls : 'bg-chip text-ink-2';
  return <Tag className={cn('h-6 px-2 text-[12px]', cls)}>{label}</Tag>;
}

function MonthNav({ month, onChange }: { month: Date; onChange: (d: Date) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-paper p-1 shadow-xs">
      <IconButton aria-label="Previous month" onClick={() => onChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></IconButton>
      <div className="min-w-[150px] px-2 text-center text-[13.5px] font-semibold text-ink">{monthLabel(month)}</div>
      <IconButton aria-label="Next month" onClick={() => onChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></IconButton>
    </div>
  );
}

function monthLabel(month: Date) {
  return month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function DayTable({ rows, breaks = [] }: { rows: DayRow[]; breaks?: AttendanceBreak[] }) {
  const hr = useHr();
  const [open, setOpen] = useState<DayRow | null>(null);
  const list = [...rows].reverse();
  const hasNotes = (r: DayRow) => !!r.record && (!!r.record.note || breaks.some(b => b.attendance_id === r.record!.id && b.note));
  return (
    <div className="surface overflow-hidden">
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13.5px]">
          <thead className="border-b border-line bg-surface-2 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
            <tr><th className="py-3 pl-5">Date</th><th className="px-3 py-3">Check in</th><th className="px-3 py-3">Check out</th><th className="px-3 py-3 text-right">Hours</th><th className="px-3 py-3">Status</th><th className="py-3 pr-5 pl-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map(r => (
              <tr key={r.date} onClick={() => r.record && setOpen(r)} className={cn('hover:bg-surface-2', (r.status === 'off') && 'text-ink-3', r.record && 'cursor-pointer')}>
                <td className="py-2.5 pl-5"><span className="font-medium text-ink">{parseDate(r.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                  {hr.holidaySet.has(r.date) && <span className="ml-2 text-[12px] text-rose-700">{hr.db.holidays.find(h => h.date === r.date)?.name}</span>}</td>
                <td className="px-3 py-2.5 tabular">{r.record ? fmtTime(r.record.check_in) : '—'}</td>
                <td className="px-3 py-2.5 tabular">{r.record?.check_out ? fmtTime(r.record.check_out) : r.record ? 'Still in' : '—'}</td>
                <td className="px-3 py-2.5 text-right tabular">{r.hours ? fmtHours(r.hours) : '—'}</td>
                <td className="px-3 py-2.5"><Tag className={cn('h-6 px-2 text-[12px]', DAY_META[r.status].cls)}>{DAY_META[r.status].label}</Tag></td>
                <td className="py-2.5 pr-5 pl-3 text-right">{hasNotes(r) && <StickyNote className="ml-auto h-3.5 w-3.5 text-brand-600" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open?.record && <DayDetail record={open.record} breaks={breaks.filter(b => b.attendance_id === open.record!.id)} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Full timing for one day: check-in/out, each break, and every note — nothing is hidden. */
function DayDetail({ record, breaks, onClose }: { record: Attendance; breaks: AttendanceBreak[]; onClose: () => void }) {
  return (
    <Modal title={parseDate(record.work_date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} onClose={onClose} width={480}
      footer={<Button onClick={onClose}>Close</Button>}>
      <ul className="space-y-3">
        <li className="flex items-start gap-3">
          <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold text-ink">Checked in · {fmtTime(record.check_in)}</div>
            {record.note && <div className="mt-0.5 text-[12.5px] text-ink-2">“{record.note}”</div>}
          </div>
        </li>
        {breaks.map(b => (
          <li key={b.id} className="flex items-start gap-3">
            <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold text-ink">Paused · {fmtTime(b.break_start)}{b.break_end ? ` – ${fmtTime(b.break_end)}` : ' (ongoing)'}</div>
              {b.note && <div className="mt-0.5 text-[12.5px] text-ink-2">“{b.note}”</div>}
            </div>
          </li>
        ))}
        {record.check_out ? (
          <li className="flex items-start gap-3">
            <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold text-ink">Checked out · {fmtTime(record.check_out)}</div>
            </div>
          </li>
        ) : (
          <li className="flex items-start gap-3"><span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-line-hover" /><div className="text-[13.5px] text-ink-3">Still checked in</div></li>
        )}
      </ul>
    </Modal>
  );
}

/**
 * Month grid. With employeeId it shows that person's day (in / out times, leave, holiday, absent).
 * Without it, each day shows how many of the team are in, out on leave, and not checked in.
 */
function AttendanceCalendar({ month, records, employeeId }: { month: Date; records: Attendance[]; employeeId?: string }) {
  const hr = useHr();
  const today = companyToday();
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  start.setDate(1 - ((start.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const headcount = hr.db.employees.filter(e => e.status !== 'former').length;
  const personLeave = useMemo(() => employeeId ? approvedLeaveDates(employeeId, hr.db.leaves) : new Set<string>(), [employeeId, hr.db.leaves]);
  const teamLeave = useMemo(() => {
    const m = new Map<string, number>();
    hr.db.leaves.filter(l => l.status === 'approved').forEach(l => {
      for (let d = parseDate(l.start_date); iso(d) <= l.end_date; d.setDate(d.getDate() + 1)) m.set(iso(d), (m.get(iso(d)) ?? 0) + 1);
    });
    return m;
  }, [hr.db.leaves]);
  const scoped = employeeId ? records.filter(r => r.employee_id === employeeId) : records;
  const byDate = new Map<string, Attendance[]>();
  scoped.forEach(r => byDate.set(r.work_date, [...(byDate.get(r.work_date) ?? []), r]));
  const emp = employeeId ? hr.emp(employeeId) : undefined;

  return (
    <div className="surface overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line bg-surface-2 text-center text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const s = iso(d);
          const inMonth = d.getMonth() === month.getMonth();
          const weekend = isWeekend(s);
          const holiday = hr.db.holidays.find(h => h.date === s);
          const recs = inMonth ? byDate.get(s) ?? [] : [];
          return (
            <div key={s} className={cn('min-h-[96px] border-line p-1.5 sm:min-h-[118px]', i % 7 !== 6 && 'border-r', i < 35 && 'border-b', (!inMonth || weekend) && 'bg-surface-2')}>
              <div className="flex items-center justify-between px-1">
                <span className={cn('grid h-6 min-w-6 place-items-center rounded-full text-[12px] tabular', s === today ? 'bg-navy-800 font-bold text-white' : inMonth ? 'font-medium text-ink' : 'text-ink-3/60')}>{d.getDate()}</span>
                <span className="text-[10px] text-ink-3 tabular">{Number(adToBs(s)?.slice(8))}</span>
              </div>
              {holiday && inMonth && <div className="mt-1 truncate rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700" title={holiday.name}>{holiday.name}</div>}
              {inMonth && (employeeId ? (
                <PersonCell date={s} today={today} rec={recs[0]} onLeave={personLeave.has(s)} holiday={!!holiday} emp={emp} />
              ) : (
                <TeamCell date={s} today={today} inCount={recs.length} leaveCount={teamLeave.get(s) ?? 0} headcount={headcount} holiday={!!holiday || weekend} />
              ))}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-5 py-2.5 text-[12px] text-ink-3">
        {(['present', 'open', 'leave', 'absent', 'holiday'] as const).map(k => (
          <span key={k} className="inline-flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', DAY_META[k].dot)} />{DAY_META[k].label}</span>
        ))}
        <span>Small numbers are BS dates</span>
      </div>
    </div>
  );
}

function PersonCell({ date, today, rec, onLeave, holiday, emp }: { date: string; today: string; rec?: Attendance; onLeave: boolean; holiday: boolean; emp?: Pick<Employee, 'start_date_ad' | 'end_date'> }) {
  const status = dayStatus({ date, today, record: rec, onLeave, holiday, employee: emp });
  if (status === 'off' || status === 'today') return null;
  const meta = DAY_META[status];
  return (
    <div className={cn('mt-1 rounded-md px-1.5 py-1 text-[11px] font-medium', meta.cls)} title={rec ? `${fmtTime(rec.check_in)}${rec.check_out ? ' – ' + fmtTime(rec.check_out) : ' (not checked out)'}` : meta.label}>
      <div className="flex items-center gap-1"><span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} />{meta.label}</div>
      {rec && <div className="mt-0.5 truncate text-[10.5px] font-normal opacity-80">{fmtTime(rec.check_in)}{rec.check_out ? ` – ${fmtTime(rec.check_out)}` : ''}</div>}
    </div>
  );
}

function TeamCell({ date, today, inCount, leaveCount, headcount, holiday }: { date: string; today: string; inCount: number; leaveCount: number; headcount: number; holiday: boolean }) {
  if (holiday || date > today) return null;
  const absent = Math.max(0, headcount - inCount - leaveCount);
  const full = inCount > 0 && absent === 0;
  return (
    <div className="mt-1 space-y-0.5 px-0.5 text-[11px]">
      <div className={cn('flex items-center justify-between rounded-md px-1.5 py-0.5 font-semibold tabular', inCount ? (full ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700') : 'bg-chip text-ink-3')}>
        <span>{inCount}/{headcount}</span><span className="font-medium opacity-80">in</span>
      </div>
      {leaveCount > 0 && <div className="px-1.5 text-amber-700">{leaveCount} on leave</div>}
      {date < today && absent > 0 && <div className="px-1.5 text-red-600">{absent} missing</div>}
    </div>
  );
}

/* =============================== staff: manual time =============================== */
/** Staff add a missed day themselves. The database enforces the same rules. */
function ManualTimeModal({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const sb = getSupabase();
  const today = companyToday();
  const [date, setDate] = useState<string | null>(today);
  const [checkIn, setCheckIn] = useState('09:00');
  const [checkOut, setCheckOut] = useState('18:00');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!date) { toast.error('Pick the day'); return; }
    if (!checkIn) { toast.error('Enter a check-in time'); return; }
    if (checkOut && checkOut <= checkIn) { toast.error('Check-out must be after check-in'); return; }
    setSaving(true);
    const { error } = await sb.rpc('set_my_attendance', { p_work_date: date, p_check_in: checkIn, p_check_out: checkOut || null, p_note: note.trim() || null });
    setSaving(false);
    if (error) { toast.error(error.message.replace(/^.*?ERROR:\s*/, '')); return; }
    toast.success('Times added');
    onSaved();
    onClose();
  };

  return (
    <Modal title="Add manual time" subtitle="For a day you forgot to check in or out." onClose={onClose} width={480}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving || !date}>{saving ? 'Saving…' : 'Save times'}</Button></>}>
      <div className="space-y-4">
        <div>
          <span className="label">Day</span>
          <DatePicker value={date} onChange={setDate} showBs />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Check in</label>
            <TimePicker value={checkIn || null} onChange={v => setCheckIn(v ?? '')} label="Check in" />
          </div>
          <div>
            <label className="label">Check out <span className="normal-case tracking-normal text-ink-3">(optional)</span></label>
            <TimePicker value={checkOut || null} onChange={v => setCheckOut(v ?? '')} label="Check out" clearable placeholder="Not yet" />
          </div>
        </div>
        <div>
          <label htmlFor="man-note" className="label">Reason (optional)</label>
          <input id="man-note" value={note} maxLength={500} onChange={e => setNote(e.target.value)} className="input" placeholder="e.g. Forgot to check in" />
        </div>
        <p className="text-[12px] text-ink-3">Times are Nepal time. If a day already has a record, ask an admin to change it.</p>
      </div>
    </Modal>
  );
}

/* =============================== pause (break) =============================== */
/** Pausing (e.g. lunch) asks for an optional note. Resuming is a single click — no modal. */
function PauseModal({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const sb = getSupabase();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { error } = await sb.rpc('start_break', { p_note: note.trim() || null });
    setSaving(false);
    if (error) { toast.error(error.message.replace(/^.*?ERROR:\s*/, '')); return; }
    toast.success('Paused');
    onSaved();
    onClose();
  };
  return (
    <Modal title="Pause" subtitle="e.g. lunch — the clock keeps your worked time separate" onClose={onClose} width={420}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Pause'}</Button></>}>
      <div>
        <label htmlFor="break-note" className="label">Note (optional)</label>
        <input id="break-note" autoFocus value={note} maxLength={300} onChange={e => setNote(e.target.value)} className="input" placeholder="e.g. Lunch" />
      </div>
    </Modal>
  );
}
