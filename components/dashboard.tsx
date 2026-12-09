'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, Award, BriefcaseBusiness, Cake, CalendarDays, CalendarOff, Check, GraduationCap, Megaphone, Pin, Plus, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { useShell } from './app-shell';
import { Avatar, Button, LeaveBadge, Skeleton } from './ui';
import { Card, Stat } from './bits';
import { MyWorkPanel, TeamWorkPanel } from './dashboard-widgets';
import { adToBs, cn, fmtBs, fmtDate, greeting, iso, parseDate, rangeLabel, tenure, timeAgo, todayStr } from '@/lib/utils';
import type { AuditRow, Employee } from '@/lib/types';

export function Dashboard() {
  const hr = useHr();
  if (hr.loading) return <div className="mx-auto max-w-[1400px] space-y-5"><Skeleton className="h-44 rounded-2xl" /><div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div><Skeleton className="h-80 rounded-2xl" /></div>;
  return hr.isAdmin ? <AdminDashboard /> : <EmployeeHome />;
}

/* ---------------- hero ---------------- */
function Hero({ name, children }: { name: string; children?: React.ReactNode }) {
  const t = todayStr();
  return (
    <section className="relative overflow-hidden rounded-2xl bg-navy-900 text-white shadow-lift">
      <div className="absolute inset-0 bg-[radial-gradient(900px_320px_at_10%_-30%,rgba(21,147,184,0.35),transparent_70%)]" />
      <div className="relative flex flex-wrap items-center gap-6 p-6 sm:p-8">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-brand-200">{greeting()},</p>
          <h1 className="mt-1 text-[26px] text-white sm:text-[30px]">{name.split(' ')[0]}</h1>
          <p className="mt-2 text-[13.5px] text-white/60">{fmtDate(t, { weekday: 'long' })} · {fmtBs(adToBs(t))} BS</p>
          {children && <div className="mt-5 flex flex-wrap gap-2 text-[13px]">{children}</div>}
        </div>
        <LiveClock />
      </div>
    </section>
  );
}
function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const id = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(id); }, []);
  if (!now) return <div className="h-[72px] w-[150px]" />;
  const [hm, ap] = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).split(' ');
  return (
    <div className="text-right">
      <div className="font-display text-[44px] leading-none font-bold tracking-tight tabular">{hm}<span className="ml-1.5 text-[16px] font-semibold text-white/60">{ap}</span></div>
      <div className="mt-2 text-[12px] font-medium tracking-wider text-white/50 uppercase">Kathmandu</div>
    </div>
  );
}

/* ---------------- admin ---------------- */
function AdminDashboard() {
  const hr = useHr();
  const router = useRouter();
  const today = todayStr();
  const in7 = iso(new Date(Date.now() + 7 * 86400000));
  const active = hr.db.employees.filter(e => e.status !== 'former');
  const staff = active.filter(e => e.category === 'staff'), interns = active.filter(e => e.category === 'ai_intern');
  const pending = hr.db.leaves.filter(l => l.status === 'pending').sort((a, b) => a.start_date.localeCompare(b.start_date));
  const approved = hr.db.leaves.filter(l => l.status === 'approved');
  const awayToday = approved.filter(l => l.start_date <= today && l.end_date >= today);
  const awaySoon = approved.filter(l => l.start_date > today && l.start_date <= in7);
  const holidays = hr.db.holidays.filter(h => h.date >= today).slice(0, 4);
  const gaps = active.map(e => ({ e, missing: missingFields(e) })).filter(x => x.missing.length).sort((a, b) => b.missing.length - a.missing.length);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <Hero name={hr.me.display_name}>
        <Pill>{active.length} people</Pill>
        <Pill>{awayToday.length ? `${awayToday.length} away today` : 'Everyone’s in today'}</Pill>
        {pending.length > 0 && <Link href="/leave"><Pill tone="amber">{pending.length} leave request{pending.length > 1 ? 's' : ''} to review</Pill></Link>}
      </Hero>

      <TeamWorkPanel />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Staff" value={staff.length} sub="current team members" icon={BriefcaseBusiness} tone="navy" onClick={() => router.push('/staff')} />
        <Stat label="AI Interns" value={interns.length} sub={`${new Set(interns.map(e => e.client_company?.trim()).filter(Boolean)).size} client placements`} icon={GraduationCap} onClick={() => router.push('/interns')} />
        <Stat label="On leave today" value={awayToday.length} sub={awaySoon.length ? `${awaySoon.length} more this week` : 'No one else this week'} icon={UserRound} tone="emerald" onClick={() => router.push('/leave')} />
        <Stat label="Leave to review" value={pending.length} sub={pending.length ? `Oldest asked ${timeAgo(pending.reduce((a, b) => a.created_at < b.created_at ? a : b).created_at)}` : 'All caught up'} icon={CalendarOff} tone="amber" onClick={() => router.push('/leave')} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Leave requests" icon={CalendarOff} className="lg:col-span-2" bodyClass="p-0" action={<Link href="/leave" className="text-[12.5px] font-semibold text-brand-700 hover:underline">Open leave →</Link>}>
          {pending.length ? (
            <ul className="divide-y divide-line">
              {pending.slice(0, 5).map(l => {
                const e = hr.emp(l.employee_id), t = hr.leaveType(l.leave_type_id);
                return (
                  <li key={l.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={e?.full_name} size={34} />
                    <Link href={`/leave?id=${l.id}`} className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-navy-900">{e?.full_name}</div>
                      <div className="truncate text-[12.5px] text-ink-3"><span style={{ color: t?.color }}>●</span> {t?.name} · {rangeLabel(l.start_date, l.end_date)} · {l.days}d · “{l.reason}”</div>
                    </Link>
                    <Button size="sm" variant="primary" onClick={async () => { if ((await hr.reviewLeave(l.id, 'approved', '')).ok) toast.success('Approved'); }}><Check className="h-3.5 w-3.5" />Approve</Button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="px-5 py-10 text-center text-[13px] text-ink-3">No requests waiting. New ones show up here and in your notifications.</p>}
        </Card>
        <MilestonesCard people={active} />
      </div>

      <TwoWeeks />

      <div className="grid gap-5 lg:grid-cols-3">
        <RecentActivity />
        <Card title="Missing details" icon={AlertTriangle} bodyClass="p-0">
          {gaps.length ? (
            <ul className="thin-scroll max-h-[300px] divide-y divide-line overflow-y-auto">
              {gaps.map(({ e, missing }) => (
                <li key={e.id}><Link href={`/people/${e.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-hover">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-ink">{e.full_name}</span><span className="block truncate text-[12px] text-amber-700">No {missing.join(', ')}</span></span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3" />
                </Link></li>
              ))}
            </ul>
          ) : <p className="px-5 py-10 text-center text-[13px] text-ink-3">Every record is complete.</p>}
        </Card>
        <div className="space-y-5">
          <HolidaysCard holidays={holidays} />
          <NoticesCard notices={hr.db.notices.slice(0, 2)} />
        </div>
      </div>
    </div>
  );
}

/* next 14 days: who's off + holidays, at a glance */
function TwoWeeks() {
  const hr = useHr();
  const router = useRouter();
  const start = parseDate(todayStr());
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const hol = new Map(hr.db.holidays.map(h => [h.date, h.name]));
  const leaves = hr.db.leaves.filter(l => ['approved', 'pending'].includes(l.status));
  return (
    <Card title="Next two weeks" icon={CalendarDays} bodyClass="p-0" action={<Link href="/leave" className="text-[12.5px] font-semibold text-brand-700 hover:underline">Full calendar →</Link>}>
      <div className="thin-scroll overflow-x-auto">
        <div className="grid min-w-[980px] grid-cols-14">
          {days.map((d, i) => {
            const s = iso(d), weekend = d.getDay() === 0 || d.getDay() === 6;
            const off = leaves.filter(l => l.start_date <= s && l.end_date >= s);
            return (
              <div key={s} className={cn('min-h-[128px] border-line p-2', i < 13 && 'border-r', weekend && 'bg-[#fafbfd]')}>
                <div className={cn('text-[11px] font-semibold uppercase', i === 0 ? 'text-brand-700' : 'text-ink-3')}>{i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                <div className="flex items-baseline justify-between">
                  <span className={cn('font-display text-[17px] font-bold tabular', weekend ? 'text-ink-3' : 'text-navy-900')}>{d.getDate()}</span>
                  <span className="text-[10.5px] text-ink-3 tabular">{Number(adToBs(s)?.slice(8))}</span>
                </div>
                {hol.has(s) && <div className="mt-1 truncate rounded-md bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-medium text-rose-700" title={hol.get(s)}>{hol.get(s)}</div>}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {!weekend && off.slice(0, 6).map(l => {
                    const e = hr.emp(l.employee_id), t = hr.leaveType(l.leave_type_id);
                    return (
                      <button key={l.id} onClick={() => router.push(`/leave?id=${l.id}`)} title={`${e?.full_name} · ${t?.name}${l.status === 'pending' ? ' (pending)' : ''}`}
                        className={cn('rounded-full', l.status === 'pending' && 'opacity-50')}>
                        <Avatar name={e?.full_name} size={24} className="ring-2 ring-white" />
                      </button>
                    );
                  })}
                  {!weekend && off.length > 6 && <span className="grid h-6 place-items-center rounded-full bg-[#eef2f6] px-1.5 text-[10.5px] font-semibold text-ink-2">+{off.length - 6}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="border-t border-line px-5 py-2 text-[12px] text-ink-3">Faded faces are pending requests · small numbers are BS dates</p>
    </Card>
  );
}

/* work anniversaries, intern 3- and 6-month marks, birthdays — next 30 days */
function MilestonesCard({ people }: { people: Employee[] }) {
  const today = todayStr();
  const limit = iso(new Date(Date.now() + 30 * 86400000));
  const items: { e: Employee; date: string; label: string; kind: 'anniv' | 'intern' | 'bday' }[] = [];
  const shift = (base: string, months: number) => { const d = parseDate(base); d.setMonth(d.getMonth() + months); return iso(d); };
  for (const e of people) {
    if (e.start_date_ad) {
      for (let y = 1; y <= 30; y++) { const d = shift(e.start_date_ad, 12 * y); if (d > limit) break; if (d >= today) items.push({ e, date: d, label: `${y} year${y > 1 ? 's' : ''} at GTeams`, kind: 'anniv' }); }
      if (e.category === 'ai_intern') for (const m of [3, 6]) { const d = shift(e.start_date_ad, m); if (d >= today && d <= limit) items.push({ e, date: d, label: `${m} months as intern — check-in`, kind: 'intern' }); }
    }
    if (e.date_of_birth) {
      const b = parseDate(e.date_of_birth), y = parseDate(today).getFullYear();
      for (const yy of [y, y + 1]) { const d = iso(new Date(yy, b.getMonth(), b.getDate())); if (d >= today && d <= limit) items.push({ e, date: d, label: 'Birthday', kind: 'bday' }); }
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date));
  const tone = { anniv: 'bg-brand-50 text-brand-700', intern: 'bg-violet-50 text-violet-700', bday: 'bg-rose-50 text-rose-700' };
  const Icon = { anniv: Award, intern: GraduationCap, bday: Cake };
  return (
    <Card title="Coming up" icon={Award} bodyClass="p-0">
      {items.length ? (
        <ul className="thin-scroll max-h-[330px] divide-y divide-line overflow-y-auto">
          {items.map((it, i) => {
            const I = Icon[it.kind];
            return (
              <li key={i}><Link href={`/people/${it.e.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-hover">
                <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', tone[it.kind])}><I className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-ink">{it.e.full_name}</span><span className="block truncate text-[12px] text-ink-3">{it.label}</span></span>
                <span className="text-[12px] font-medium text-ink-2 tabular">{it.date === today ? 'Today' : fmtDate(it.date, { year: undefined })}</span>
              </Link></li>
            );
          })}
        </ul>
      ) : <p className="px-5 py-10 text-center text-[13px] text-ink-3">No anniversaries, intern check-ins or birthdays in the next 30 days.</p>}
      <p className="border-t border-line px-5 py-2 text-[12px] text-ink-3">Next 30 days · add dates of birth to see birthdays</p>
    </Card>
  );
}

function RecentActivity() {
  const hr = useHr();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  useEffect(() => { hr.loadAudit(8).then(setRows); }, [hr.db.leaves, hr.db.employees]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card title="Recent changes" icon={Activity} bodyClass="p-0" action={<Link href="/activity" className="text-[12.5px] font-semibold text-brand-700 hover:underline">All →</Link>}>
      {!rows ? <div className="space-y-2 p-5">{[0, 1, 2].map(i => <Skeleton key={i} className="h-8" />)}</div> : rows.length ? (
        <ul className="divide-y divide-line">
          {rows.map(r => (
            <li key={r.id} className="flex items-start gap-3 px-5 py-2.5 text-[13px]">
              <Avatar name={r.actor_name ?? 'System'} size={24} />
              <span className="min-w-0 flex-1 leading-snug"><span className="font-medium text-ink">{r.actor_name ?? 'System'}</span> <span className="text-ink-3">{r.action}</span> <span className="text-ink-2">{r.summary}</span></span>
              <span className="shrink-0 text-[11.5px] text-ink-3">{timeAgo(r.created_at)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 py-10 text-center text-[13px] text-ink-3">Nothing changed yet.</p>}
    </Card>
  );
}

/* ---------------- employee ---------------- */
function EmployeeHome() {
  const hr = useHr();
  const shell = useShell();
  const me = hr.myEmployee;
  const today = todayStr();
  const holidays = hr.db.holidays.filter(h => h.date >= today).slice(0, 5);
  if (!me) return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <Hero name={hr.me.display_name} />
      <Card><p className="text-[13.5px] text-ink-2">Your login isn’t linked to a staff record yet. Ask the admin to link it so you can see your details and apply for leave.</p></Card>
      <NoticesCard notices={hr.db.notices.slice(0, 5)} />
    </div>
  );
  const mine = hr.db.leaves.filter(l => l.employee_id === me.id);
  const bal = hr.balances(me.id);
  const next = mine.filter(l => ['pending', 'approved'].includes(l.status) && l.end_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const missing = missingFields(me).filter(f => ['phone', 'guardian contact'].includes(f));
  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <Hero name={me.full_name}>
          {me.job_title && <Pill>{me.job_title}</Pill>}
          {me.client_company && <Pill>{me.client_company}</Pill>}
          {me.working_hours && <Pill>{me.working_hours}{me.working_days ? ` · ${me.working_days}` : ''}</Pill>}
          {me.start_date_ad && <Pill>{tenure(me.start_date_ad)} with us</Pill>}
      </Hero>
      <MyWorkPanel employee={me} />
      {missing.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-[13.5px] text-amber-900">
          <AlertTriangle className="h-4 w-4" /><span className="flex-1">Your {missing.join(' and ')} {missing.length > 1 ? 'are' : 'is'} missing. Please add {missing.length > 1 ? 'them' : 'it'} so we can reach you.</span>
          <Link href="/profile" className="font-semibold underline">Update my details</Link>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="My leave balance" icon={CalendarOff} className="lg:col-span-2" action={<Button size="sm" variant="primary" onClick={() => shell.applyLeave()}><Plus className="h-3.5 w-3.5" />Apply leave</Button>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {bal.map(b => (
              <div key={b.type.id} className="rounded-xl border border-line p-4">
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink-3"><span className="h-2.5 w-2.5 rounded-full" style={{ background: b.type.color }} />{b.type.name}</div>
                <div className="mt-1.5 font-display text-[26px] leading-none font-bold text-navy-900 tabular">{b.left ?? b.used}<span className="ml-1.5 text-[12px] font-medium text-ink-3">{b.left != null ? `left of ${b.type.annual_allowance}` : 'days taken'}</span></div>
                {b.pending > 0 && <div className="mt-1 text-[12px] text-amber-700">{b.pending} day(s) waiting for approval</div>}
              </div>
            ))}
          </div>
          <div className="mt-5">
            <div className="label">Coming up</div>
            {next.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {next.slice(0, 4).map(l => (
                  <li key={l.id}><Link href={`/leave?id=${l.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-hover">
                    <span className="h-2 w-2 rounded-full" style={{ background: hr.leaveType(l.leave_type_id)?.color }} />
                    <span className="flex-1">{hr.leaveType(l.leave_type_id)?.name} · {rangeLabel(l.start_date, l.end_date)}</span>
                    <LeaveBadge status={l.status} />
                  </Link></li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-ink-3">No upcoming leave.</p>}
          </div>
        </Card>
        <div className="space-y-5">
          <Card title="My details" icon={UserRound} action={<Link href="/profile" className="text-[12.5px] font-semibold text-brand-700 hover:underline">View all →</Link>}>
            <dl className="space-y-2.5 text-[13px]">
              <Row k="Employee code" v={me.employee_code} />
              <Row k="Joined" v={me.start_date_ad && `${fmtDate(me.start_date_ad)} · ${fmtBs(me.start_date_bs ?? adToBs(me.start_date_ad))}`} />
              <Row k="Bank" v={me.bank_name} />
              {me.reporting_manager && <Row k="Manager" v={me.reporting_manager} />}
            </dl>
          </Card>
          <HolidaysCard holidays={holidays} />
        </div>
      </div>
      <NoticesCard notices={hr.db.notices.slice(0, 4)} />
    </div>
  );
}

/* ---------------- shared bits ---------------- */
function Pill({ children, tone }: { children: React.ReactNode; tone?: 'amber' }) {
  return <span className={cn('inline-flex h-7 items-center rounded-full px-3 font-medium ring-1', tone === 'amber' ? 'bg-amber-400/15 text-amber-100 ring-amber-300/30' : 'bg-white/10 text-white/85 ring-white/15')}>{children}</span>;
}
function Row({ k, v }: { k: string; v?: React.ReactNode }) {
  return <div className="flex justify-between gap-3"><dt className="text-ink-3">{k}</dt><dd className="truncate text-right font-medium text-ink">{v || '—'}</dd></div>;
}
function HolidaysCard({ holidays }: { holidays: { id: string; date: string; name: string }[] }) {
  return (
    <Card title="Upcoming holidays" icon={CalendarDays} bodyClass="p-0" action={<Link href="/holidays" className="text-[12.5px] font-semibold text-brand-700 hover:underline">All →</Link>}>
      {holidays.length ? (
        <ul className="divide-y divide-line">
          {holidays.map(h => (
            <li key={h.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-center leading-none text-rose-700">
                <span><span className="block text-[10px] font-semibold uppercase">{parseDate(h.date).toLocaleDateString('en-US', { month: 'short' })}</span><span className="block font-display text-[15px] font-bold">{parseDate(h.date).getDate()}</span></span>
              </span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-ink">{h.name}</span><span className="block text-[12px] text-ink-3">{fmtDate(h.date, { weekday: 'short', year: undefined })} · {fmtBs(adToBs(h.date))}</span></span>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 py-8 text-center text-[13px] text-ink-3">No holidays added yet.</p>}
    </Card>
  );
}
function NoticesCard({ notices }: { notices: { id: string; title: string; body: string; pinned: boolean; created_at: string }[] }) {
  return (
    <Card title="Notices" icon={Megaphone} bodyClass="p-0" action={<Link href="/notices" className="text-[12.5px] font-semibold text-brand-700 hover:underline">All →</Link>}>
      {notices.length ? (
        <ul className="divide-y divide-line">
          {notices.map(n => (
            <li key={n.id} className="px-5 py-3">
              <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-navy-900">{n.pinned && <Pin className="h-3.5 w-3.5 text-brand-600" />}{n.title}</div>
              {n.body && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-2">{n.body}</p>}
              <p className="mt-1 text-[11.5px] text-ink-3">{fmtDate(n.created_at)}</p>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 py-8 text-center text-[13px] text-ink-3">No notices yet.</p>}
    </Card>
  );
}
export function missingFields(e: Employee) {
  const m: string[] = [];
  if (!e.phone) m.push('phone');
  if (!e.pan_number) m.push('PAN');
  if (!e.citizenship_number) m.push('citizenship');
  if (!e.account_number) m.push('bank account');
  if (!e.start_date_ad) m.push('start date');
  if (e.salary_ctc == null) m.push('salary');
  if (!e.guardian_phone) m.push('guardian contact');
  return m;
}
