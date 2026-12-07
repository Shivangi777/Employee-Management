'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, Building2, CalendarOff, History as HistoryIcon, IdCard, KeyRound, MoreHorizontal, Pencil, Phone, Plus, StickyNote, Trash2, UserX, UserCheck } from 'lucide-react';
import { useHr } from './hr-provider';
import { useShell } from './app-shell';
import { Avatar, Button, EmptyState, IconButton, LeaveBadge, Menu, Modal, Skeleton, StatusBadge } from './ui';
import { DatePicker, Picker } from './pickers';
import { Card, Field, Secret, TextField } from './bits';
import { EmployeeForm } from './employee-form';
import { adToBs, cn, fmtBs, fmtDate, fmtPhone, npr, rangeLabel, tenure, todayStr } from '@/lib/utils';
import type { Category, Employee, History } from '@/lib/types';

export function EmployeeDetail({ id }: { id: string }) {
  const hr = useHr();
  const router = useRouter();
  const shell = useShell();
  const [edit, setEdit] = useState(false);
  const e = hr.emp(id);
  if (hr.loading) return <div className="mx-auto max-w-[1200px] space-y-4"><Skeleton className="h-36" /><Skeleton className="h-72" /></div>;
  if (!e) return <div className="surface mx-auto max-w-lg"><EmptyState icon={UserX} title="Person not found" body="They may have been deleted." action={<Button onClick={() => router.push('/staff')}>Back to staff</Button>} /></div>;
  const login = hr.userFor(e.id);
  const back = e.category === 'staff' ? '/staff' : '/interns';

  const remove = async () => {
    const ok = await hr.confirm({ title: `Delete ${e.full_name}?`, danger: true, confirm: 'Delete permanently',
      body: <>This permanently removes their record, employment history and all leave requests{login ? ', and unlinks their login' : ''}. If they simply left, use <b>Mark as former</b> instead so their history is kept.</> });
    if (ok && (await hr.deleteEmployee(e.id)).ok) router.push(back);
  };
  const toggleFormer = () => hr.saveEmployee(e.status === 'former' ? { status: 'active', end_date: null } : { status: 'former', end_date: e.end_date ?? todayStr() }, e.id);

  return (
    <div className="mx-auto max-w-[1200px]">
      <Link href={back} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink"><ArrowLeft className="h-4 w-4" />{e.category === 'staff' ? 'Staff' : 'AI Interns'}</Link>
      <PersonHeader e={e} actions={<>
        <Button onClick={() => shell.applyLeave(e.id)}><CalendarOff className="h-4 w-4" />Add leave</Button>
        <Button variant="primary" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" />Edit</Button>
        <Menu width={230} trigger={open => <IconButton onClick={open} aria-label="More actions" className="h-10 w-10 border border-line-strong bg-white"><MoreHorizontal className="h-4 w-4" /></IconButton>} items={[
          { label: login ? 'Manage login' : 'Create a login', icon: KeyRound, onClick: () => router.push('/accounts' + (login ? '' : `?new=${e.id}`)) },
          { label: e.status === 'former' ? 'Mark as active again' : 'Mark as former (left)', icon: e.status === 'former' ? UserCheck : UserX, onClick: toggleFormer },
          { divider: true, label: '' },
          { label: 'Delete permanently', icon: Trash2, danger: true, onClick: remove },
        ]} />
      </>} />

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <PersonInfo e={e} />
          <HistoryCard e={e} editable />
        </div>
        <div className="space-y-5">
          <LeaveSummary employeeId={e.id} />
          <Card title="Portal login" icon={KeyRound}>
            {login ? (
              <div className="text-[13.5px]">
                <div className="flex items-center justify-between"><span className="font-mono font-semibold text-navy-900">{login.username}</span>
                  <span className={cn('text-[12px] font-semibold', login.active ? 'text-emerald-700' : 'text-ink-3')}>{login.active ? 'Active' : 'Disabled'}</span></div>
                <p className="mt-1 text-[12.5px] text-ink-3">{login.role === 'admin' ? 'Administrator' : 'Can see their own profile and apply for leave.'}</p>
                <Link href="/accounts" className="mt-3 inline-block text-[13px] font-semibold text-brand-700 hover:underline">Reset password or disable →</Link>
              </div>
            ) : (
              <div className="text-[13.5px] text-ink-2">
                No login yet, so they can’t sign in.
                <Button className="mt-3 w-full" onClick={() => router.push(`/accounts?new=${e.id}`)}><Plus className="h-4 w-4" />Create login</Button>
              </div>
            )}
          </Card>
        </div>
      </div>
      {edit && <EmployeeForm employee={e} onClose={() => setEdit(false)} />}
    </div>
  );
}

export function PersonHeader({ e, actions }: { e: Employee; actions?: React.ReactNode }) {
  const hr = useHr();
  const onLeave = hr.db.leaves.find(l => l.employee_id === e.id && l.status === 'approved' && l.start_date <= todayStr() && l.end_date >= todayStr());
  return (
    <section className="relative overflow-hidden rounded-2xl bg-navy-900 text-white shadow-lift">
      <div className="absolute inset-0 bg-[radial-gradient(800px_300px_at_0%_-40%,rgba(21,147,184,0.45),transparent_70%)]" />
      <div className="relative flex flex-wrap items-center gap-5 p-5 sm:p-7">
        <Avatar name={e.full_name} size={72} className="ring-4 ring-white/10" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] text-white sm:text-[28px]">{e.full_name}</h1>
            <span className="inline-flex h-[22px] items-center rounded-full bg-white/10 px-2 text-[11.5px] font-semibold text-white/90 ring-1 ring-white/20">{e.category === 'staff' ? 'Staff' : 'AI Intern'}</span>
            <StatusBadge status={e.status} />
            {onLeave && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11.5px] font-semibold text-amber-200 ring-1 ring-amber-300/30">On leave until {fmtDate(onLeave.end_date, { year: undefined })}</span>}
          </div>
          <p className="mt-1 text-[14px] text-white/70">
            {[e.job_title, e.employee_code].filter(Boolean).join(' · ')}
            {e.start_date_ad && <> · Joined {fmtDate(e.start_date_ad)} ({tenure(e.start_date_ad, e.end_date)})</>}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2 [&_button]:shrink-0">{actions}</div>}
      </div>
    </section>
  );
}

export function PersonInfo({ e, hideSalary }: { e: Employee; hideSalary?: boolean }) {
  const hasPlacement = e.client_company || e.reporting_manager || e.working_hours || e.work_location;
  return (
    <>
      <Card title="Contact" icon={Phone}>
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Contact number">{e.phone && <a href={`tel:${e.phone}`} className="hover:underline">{fmtPhone(e.phone)}</a>}</Field>
          <Field label="Email">{e.email && <a href={`mailto:${e.email}`} className="hover:underline">{e.email}</a>}</Field>
          <Field label="Date of birth">{e.date_of_birth && fmtDate(e.date_of_birth)}</Field>
          <Field label="Guardian’s contact">{e.guardian_phone && fmtPhone(e.guardian_phone)}</Field>
          <Field label="Relation">{e.guardian_relation}</Field>
          <Field label="Address">{e.address}</Field>
        </dl>
      </Card>
      <Card title="Identity & bank" icon={IdCard}>
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="PAN number"><Secret value={e.pan_number} keep={3} /></Field>
          <Field label="Citizenship number"><Secret value={e.citizenship_number} keep={5} /></Field>
          {(e.category === 'staff' || e.cit_number) && <Field label="CIT number">{e.cit_number && <span className="font-mono text-[13px]">{e.cit_number}</span>}</Field>}
          <Field label="Bank">{e.bank_name}</Field>
          <Field label="Account number"><Secret value={e.account_number} /></Field>
          <Field label="Account holder name">{e.account_holder_name}</Field>
        </dl>
      </Card>
      <Card title="Employment" icon={BriefcaseBusiness}>
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Start date (AD)">{e.start_date_ad && fmtDate(e.start_date_ad, { weekday: 'short' })}</Field>
          <Field label="Start date (BS)" hint={e.start_date_bs && e.start_date_ad && adToBs(e.start_date_ad) !== e.start_date_bs ? `Converted from AD: ${fmtBs(adToBs(e.start_date_ad))}` : undefined}>
            {fmtBs(e.start_date_bs ?? adToBs(e.start_date_ad))}
          </Field>
          <Field label="Time with us">{e.start_date_ad && tenure(e.start_date_ad, e.end_date)}</Field>
          {!hideSalary && <Field label="Salary (CTC / month)"><span className="font-semibold text-navy-900">{e.salary_ctc != null ? npr(e.salary_ctc) : ''}</span></Field>}
          {hideSalary && <Field label="Salary (CTC / month)">{e.salary_ctc != null ? npr(e.salary_ctc) : ''}</Field>}
          <Field label="End date">{e.end_date && fmtDate(e.end_date)}</Field>
          <Field label="Employee code">{e.employee_code && <span className="font-mono text-[13px]">{e.employee_code}</span>}</Field>
        </dl>
      </Card>
      {hasPlacement && (
        <Card title="Client placement" icon={Building2}>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Company / client">{e.client_company}</Field>
            <Field label="Reporting manager">{e.reporting_manager}</Field>
            <Field label="Manager contact">{e.manager_contact && (/@/.test(e.manager_contact) ? <a className="hover:underline" href={`mailto:${e.manager_contact}`}>{e.manager_contact}</a> : e.manager_contact)}</Field>
            <Field label="Working hours (NPT)">{e.working_hours}</Field>
            <Field label="Working days">{e.working_days}</Field>
            <Field label="Location" className="lg:col-span-1">{e.work_location}</Field>
          </dl>
        </Card>
      )}
      {e.notes && <Card title="Notes" icon={StickyNote}><p className="text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink-2">{e.notes}</p></Card>}
    </>
  );
}

export function HistoryCard({ e, editable }: { e: Employee; editable?: boolean }) {
  const hr = useHr();
  const [editing, setEditing] = useState<History | 'new' | null>(null);
  const rows = hr.db.history.filter(h => h.employee_id === e.id);
  if (!editable && !rows.length) return null;
  return (
    <Card title="Employment history" icon={HistoryIcon} bodyClass="p-0"
      action={editable && <Button size="sm" onClick={() => setEditing('new')}><Plus className="h-3.5 w-3.5" />Add</Button>}>
      <ol className="relative">
        <li className="flex gap-4 px-5 py-4">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-500 ring-4 ring-brand-100" />
          <div className="flex-1 text-[13.5px]">
            <div className="font-semibold text-navy-900">{e.job_title || (e.category === 'staff' ? 'Staff' : 'AI Intern')} <span className="font-normal text-ink-3">· current</span></div>
            <div className="text-[12.5px] text-ink-3">{e.start_date_ad ? `From ${fmtDate(e.start_date_ad)}` : 'Start date not set'}{e.salary_ctc != null && ` · ${npr(e.salary_ctc)}`}</div>
          </div>
        </li>
        {rows.map(h => (
          <li key={h.id} className="group flex gap-4 border-t border-line px-5 py-4">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#c2cbd7]" />
            <div className="min-w-0 flex-1 text-[13.5px]">
              <div className="font-semibold text-ink">{h.title || (h.category === 'staff' ? 'Staff' : 'AI Intern')}</div>
              <div className="text-[12.5px] text-ink-3">
                {h.start_date ? fmtDate(h.start_date) : '?'} – {h.end_date ? fmtDate(h.end_date) : '?'}
                {h.start_date_bs && ` (${fmtBs(h.start_date_bs)} BS)`}{h.salary != null && ` · ${npr(h.salary)}`}
              </div>
              {h.note && <p className="mt-1 text-[12.5px] text-ink-2">{h.note}</p>}
            </div>
            {editable && (
              <Menu trigger={open => <IconButton onClick={open} aria-label="History options" className="opacity-60 group-hover:opacity-100"><MoreHorizontal className="h-4 w-4" /></IconButton>} items={[
                { label: 'Edit', icon: Pencil, onClick: () => setEditing(h) },
                { label: 'Delete', icon: Trash2, danger: true, onClick: async () => { if (await hr.confirm({ title: 'Delete this history entry?', danger: true, confirm: 'Delete' })) hr.deleteHistory(h.id); } },
              ]} />
            )}
          </li>
        ))}
      </ol>
      {editing && <HistoryForm e={e} h={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function HistoryForm({ e, h, onClose }: { e: Employee; h?: History; onClose: () => void }) {
  const hr = useHr();
  const [cat, setCat] = useState<Category>(h?.category ?? 'ai_intern');
  const [title, setTitle] = useState(h?.title ?? '');
  const [start, setStart] = useState<string | null>(h?.start_date ?? null);
  const [end, setEnd] = useState<string | null>(h?.end_date ?? null);
  const [salary, setSalary] = useState(h?.salary != null ? String(h.salary) : '');
  const [note, setNote] = useState(h?.note ?? '');
  const save = async () => {
    const r = await hr.saveHistory({ employee_id: e.id, category: cat, title: title || null, start_date: start, start_date_bs: adToBs(start), end_date: end, salary: salary ? Number(salary.replace(/,/g, '')) : null, note: note || null }, h?.id);
    if (r.ok) onClose();
  };
  return (
    <Modal title={h ? 'Edit history entry' : 'Add a past role'} subtitle="e.g. their internship before becoming staff, or a previous salary." onClose={onClose} width={520}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><span className="label">Type</span><Picker value={cat} onChange={v => setCat((v as Category) ?? 'staff')} options={[{ value: 'staff', label: 'Staff' }, { value: 'ai_intern', label: 'AI Intern' }]} /></div>
        <TextField label="Title" value={title} onChange={setTitle} placeholder="e.g. AI Intern" />
        <div><span className="label">From</span><DatePicker value={start} onChange={setStart} quick={false} /></div>
        <div><span className="label">To</span><DatePicker value={end} onChange={setEnd} quick={false} min={start} /></div>
        <TextField label="Salary (Rs)" value={salary} onChange={setSalary} inputMode="numeric" />
        <TextField label="Note" value={note} onChange={setNote} className="sm:col-span-2" maxLength={500} />
      </div>
    </Modal>
  );
}

export function LeaveSummary({ employeeId }: { employeeId: string }) {
  const hr = useHr();
  const year = new Date().getFullYear();
  const bal = hr.balances(employeeId, year);
  const recent = hr.db.leaves.filter(l => l.employee_id === employeeId).slice(0, 6);
  return (
    <Card title={`Leave in ${year}`} icon={CalendarOff} bodyClass="p-0">
      <div className="grid grid-cols-2 gap-px bg-line">
        {bal.map(b => (
          <div key={b.type.id} className="bg-white px-4 py-3.5">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-3"><span className="h-2 w-2 rounded-full" style={{ background: b.type.color }} />{b.type.name}</div>
            <div className="mt-1 font-display text-[20px] font-bold text-navy-900 tabular">{b.left != null ? b.left : b.used}<span className="ml-1 text-[12px] font-medium text-ink-3">{b.left != null ? `left of ${b.type.annual_allowance}` : 'days taken'}</span></div>
            {b.pending > 0 && <div className="text-[11.5px] text-amber-700">{b.pending} pending</div>}
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        {recent.length ? recent.map(l => {
          const t = hr.leaveType(l.leave_type_id);
          return (
            <Link key={l.id} href={`/leave?id=${l.id}`} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-0 hover:bg-hover">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t?.color }} />
              <span className="min-w-0 flex-1"><span className="block truncate text-ink">{rangeLabel(l.start_date, l.end_date)}</span><span className="block text-[12px] text-ink-3">{t?.name} · {l.days} day{Number(l.days) === 1 ? '' : 's'}</span></span>
              <LeaveBadge status={l.status} />
            </Link>
          );
        }) : <p className="px-4 py-6 text-center text-[13px] text-ink-3">No leave taken yet.</p>}
      </div>
    </Card>
  );
}
