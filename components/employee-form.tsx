'use client';
import { useMemo, useState } from 'react';
import { BriefcaseBusiness, Building2, ChevronDown, IdCard, Phone, StickyNote, UserRound } from 'lucide-react';
import { useHr } from './hr-provider';
import { Button, Modal } from './ui';
import { DatePicker, Picker } from './pickers';
import { TextField } from './bits';
import { RELATIONS, STATUS_META } from '@/lib/constants';
import { adToBs, bsToAd, cn, fmtBs } from '@/lib/utils';
import type { Category, Employee, EmpStatus } from '@/lib/types';

type F = Record<keyof Employee, string>;
const KEYS: (keyof Employee)[] = ['employee_code', 'full_name', 'category', 'status', 'job_title', 'email', 'phone', 'guardian_phone', 'guardian_relation', 'date_of_birth', 'address',
  'pan_number', 'citizenship_number', 'cit_number', 'bank_name', 'account_number', 'account_holder_name', 'salary_ctc', 'start_date_ad', 'start_date_bs', 'end_date',
  'client_company', 'reporting_manager', 'manager_contact', 'working_hours', 'working_days', 'work_location', 'notes'];

function Section({ icon: I, title, children, open = true, onToggle }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode; open?: boolean; onToggle?: () => void }) {
  return (
    <fieldset className="border-t border-line pt-5 first:border-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <button type="button" onClick={onToggle} disabled={!onToggle} className="mb-4 flex w-full items-center gap-2.5 text-left">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-700"><I className="h-3.5 w-3.5" /></span>
        <span className="flex-1 font-display text-[14px] font-bold text-navy-900">{title}</span>
        {onToggle && <ChevronDown className={cn('h-4 w-4 text-ink-3 transition-transform', !open && '-rotate-90')} />}
      </button>
      {open && <div className="grid gap-4 sm:grid-cols-2">{children}</div>}
    </fieldset>
  );
}

export function EmployeeForm({ employee, category = 'staff', onClose, onSaved }: { employee?: Employee; category?: Category; onClose: () => void; onSaved?: (e: Employee) => void }) {
  const hr = useHr();
  const nextCode = (c: Category) => {
    const prefix = c === 'staff' ? 'GTS-' : 'GTI-';
    const n = Math.max(0, ...hr.db.employees.map(e => e.employee_code?.startsWith(prefix) ? Number(e.employee_code.slice(4)) || 0 : 0)) + 1;
    return prefix + String(n).padStart(3, '0');
  };
  const [f, setF] = useState<F>(() => {
    const base = Object.fromEntries(KEYS.map(k => [k, employee?.[k] == null ? '' : String(employee[k])])) as F;
    if (!employee) { base.category = category; base.status = 'active'; base.employee_code = nextCode(category); base.job_title = category === 'ai_intern' ? 'AI Intern' : ''; base.working_days = category === 'ai_intern' ? 'Mon-Fri' : ''; }
    return base;
  });
  const [placementOpen, setPlacementOpen] = useState(employee ? !!(employee.client_company || employee.category === 'ai_intern') : category === 'ai_intern');
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (k: keyof Employee) => (v: string | null) => setF(p => ({ ...p, [k]: v ?? '' }));

  const banks = useMemo(() => [...new Set(hr.db.employees.map(e => e.bank_name).filter(Boolean) as string[])].sort(), [hr.db.employees]);
  const clients = useMemo(() => [...new Set(hr.db.employees.map(e => e.client_company).filter(Boolean) as string[])].sort(), [hr.db.employees]);
  const digits = (s: string) => s.replace(/\D/g, '');

  const errors = {
    full_name: !f.full_name.trim() ? 'Name is required' : null,
    salary_ctc: f.salary_ctc && isNaN(Number(f.salary_ctc.replace(/,/g, ''))) ? 'Enter a number, e.g. 25000' : null,
    start_date_bs: f.start_date_bs && !/^\d{4}-\d{2}-\d{2}$/.test(f.start_date_bs) ? 'Use YYYY-MM-DD, e.g. 2083-02-01' : null,
    email: f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) ? 'That doesn’t look like an email' : null,
  };
  const warn = {
    phone: f.phone && digits(f.phone).length !== 10 ? `${digits(f.phone).length} digits — Nepali mobiles have 10` : null,
    account_number: f.account_number && /\D/.test(f.account_number) ? 'Contains non-digits' : null,
    pan_number: f.pan_number && digits(f.pan_number).length !== 9 ? 'PAN numbers usually have 9 digits' : null,
  };

  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setSaving(true);
    const patch: Partial<Employee> = {};
    for (const k of KEYS) {
      const v = f[k].trim();
      (patch as Record<string, unknown>)[k] = v === '' ? null : k === 'salary_ctc' ? Number(v.replace(/,/g, '')) : v;
    }
    const r = await hr.saveEmployee(patch, employee?.id);
    setSaving(false);
    if (r.ok) { onClose(); onSaved?.(r.data); }
  };

  const isStaff = f.category === 'staff';
  return (
    <Modal title={employee ? `Edit ${employee.full_name}` : `Add ${isStaff ? 'staff member' : 'AI intern'}`} subtitle="Only the name is required. Everything else can be filled in later." onClose={onClose} width={760}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : employee ? 'Save changes' : 'Add person'}</Button></>}>
      <form className="space-y-5" onSubmit={e => { e.preventDefault(); save(); }} onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save(); }}>
        <Section icon={UserRound} title="Basics">
          <TextField label="Full name" required value={f.full_name} onChange={set('full_name')} error={tried ? errors.full_name : null} autoFocus={!employee} />
          <div>
            <span className="label">Type</span>
            <div className="grid h-10 grid-cols-2 rounded-xl border border-line-strong bg-white p-1">
              {(['staff', 'ai_intern'] as Category[]).map(c => (
                <button key={c} type="button" onClick={() => setF(p => ({ ...p, category: c, employee_code: employee ? p.employee_code : nextCode(c) }))}
                  className={cn('rounded-lg text-[13px] font-medium', f.category === c ? 'bg-navy-900 text-white' : 'text-ink-2 hover:bg-hover')}>{c === 'staff' ? 'Staff' : 'AI Intern'}</button>
              ))}
            </div>
          </div>
          <TextField label="Job title" value={f.job_title} onChange={set('job_title')} placeholder={isStaff ? 'e.g. SEO Analyst' : 'AI Intern'} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Employee code" value={f.employee_code} onChange={set('employee_code')} mono maxLength={20} />
            <div>
              <span className="label">Status</span>
              <Picker value={f.status} onChange={v => set('status')(v ?? 'active')} options={(Object.keys(STATUS_META) as EmpStatus[]).map(s => ({ value: s, label: STATUS_META[s].label, icon: <span className={cn('h-2 w-2 rounded-full', STATUS_META[s].dot)} /> }))} />
            </div>
          </div>
        </Section>

        <Section icon={Phone} title="Contact">
          <TextField label="Contact number" value={f.phone} onChange={set('phone')} inputMode="tel" placeholder="98XXXXXXXX" hint={warn.phone} />
          <TextField label="Email" value={f.email} onChange={set('email')} type="email" placeholder="name@gteams.ai" error={tried ? errors.email : null} />
          <TextField label="Guardian’s contact number" value={f.guardian_phone} onChange={set('guardian_phone')} inputMode="tel" />
          <div>
            <span className="label">Guardian relation</span>
            <Picker value={f.guardian_relation} onChange={set('guardian_relation')} placeholder="Choose relation" clearable searchable
              options={[...new Set([...RELATIONS, ...(f.guardian_relation ? [f.guardian_relation] : [])])].map(r => ({ value: r, label: r }))} onCreate={q => set('guardian_relation')(q.slice(0, 40))} />
          </div>
          <div>
            <span className="label">Date of birth</span>
            <DatePicker value={f.date_of_birth || null} onChange={set('date_of_birth')} quick={false} placeholder="Not set" />
          </div>
          <TextField label="Address" value={f.address} onChange={set('address')} maxLength={300} />
        </Section>

        <Section icon={IdCard} title="Identity & bank">
          <TextField label="PAN number" value={f.pan_number} onChange={set('pan_number')} inputMode="numeric" mono hint={warn.pan_number} />
          <TextField label="Citizenship number" value={f.citizenship_number} onChange={set('citizenship_number')} mono placeholder="e.g. 27-01-78-11364" />
          {isStaff && <TextField label="CIT number" value={f.cit_number} onChange={set('cit_number')} mono placeholder="e.g. 001GFS0061073" />}
          <div>
            <span className="label">Bank</span>
            <Picker value={f.bank_name} onChange={set('bank_name')} placeholder="Choose or type a bank" clearable searchable
              options={[...new Set([...banks, ...(f.bank_name ? [f.bank_name] : [])])].map(b => ({ value: b, label: b }))} onCreate={q => set('bank_name')(q.slice(0, 80))} />
          </div>
          <TextField label="Account number" value={f.account_number} onChange={set('account_number')} inputMode="numeric" mono hint={warn.account_number ?? 'Keep leading zeros exactly as on the bank record'} />
          <TextField label="Account holder name" value={f.account_holder_name} onChange={set('account_holder_name')} placeholder="As written at the bank" />
        </Section>

        <Section icon={BriefcaseBusiness} title="Employment & salary">
          <div>
            <span className="label">Start date (AD)</span>
            <DatePicker value={f.start_date_ad || null} quick={false} onChange={d => setF(p => ({ ...p, start_date_ad: d ?? '', start_date_bs: d ? (adToBs(d) ?? p.start_date_bs) : p.start_date_bs }))} />
          </div>
          <TextField label="Start date (BS)" value={f.start_date_bs} placeholder="YYYY-MM-DD"
            onChange={v => setF(p => { const ad = bsToAd(v); return { ...p, start_date_bs: v, start_date_ad: ad && !p.start_date_ad ? ad : p.start_date_ad }; })}
            error={tried ? errors.start_date_bs : null} hint={f.start_date_bs ? fmtBs(f.start_date_bs) + (f.start_date_ad && adToBs(f.start_date_ad) !== f.start_date_bs ? ' · doesn’t match the AD date' : '') : 'Filled in automatically from the AD date'} />
          <TextField label="Salary (CTC, monthly, Rs)" value={f.salary_ctc} onChange={set('salary_ctc')} inputMode="numeric" placeholder="25000" error={tried ? errors.salary_ctc : null}
            hint={f.salary_ctc && !errors.salary_ctc ? `Rs ${Number(f.salary_ctc.replace(/,/g, '')).toLocaleString('en-IN')}` : null} />
          <div>
            <span className="label">End date</span>
            <DatePicker value={f.end_date || null} quick={false} onChange={set('end_date')} placeholder="Still working" />
          </div>
        </Section>

        <Section icon={Building2} title={isStaff ? 'Client placement (optional)' : 'Client placement'} open={placementOpen} onToggle={() => setPlacementOpen(o => !o)}>
          <div>
            <span className="label">Company / client</span>
            <Picker value={f.client_company} onChange={set('client_company')} placeholder="Choose or type a client" clearable searchable
              options={[...new Set([...clients, ...(f.client_company ? [f.client_company] : [])])].map(c => ({ value: c, label: c }))} onCreate={q => set('client_company')(q.slice(0, 120))} />
          </div>
          <TextField label="Reporting manager" value={f.reporting_manager} onChange={set('reporting_manager')} />
          <TextField label="Manager email / contact" value={f.manager_contact} onChange={set('manager_contact')} />
          <TextField label="Working hours (NPT)" value={f.working_hours} onChange={set('working_hours')} placeholder="e.g. 7pm - 3am" />
          <TextField label="Working days" value={f.working_days} onChange={set('working_days')} placeholder="Mon-Fri" />
          <TextField label="Client location" value={f.work_location} onChange={set('work_location')} maxLength={300} />
        </Section>

        <Section icon={StickyNote} title="Notes">
          <div className="sm:col-span-2">
            <textarea value={f.notes} onChange={e => set('notes')(e.target.value)} rows={3} maxLength={4000} aria-label="Notes" placeholder="Anything else worth remembering"
              className="input resize-y" />
          </div>
        </Section>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
