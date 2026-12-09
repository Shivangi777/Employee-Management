'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, Coffee, FileText, LogIn, LogOut, Paperclip, Pencil, Play, Plus, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Avatar, Button, Modal, Ring, Skeleton } from './ui';
import { Card } from './bits';
import { ReportEditor } from './reports-page';
import { getSupabase } from '@/lib/supabase/client';
import { approvedLeaveDates, breakHours, isOnBreak, isWeekend } from '@/lib/attendance';
import { addDays, cn, companyToday, fmtHours, fmtTime, fmtWeek, hoursBetween, parseDate, weekStartOf } from '@/lib/utils';
import type { Attendance, AttendanceBreak, Employee, WeeklyReport } from '@/lib/types';

function useTick(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
const clean = (m: string) => m.replace(/^.*?ERROR:\s*/, '');
/** 3725 s → "01:02:05" */
const stopwatch = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
};

/* =============================== staff =============================== */
/** Big clock-in card + this week's hours + weekly report status, side by side. */
export function MyWorkPanel({ employee }: { employee: Employee }) {
  const hr = useHr();
  const sb = getSupabase();
  const today = companyToday();
  const monday = weekStartOf(today);
  const [rows, setRows] = useState<Attendance[]>([]);
  const [breaks, setBreaks] = useState<AttendanceBreak[]>([]);
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [breakNote, setBreakNote] = useState('');
  const [breakModal, setBreakModal] = useState<'start' | 'end' | null>(null);
  const now = useTick();

  const load = useCallback(async () => {
    const [a, r] = await Promise.all([
      sb.from('attendance').select('*').eq('employee_id', employee.id).or(`work_date.gte.${monday},check_out.is.null`).order('check_in'),
      sb.from('weekly_reports').select('*').eq('employee_id', employee.id).eq('week_start', monday).maybeSingle(),
    ]);
    if (a.error) { toast.error(a.error.message); setLoading(false); return; }
    const recs = (a.data ?? []) as Attendance[];
    setRows(recs);
    if (!r.error) setReport((r.data as WeeklyReport | null) ?? null);
    const ids = recs.map(x => x.id);
    if (ids.length) {
      const b = await sb.from('attendance_breaks').select('*').in('attendance_id', ids);
      if (!b.error) setBreaks((b.data ?? []) as AttendanceBreak[]);
    } else setBreaks([]);
    setLoading(false);
  }, [sb, employee.id, monday]);
  useEffect(() => { load(); }, [load]);

  const open = rows.find(r => !r.check_out);
  const todayRec = rows.find(r => r.work_date === today);
  const done = !!todayRec?.check_out;
  const nowIso = new Date(now).toISOString();
  const onBreak = !!open && isOnBreak(breaks, open.id);
  const openBreak = open ? breaks.find(b => b.attendance_id === open.id && !b.break_end) : undefined;
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map(d => {
    const r = rows.find(x => x.work_date === d);
    const hrs = r ? Math.max(0, hoursBetween(r.check_in, r.check_out ?? (d === today ? nowIso : r.check_in)) - breakHours(breaks, r.id, nowIso)) : 0;
    return { d, hours: hrs, live: !!r && !r.check_out };
  });
  const weekHours = week.reduce((s, x) => s + x.hours, 0);
  const max = Math.max(9, ...week.map(x => x.hours));

  const act = async (kind: 'check_in' | 'check_out') => {
    setBusy(true);
    const { error } = await sb.rpc(kind, { p_note: null });
    setBusy(false);
    if (error) return toast.error(clean(error.message));
    toast.success(kind === 'check_in' ? 'Checked in — have a great day!' : 'Checked out — thanks for today!');
    load();
  };
  const saveBreak = async () => {
    setBusy(true);
    const { error } = await sb.rpc(breakModal === 'start' ? 'start_break' : 'end_break', { p_note: breakNote.trim() || null });
    setBusy(false);
    if (error) return toast.error(clean(error.message));
    toast.success(breakModal === 'start' ? 'Break started' : 'Welcome back!');
    setBreakNote(''); setBreakModal(null);
    load();
  };

  if (loading) return <div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-[260px] rounded-2xl lg:col-span-2" /><Skeleton className="h-[260px] rounded-2xl" /></div>;

  const state = onBreak ? 'break' : open ? 'in' : done ? 'done' : 'out';
  const dow = parseDate(today).getDay();                 // 0 Sun … 6 Sat
  const weekEnd = dow === 5 || dow === 6 || dow === 0;   // Friday → Sunday
  const workday = !isWeekend(today) && !hr.holidaySet.has(today);
  const showClockNudge = state === 'out' && workday;
  const showReportNudge = weekEnd && !report;
  return (
    <div className="space-y-4">
    {(showClockNudge || showReportNudge) && (
      <div className="grid gap-3 md:grid-cols-2">
        {showClockNudge && (
          <div className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-xs"><Clock className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1"><div className="text-[13.5px] font-semibold text-navy-900">You haven’t clocked in today</div><div className="text-[12px] text-ink-3">Clock in when you start work.</div></div>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => act('check_in')}><LogIn className="h-3.5 w-3.5" />Clock in</Button>
          </div>
        )}
        {showReportNudge && (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-amber-700 shadow-xs"><FileText className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1"><div className="text-[13.5px] font-semibold text-amber-900">End of the week — weekly report due</div><div className="text-[12px] text-amber-800/80">{fmtWeek(monday)} · write it or upload a file.</div></div>
            <Button size="sm" variant="primary" onClick={() => setEditing(true)}><Plus className="h-3.5 w-3.5" />Submit</Button>
          </div>
        )}
      </div>
    )}
    <div className="grid gap-5 lg:grid-cols-3">
      <section className="surface overflow-hidden lg:col-span-2">
        <div className="grid sm:grid-cols-[1.1fr_1fr]">
          {/* clock */}
          <div className={cn('relative flex flex-col justify-between gap-5 p-6',
            state === 'in' ? 'bg-gradient-to-br from-brand-50 to-white' : state === 'done' ? 'bg-gradient-to-br from-emerald-50 to-white' : 'bg-gradient-to-br from-[#f4f7fb] to-white')}>
            <div className="flex items-center gap-2">
              <span className={cn('relative flex h-2.5 w-2.5')}>
                {(state === 'in' || state === 'break') && <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', state === 'break' ? 'bg-amber-400' : 'bg-brand-400')} />}
                <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', state === 'in' ? 'bg-brand-500' : state === 'break' ? 'bg-amber-500' : state === 'done' ? 'bg-emerald-500' : 'bg-slate-300')} />
              </span>
              <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">{state === 'in' ? 'Working now' : state === 'break' ? 'On a break' : state === 'done' ? 'Done for today' : 'Not clocked in'}</span>
            </div>
            <div>
              <div className="font-display text-[44px] leading-none font-bold tracking-tight text-navy-900 tabular">
                {state === 'in' || state === 'break' ? stopwatch((hoursBetween(open!.check_in, nowIso) - breakHours(breaks, open!.id, nowIso)) * 3600000)
                  : state === 'done' ? fmtHours(Math.max(0, hoursBetween(todayRec!.check_in, todayRec!.check_out) - breakHours(breaks, todayRec!.id))) : '--:--:--'}
              </div>
              <p className="mt-2 text-[13px] text-ink-3">
                {state === 'break' ? <>On break since <b className="text-ink">{fmtTime(openBreak!.break_start)}</b> · worked time shown is paused</>
                  : state === 'in' ? <>Clocked in at <b className="text-ink">{fmtTime(open!.check_in)}</b>{open!.work_date !== today && ' (an earlier day)'}</>
                  : state === 'done' ? <>{fmtTime(todayRec!.check_in)} → {fmtTime(todayRec!.check_out)}</>
                  : 'Start your day with one tap.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {state === 'out' && <button disabled={busy} onClick={() => act('check_in')} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-navy-800 px-6 text-[15px] font-semibold text-white shadow-lift transition hover:bg-navy-900 disabled:opacity-60"><LogIn className="h-5 w-5" />Clock in</button>}
              {(state === 'in' || state === 'break') && (
                <button disabled={busy} onClick={() => setBreakModal(state === 'in' ? 'start' : 'end')}
                  className={cn('inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-semibold shadow-xs transition disabled:opacity-60',
                    state === 'break' ? 'bg-amber-500 text-white hover:bg-amber-600' : 'border border-line-strong bg-white text-ink hover:bg-hover')}>
                  {state === 'break' ? <><Play className="h-4 w-4" />Resume</> : <><Coffee className="h-4 w-4" />Start break</>}
                </button>
              )}
              {(state === 'in' || state === 'break') && <button disabled={busy} onClick={() => act('check_out')} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#dc2626] px-6 text-[15px] font-semibold text-white shadow-lift transition hover:bg-[#b91c1c] disabled:opacity-60"><LogOut className="h-5 w-5" />Clock out</button>}
              {state === 'done' && <div className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600/10 text-[14px] font-semibold text-emerald-700"><CheckCircle2 className="h-5 w-5" />See you tomorrow</div>}
              <Link href="/attendance" className="inline-flex h-12 items-center rounded-xl border border-line-strong bg-white px-4 text-[13.5px] font-semibold text-ink shadow-xs hover:bg-hover">History</Link>
            </div>
          </div>
          {/* week bars */}
          <div className="border-t border-line p-6 sm:border-t-0 sm:border-l">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[14px]">This week</h3>
              <span className="font-display text-[20px] font-bold text-navy-900 tabular">{fmtHours(weekHours)}</span>
            </div>
            <div className="mt-5 flex h-[130px] items-end gap-2">
              {week.map(x => {
                const off = isWeekend(x.d);
                return (
                  <div key={x.d} className="flex flex-1 flex-col items-center gap-1.5" title={`${parseDate(x.d).toLocaleDateString('en-US', { weekday: 'long' })}: ${fmtHours(x.hours)}`}>
                    <div className="relative flex w-full flex-1 items-end overflow-hidden rounded-lg bg-[#eef2f6]">
                      <div className={cn('w-full rounded-lg transition-all', x.live ? 'bg-brand-400' : x.hours ? 'bg-navy-800' : '')} style={{ height: `${(x.hours / max) * 100}%` }} />
                    </div>
                    <span className={cn('text-[11px] font-semibold', x.d === today ? 'text-navy-900' : off ? 'text-ink-3/60' : 'text-ink-3')}>{parseDate(x.d).toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[12px] text-ink-3">{week.filter(x => x.hours).length} day{week.filter(x => x.hours).length === 1 ? '' : 's'} logged · {fmtWeek(monday)}</p>
          </div>
        </div>
      </section>

      {/* weekly report */}
      <section className="surface flex flex-col p-6">
        <div className="flex items-center gap-3">
          <span className={cn('grid h-10 w-10 place-items-center rounded-xl', report ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}><FileText className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1"><h3 className="text-[15px]">Weekly report</h3><p className="text-[12px] text-ink-3">{fmtWeek(monday)} · due by Sunday</p></div>
        </div>
        <div className="mt-4 flex-1">
          {report ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" />Submitted</div>
              {report.body && <p className="mt-1.5 line-clamp-3 text-[13px] text-ink-2">{report.body}</p>}
              {report.file_name && <p className="mt-1.5 flex items-center gap-1 truncate text-[12px] text-brand-700"><Paperclip className="h-3 w-3" />{report.file_name}</p>}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-3.5 text-[13px] text-amber-900">
              Not submitted yet. Write a few lines, upload a file, or both.
            </div>
          )}
        </div>
        <Button variant={report ? 'secondary' : 'primary'} className="mt-4 w-full" onClick={() => setEditing(true)}>
          {report ? <><Pencil className="h-4 w-4" />Edit report</> : <><Plus className="h-4 w-4" />Submit report</>}
        </Button>
      </section>

      {editing && <ReportEditor employeeId={employee.id} weekStart={monday} existing={report ?? undefined} onSaved={load} onClose={() => setEditing(false)} />}
      {breakModal && (
        <Modal title={breakModal === 'start' ? 'Start a break' : 'End break'} subtitle={breakModal === 'start' ? 'e.g. lunch — your worked time is paused while on break' : 'Resume your working time'} onClose={() => setBreakModal(null)} width={420}
          footer={<><Button onClick={() => setBreakModal(null)}>Cancel</Button><Button variant="primary" onClick={saveBreak} disabled={busy}>{busy ? 'Saving…' : breakModal === 'start' ? 'Start break' : 'Resume work'}</Button></>}>
          <div>
            <label htmlFor="dash-break-note" className="label">Note (optional)</label>
            <input id="dash-break-note" autoFocus value={breakNote} maxLength={300} onChange={e => setBreakNote(e.target.value)} className="input" placeholder={breakModal === 'start' ? 'e.g. Lunch' : 'e.g. Back from lunch'} />
          </div>
        </Modal>
      )}
    </div>
    </div>
  );
}

/* =============================== admin =============================== */
/** Today's attendance at a glance + this week's report submissions. */
export function TeamWorkPanel() {
  const hr = useHr();
  const sb = getSupabase();
  const today = companyToday();
  const monday = weekStartOf(today);
  const [rows, setRows] = useState<Attendance[]>([]);
  const [breaks, setBreaks] = useState<AttendanceBreak[]>([]);
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [a, r] = await Promise.all([
      sb.from('attendance').select('*').eq('work_date', today),
      sb.from('weekly_reports').select('id, employee_id, week_start, submitted_at').eq('week_start', monday),
    ]);
    if (!a.error) {
      const recs = (a.data ?? []) as Attendance[];
      setRows(recs);
      const ids = recs.map(x => x.id);
      if (ids.length) {
        const b = await sb.from('attendance_breaks').select('*').in('attendance_id', ids);
        if (!b.error) setBreaks((b.data ?? []) as AttendanceBreak[]);
      } else setBreaks([]);
    }
    if (!r.error) setReports((r.data ?? []) as WeeklyReport[]);
    setLoading(false);
  }, [sb, today, monday]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const active = useMemo(() => hr.db.employees.filter(e => e.status !== 'former').sort((a, b) => a.full_name.localeCompare(b.full_name)), [hr.db.employees]);
  const onLeave = useMemo(() => new Set(active.filter(e => approvedLeaveDates(e.id, hr.db.leaves).has(today)).map(e => e.id)), [active, hr.db.leaves, today]);
  const workday = !isWeekend(today) && !hr.holidaySet.has(today);
  const byEmp = new Map(rows.map(r => [r.employee_id, r]));
  const working = active.filter(e => byEmp.get(e.id) && !byEmp.get(e.id)!.check_out);
  const onBreak = working.filter(e => isOnBreak(breaks, byEmp.get(e.id)!.id));
  const finished = active.filter(e => byEmp.get(e.id)?.check_out);
  const missing = workday ? active.filter(e => !byEmp.has(e.id) && !onLeave.has(e.id)) : [];
  const expected = Math.max(1, active.length - onLeave.size);
  const submitted = new Set(reports.map(r => r.employee_id));
  const notSubmitted = active.filter(e => !submitted.has(e.id));

  if (loading) return <div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-[300px] rounded-2xl lg:col-span-2" /><Skeleton className="h-[300px] rounded-2xl" /></div>;

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card title="Attendance today" icon={CalendarCheck} className="lg:col-span-2" bodyClass="p-0"
        action={<Link href="/attendance" className="text-[12.5px] font-semibold text-brand-700 hover:underline">Open attendance →</Link>}>
        <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <Ring value={(working.length + finished.length) / expected} size={124} stroke={11} color="#1593b8" track="#eef2f6">
            <div className="text-center">
              <div className="font-display text-[28px] leading-none font-bold text-navy-900 tabular">{working.length + finished.length}</div>
              <div className="mt-1 text-[11px] font-medium text-ink-3">of {expected} in</div>
            </div>
          </Ring>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile icon={Timer} label="Working now" value={working.length - onBreak.length} tone="brand" />
            <Tile icon={Coffee} label="On a break" value={onBreak.length} tone="amber" />
            <Tile icon={CheckCircle2} label="Clocked out" value={finished.length} tone="emerald" />
            <Tile icon={Clock} label="Not in yet" value={missing.length} tone={missing.length ? 'red' : 'slate'} />
          </div>
        </div>
        <div className="grid border-t border-line md:grid-cols-2">
          <PeopleList title="Working now" empty={workday ? 'No one has clocked in yet.' : 'Weekend or holiday.'} people={working}
            right={e => isOnBreak(breaks, byEmp.get(e.id)!.id)
              ? <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">On break</span>
              : <span className="text-[12px] text-ink-3 tabular">since {fmtTime(byEmp.get(e.id)!.check_in)}</span>} />
          <PeopleList title="Not clocked in" empty={workday ? 'Everyone expected is in. 🎉' : 'No one needs to check in today.'} people={missing} className="md:border-l"
            right={() => <span className="h-2 w-2 rounded-full bg-red-400" />} />
        </div>
      </Card>

      <Card title="Weekly reports" icon={FileText} bodyClass="p-0" action={<Link href="/reports" className="text-[12.5px] font-semibold text-brand-700 hover:underline">Open →</Link>}>
        <div className="p-5">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[30px] leading-none font-bold text-navy-900 tabular">{submitted.size}<span className="ml-1 text-[15px] font-semibold text-ink-3">/ {active.length}</span></span>
            <span className="text-[12px] text-ink-3">{fmtWeek(monday)}</span>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#eef2f6]">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500 transition-all" style={{ width: `${active.length ? (submitted.size / active.length) * 100 : 0}%` }} />
          </div>
          <p className="mt-2 text-[12px] text-ink-3">{notSubmitted.length ? `${notSubmitted.length} still to submit` : 'Everyone has submitted this week'}</p>
        </div>
        {notSubmitted.length > 0 && (
          <ul className="thin-scroll max-h-[190px] divide-y divide-line overflow-y-auto border-t border-line">
            {notSubmitted.map(e => (
              <li key={e.id}><Link href={`/people/${e.id}`} className="flex items-center gap-2.5 px-5 py-2 hover:bg-hover">
                <Avatar name={e.full_name} size={24} /><span className="flex-1 truncate text-[13px] text-ink">{e.full_name}</span><ArrowRight className="h-3.5 w-3.5 text-ink-3" />
              </Link></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Tile({ icon: I, label, value, tone }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number; tone: 'brand' | 'emerald' | 'red' | 'amber' | 'slate' }) {
  const tones = { brand: 'bg-brand-50 text-brand-700', emerald: 'bg-emerald-50 text-emerald-700', red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-700', slate: 'bg-[#eef2f6] text-ink-3' };
  return (
    <div className="rounded-xl border border-line p-3">
      <span className={cn('grid h-7 w-7 place-items-center rounded-lg', tones[tone])}><I className="h-3.5 w-3.5" /></span>
      <div className="mt-2 font-display text-[22px] leading-none font-bold text-navy-900 tabular">{value}</div>
      <div className="mt-1 text-[11.5px] text-ink-3">{label}</div>
    </div>
  );
}

function PeopleList({ title, people, empty, right, className }: { title: string; people: Employee[]; empty: string; right: (e: Employee) => React.ReactNode; className?: string }) {
  return (
    <div className={cn('border-line', className)}>
      <div className="px-5 pt-3 pb-1 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">{title} · {people.length}</div>
      {people.length ? (
        <ul className="thin-scroll max-h-[200px] overflow-y-auto pb-2">
          {people.map(e => (
            <li key={e.id}><Link href={`/people/${e.id}`} className="flex items-center gap-2.5 px-5 py-1.5 hover:bg-hover">
              <Avatar name={e.full_name} size={24} /><span className="flex-1 truncate text-[13px] text-ink">{e.full_name}</span>{right(e)}
            </Link></li>
          ))}
        </ul>
      ) : <p className="px-5 pt-1 pb-4 text-[12.5px] text-ink-3">{empty}</p>}
    </div>
  );
}
