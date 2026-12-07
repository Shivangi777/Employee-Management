'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CalendarOff, Check, ChevronLeft, ChevronRight, Download, MoreHorizontal, Plus, Trash2, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { useShell } from './app-shell';
import { Avatar, Button, EmptyState, IconButton, LeaveBadge, Menu, Modal, Skeleton } from './ui';
import { Picker } from './pickers';
import { PageHeader, SearchInput, Tabs } from './bits';
import { adToBs, cn, downloadCsv, fmtBs, fmtDateTime, iso, rangeLabel, timeAgo, todayStr } from '@/lib/utils';
import type { LeaveRequest } from '@/lib/types';

export function LeavePage() {
  const hr = useHr();
  const params = useSearchParams();
  const router = useRouter();
  const openId = params.get('id');
  const open = openId ? hr.db.leaves.find(l => l.id === openId) : undefined;
  const close = () => router.replace('/leave', { scroll: false });
  return (
    <>
      {hr.isAdmin ? <AdminLeave /> : <MyLeave />}
      {open && <LeaveDetail l={open} onClose={close} />}
    </>
  );
}

/* =============================== admin =============================== */
type AdminTab = 'pending' | 'upcoming' | 'all' | 'calendar';
function AdminLeave() {
  const hr = useHr();
  const shell = useShell();
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('pending');
  const [q, setQ] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const today = todayStr();
  const pending = hr.db.leaves.filter(l => l.status === 'pending');
  const upcoming = hr.db.leaves.filter(l => l.status === 'approved' && l.end_date >= today);
  const years = [...new Set([String(new Date().getFullYear()), ...hr.db.leaves.map(l => l.start_date.slice(0, 4))])].sort().reverse();

  const rows = useMemo(() => {
    const base = tab === 'pending' ? [...pending].sort((a, b) => a.start_date.localeCompare(b.start_date))
      : tab === 'upcoming' ? [...upcoming].sort((a, b) => a.start_date.localeCompare(b.start_date))
      : hr.db.leaves.filter(l => l.start_date.startsWith(year));
    const s = q.trim().toLowerCase();
    return base.filter(l => (!type || l.leave_type_id === type) && (!s || (hr.emp(l.employee_id)?.full_name ?? '').toLowerCase().includes(s) || l.reason.toLowerCase().includes(s)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, type, year, hr.db.leaves, hr.db.employees]);

  const exportCsv = () => downloadCsv(`leave-${tab}-${today}.csv`, [
    ['Name', 'Code', 'Type', 'From (AD)', 'To (AD)', 'From (BS)', 'To (BS)', 'Half day', 'Days', 'Status', 'Reason', 'Admin note', 'Requested', 'Reviewed by'],
    ...rows.map(l => { const e = hr.emp(l.employee_id); return [e?.full_name, e?.employee_code, hr.leaveType(l.leave_type_id)?.name, l.start_date, l.end_date, fmtBs(adToBs(l.start_date)), fmtBs(adToBs(l.end_date)),
      l.half_day ? 'Yes' : 'No', l.days, l.status, l.reason, l.admin_note, l.created_at.slice(0, 10), hr.userName(l.reviewed_by)]; }),
  ]);

  return (
    <div className="mx-auto max-w-[1300px]">
      <PageHeader title="Leave" subtitle={`${pending.length} waiting for review · ${upcoming.filter(l => l.start_date <= today).length} away today`}
        actions={<><Button onClick={exportCsv} disabled={!rows.length || tab === 'calendar'}><Download className="h-4 w-4" />Export</Button><Button variant="primary" onClick={() => shell.applyLeave()}><Plus className="h-4 w-4" />Add leave</Button></>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs value={tab} onChange={setTab} options={[
          { value: 'pending', label: 'To review', count: pending.length },
          { value: 'upcoming', label: 'Upcoming', count: upcoming.length },
          { value: 'all', label: 'All requests' },
          { value: 'calendar', label: 'Calendar' },
        ]} />
        {tab !== 'calendar' && <>
          <SearchInput value={q} onChange={setQ} placeholder="Search name or reason…" className="w-full sm:w-64" />
          <Picker variant="chip" value={type} onChange={setType} placeholder="All types" clearable options={hr.db.leaveTypes.map(t => ({ value: t.id, label: t.name, icon: <span className="h-2 w-2 rounded-full" style={{ background: t.color }} /> }))} />
          {tab === 'all' && <Picker variant="chip" value={year} onChange={v => setYear(v ?? String(new Date().getFullYear()))} options={years.map(y => ({ value: y, label: y }))} />}
        </>}
      </div>
      {hr.loading ? <Skeleton className="h-80" /> : tab === 'calendar' ? <LeaveCalendar onOpen={id => router.replace(`/leave?id=${id}`, { scroll: false })} /> : (
        <LeaveTable rows={rows} showPerson empty={tab === 'pending' ? 'Nothing to review — you’re all caught up.' : 'No leave here yet.'} />
      )}
    </div>
  );
}

function LeaveTable({ rows, showPerson, empty }: { rows: LeaveRequest[]; showPerson?: boolean; empty: string }) {
  const hr = useHr();
  const router = useRouter();
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  if (!rows.length) return <div className="surface"><EmptyState icon={CalendarOff} title={empty} /></div>;
  const openRow = (id: string) => router.replace(`/leave?id=${id}`, { scroll: false });
  return (
    <div className="surface overflow-hidden">
      <ul className="divide-y divide-line">
        {rows.map(l => {
          const e = hr.emp(l.employee_id), t = hr.leaveType(l.leave_type_id);
          return (
            <li key={l.id} onClick={() => openRow(l.id)} className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors hover:bg-[#f8fafc] sm:px-5">
              {showPerson && (
                <div className="flex w-full min-w-0 items-center gap-3 sm:w-56">
                  <Avatar name={e?.full_name} size={34} />
                  <div className="min-w-0"><div className="truncate font-semibold text-navy-900">{e?.full_name ?? 'Unknown'}</div><div className="truncate text-[12px] text-ink-3">{e?.job_title}</div></div>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink"><span className="h-2 w-2 rounded-full" style={{ background: t?.color }} />{t?.name}</span>
                  <span className="text-ink-2">{rangeLabel(l.start_date, l.end_date)}</span>
                  <span className="rounded-md bg-[#eef2f6] px-1.5 text-[11.5px] font-semibold text-ink-2 tabular">{l.half_day ? 'Half day' : `${l.days} day${Number(l.days) === 1 ? '' : 's'}`}</span>
                </div>
                <p className="mt-0.5 truncate text-[12.5px] text-ink-3">{l.reason}</p>
              </div>
              <span className="hidden text-[12px] text-ink-3 lg:block" title={fmtDateTime(l.created_at)}>Asked {timeAgo(l.created_at)}</span>
              <div className="flex items-center gap-2" onClick={ev => ev.stopPropagation()}>
                {hr.isAdmin && l.status === 'pending' ? (
                  <>
                    <Button size="sm" onClick={() => setRejecting(l)} className="text-red-700"><X className="h-3.5 w-3.5" />Reject</Button>
                    <Button size="sm" variant="primary" onClick={async () => { if ((await hr.reviewLeave(l.id, 'approved', '')).ok) toast.success(`Approved for ${e?.full_name}`); }}><Check className="h-3.5 w-3.5" />Approve</Button>
                  </>
                ) : <LeaveBadge status={l.status} />}
              </div>
            </li>
          );
        })}
      </ul>
      {rejecting && <ReviewModal l={rejecting} decision="rejected" onClose={() => setRejecting(null)} />}
    </div>
  );
}

function ReviewModal({ l, decision, onClose }: { l: LeaveRequest; decision: 'approved' | 'rejected'; onClose: () => void }) {
  const hr = useHr();
  const [note, setNote] = useState('');
  const e = hr.emp(l.employee_id);
  const go = async () => { if ((await hr.reviewLeave(l.id, decision, note)).ok) { toast.success(decision === 'approved' ? 'Approved' : 'Rejected'); onClose(); } };
  return (
    <Modal title={decision === 'approved' ? 'Approve leave' : 'Reject leave'} subtitle={`${e?.full_name} · ${rangeLabel(l.start_date, l.end_date)}`} onClose={onClose} width={440}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant={decision === 'rejected' ? 'danger' : 'primary'} onClick={go}>{decision === 'approved' ? 'Approve' : 'Reject'}</Button></>}>
      <label htmlFor="review-note" className="label">Note to {e?.full_name.split(' ')[0]} (optional)</label>
      <textarea id="review-note" autoFocus value={note} onChange={ev => setNote(ev.target.value)} rows={3} maxLength={1000} className="input resize-none"
        placeholder={decision === 'rejected' ? 'e.g. We have a client launch that week — can you move it?' : 'e.g. Enjoy!'} />
    </Modal>
  );
}

function LeaveDetail({ l, onClose }: { l: LeaveRequest; onClose: () => void }) {
  const hr = useHr();
  const [review, setReview] = useState<'approved' | 'rejected' | null>(null);
  const e = hr.emp(l.employee_id), t = hr.leaveType(l.leave_type_id);
  const canCancel = !hr.isAdmin && (l.status === 'pending' || (l.status === 'approved' && l.start_date > todayStr()));
  if (review) return <ReviewModal l={l} decision={review} onClose={() => { setReview(null); onClose(); }} />;
  return (
    <Modal title={`${t?.name ?? 'Leave'}`} subtitle={hr.isAdmin ? e?.full_name : undefined} onClose={onClose} width={480}
      footer={<>
        {hr.isAdmin && <Menu align="left" trigger={open => <Button onClick={open} className="mr-auto"><MoreHorizontal className="h-4 w-4" />More</Button>} items={[
          ...(l.status !== 'pending' ? [{ label: 'Move back to pending', icon: Undo2, onClick: () => hr.reviewLeave(l.id, 'pending', l.admin_note ?? '') }] : []),
          ...(l.status !== 'cancelled' ? [{ label: 'Mark as cancelled', icon: X, onClick: () => hr.reviewLeave(l.id, 'cancelled', l.admin_note ?? '') }] : []),
          { divider: true, label: '' },
          { label: 'Delete request', icon: Trash2, danger: true, onClick: async () => { if (await hr.confirm({ title: 'Delete this leave request?', body: 'It will be removed from everyone’s records. To keep a record, mark it as cancelled instead.', danger: true, confirm: 'Delete' })) { await hr.deleteLeave(l.id); onClose(); } } },
        ]} />}
        {canCancel && <Button className="mr-auto text-red-700" onClick={async () => { if (await hr.confirm({ title: 'Cancel this leave request?', confirm: 'Cancel request', danger: true })) { if ((await hr.cancelLeave(l.id)).ok) { toast.success('Request cancelled'); onClose(); } } }}>Cancel request</Button>}
        {hr.isAdmin && l.status === 'pending' ? <>
          <Button onClick={() => setReview('rejected')} className="text-red-700"><X className="h-4 w-4" />Reject</Button>
          <Button variant="primary" onClick={() => setReview('approved')}><Check className="h-4 w-4" />Approve</Button>
        </> : <Button onClick={onClose}>Close</Button>}
      </>}>
      <div className="space-y-4 text-[13.5px]">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
          <div>
            <div className="font-semibold text-navy-900">{rangeLabel(l.start_date, l.end_date)}</div>
            <div className="text-[12.5px] text-ink-3">{fmtBs(adToBs(l.start_date))}{l.end_date !== l.start_date && ` → ${fmtBs(adToBs(l.end_date))}`} BS</div>
          </div>
          <div className="text-right"><div className="font-display text-[22px] font-bold text-navy-900 tabular">{l.days}</div><div className="text-[11.5px] text-ink-3">{l.half_day ? 'half day' : 'working days'}</div></div>
        </div>
        <div className="flex items-center gap-2"><span className="text-ink-3">Status</span><LeaveBadge status={l.status} />{l.reviewed_at && <span className="text-[12px] text-ink-3">by {hr.userName(l.reviewed_by) ?? 'admin'} · {timeAgo(l.reviewed_at)}</span>}</div>
        <div><div className="label">Reason</div><p className="whitespace-pre-wrap text-ink">{l.reason}</p></div>
        {l.admin_note && <div><div className="label">Note from admin</div><p className="whitespace-pre-wrap text-ink">{l.admin_note}</p></div>}
        <p className="text-[12px] text-ink-3">Requested {fmtDateTime(l.created_at)}{hr.isAdmin && e && <> · <Link href={`/people/${e.id}`} className="font-medium text-brand-700 hover:underline">View profile</Link></>}</p>
      </div>
    </Modal>
  );
}

/* =============================== calendar =============================== */
export function LeaveCalendar({ onOpen, employeeId }: { onOpen: (id: string) => void; employeeId?: string }) {
  const hr = useHr();
  const [view, setView] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const start = new Date(view); start.setDate(1 - ((view.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const leaves = hr.db.leaves.filter(l => ['approved', 'pending'].includes(l.status) && (!employeeId || l.employee_id === employeeId));
  const hol = new Map(hr.db.holidays.map(h => [h.date, h.name]));
  const today = todayStr();
  const bsLabel = () => {
    const a = adToBs(iso(view)), b = adToBs(iso(new Date(view.getFullYear(), view.getMonth() + 1, 0)));
    return [a, b].map(x => fmtBs(x).replace(/ \d+,/, '')).filter((v, i, arr) => arr.indexOf(v) === i).join(' – ');
  };
  return (
    <div className="surface overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[16px]">{view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <span className="text-[12.5px] text-ink-3">{bsLabel()}</span>
        <div className="flex-1" />
        <Button size="sm" onClick={() => { const d = new Date(); setView(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
        <IconButton aria-label="Previous month" onClick={() => setView(v => new Date(v.getFullYear(), v.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></IconButton>
        <IconButton aria-label="Next month" onClick={() => setView(v => new Date(v.getFullYear(), v.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></IconButton>
      </div>
      <div className="grid grid-cols-7 border-b border-line bg-[#f8fafc] text-center text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const s = iso(d), inMonth = d.getMonth() === view.getMonth(), weekend = d.getDay() === 0 || d.getDay() === 6;
          const todays = leaves.filter(l => l.start_date <= s && l.end_date >= s);
          return (
            <div key={s} className={cn('min-h-[92px] border-line p-1.5 sm:min-h-[112px]', i % 7 !== 6 && 'border-r', i < 35 && 'border-b', (!inMonth || weekend) && 'bg-[#fafbfd]')}>
              <div className="flex items-center justify-between px-1">
                <span className={cn('grid h-6 min-w-6 place-items-center rounded-full text-[12px] tabular', s === today ? 'bg-navy-800 font-bold text-white' : inMonth ? 'font-medium text-ink' : 'text-ink-3/60')}>{d.getDate()}</span>
                <span className="text-[10px] text-ink-3 tabular">{Number(adToBs(s)?.slice(8))}</span>
              </div>
              {hol.has(s) && <div className="mt-1 truncate rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700" title={hol.get(s)}>{hol.get(s)}</div>}
              <div className="mt-1 space-y-0.5">
                {todays.slice(0, 3).map(l => {
                  const t = hr.leaveType(l.leave_type_id), e = hr.emp(l.employee_id);
                  return (
                    <button key={l.id} onClick={() => onOpen(l.id)} title={`${e?.full_name} · ${t?.name}${l.status === 'pending' ? ' (pending)' : ''}`}
                      className={cn('flex w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium', l.status === 'pending' && 'border border-dashed')}
                      style={{ background: t ? t.color + '1a' : undefined, color: t?.color, borderColor: t?.color }}>
                      <span className="truncate">{employeeId ? t?.name : e?.full_name.split(' ')[0]}{l.half_day ? ' ½' : ''}</span>
                    </button>
                  );
                })}
                {todays.length > 3 && <div className="px-1.5 text-[11px] text-ink-3">+{todays.length - 3} more</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-5 py-2.5 text-[12px] text-ink-3">
        {hr.db.leaveTypes.filter(t => t.active).map(t => <span key={t.id} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.name}</span>)}
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded border border-dashed border-ink-3" />Pending</span>
        <span>Small numbers are BS dates</span>
      </div>
    </div>
  );
}

/* =============================== employee =============================== */
function MyLeave() {
  const hr = useHr();
  const shell = useShell();
  const router = useRouter();
  const [tab, setTab] = useState<'requests' | 'calendar'>('requests');
  const me = hr.myEmployee;
  useEffect(() => { /* keep realtime fresh when opening the page */ hr.reload(['leaves']); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return <div className="surface mx-auto max-w-lg"><EmptyState icon={CalendarOff} title="No staff record linked" body="Ask the admin to link your login to your staff record." /></div>;
  const mine = hr.db.leaves.filter(l => l.employee_id === me.id);
  const bal = hr.balances(me.id);
  const upcoming = mine.filter(l => ['pending', 'approved'].includes(l.status) && l.end_date >= todayStr()).sort((a, b) => a.start_date.localeCompare(b.start_date));
  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="My leave" subtitle={`Your balance for ${new Date().getFullYear()}. Requests go to the admin and you’ll get a notification when they’re reviewed.`}
        actions={<Button variant="primary" onClick={() => shell.applyLeave()}><Plus className="h-4 w-4" />Apply leave</Button>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {bal.map(b => (
          <div key={b.type.id} className="surface p-4">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink-3"><span className="h-2.5 w-2.5 rounded-full" style={{ background: b.type.color }} />{b.type.name}</div>
            <div className="mt-2 font-display text-[28px] leading-none font-bold text-navy-900 tabular">{b.left ?? b.used}</div>
            <div className="mt-1 text-[12px] text-ink-3">{b.left != null ? `days left of ${b.type.annual_allowance}` : 'days taken'}{b.pending ? ` · ${b.pending} pending` : ''}</div>
            {b.left != null && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#eef2f6]"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (b.used / Number(b.type.annual_allowance || 1)) * 100)}%`, background: b.type.color }} /></div>}
          </div>
        ))}
      </div>
      {upcoming.length > 0 && (
        <div className="mt-6"><h2 className="mb-3 text-[16px]">Coming up</h2><LeaveTable rows={upcoming} empty="" /></div>
      )}
      <div className="mt-6 mb-3 flex items-center gap-3"><h2 className="flex-1 text-[16px]">All my requests</h2>
        <Tabs value={tab} onChange={setTab} options={[{ value: 'requests', label: 'List', count: mine.length }, { value: 'calendar', label: 'Calendar' }]} /></div>
      {tab === 'requests' ? <LeaveTable rows={mine} empty="You haven’t applied for leave yet." /> : <LeaveCalendar employeeId={me.id} onOpen={id => router.replace(`/leave?id=${id}`, { scroll: false })} />}
    </div>
  );
}
