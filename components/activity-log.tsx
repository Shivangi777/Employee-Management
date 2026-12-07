'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity } from 'lucide-react';
import { useHr } from './hr-provider';
import { Avatar, EmptyState, Skeleton } from './ui';
import { Picker } from './pickers';
import { PageHeader, SearchInput } from './bits';
import { cn, fmtDate, fmtDateTime, timeAgo } from '@/lib/utils';
import type { AuditRow } from '@/lib/types';

const ENTITY: Record<string, string> = { employee: 'Staff record', history: 'Employment history', leave: 'Leave', login: 'Login', holiday: 'Holiday', notice: 'Notice', leave_type: 'Leave type' };
const FIELD: Record<string, string> = { full_name: 'name', salary_ctc: 'salary', account_number: 'account number', bank_name: 'bank', pan_number: 'PAN', citizenship_number: 'citizenship', cit_number: 'CIT number',
  start_date_ad: 'start date', start_date_bs: 'start date (BS)', guardian_phone: 'guardian contact', guardian_relation: 'relation', client_company: 'client', reporting_manager: 'manager', manager_contact: 'manager contact',
  working_hours: 'working hours', working_days: 'working days', work_location: 'location', job_title: 'job title', employee_code: 'code', account_holder_name: 'account holder', admin_note: 'note', date_of_birth: 'date of birth', employee_id: 'linked record' };
const ACTION_TONE: Record<string, string> = { created: 'text-emerald-700', deleted: 'text-red-700', approved: 'text-emerald-700', rejected: 'text-red-700', cancelled: 'text-ink-3' };

export function ActivityLog() {
  const hr = useHr();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState<string | null>(null);
  useEffect(() => { hr.loadAudit(500).then(setRows); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => (rows ?? []).filter(r => (!entity || r.entity === entity) && (!q || `${r.actor_name} ${r.summary} ${(r.fields ?? []).join(' ')}`.toLowerCase().includes(q.toLowerCase()))), [rows, q, entity]);
  const groups = useMemo(() => {
    const m = new Map<string, AuditRow[]>();
    list.forEach(r => { const k = r.created_at.slice(0, 10); m.set(k, [...(m.get(k) ?? []), r]); });
    return [...m.entries()];
  }, [list]);
  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Activity" subtitle="Every change to staff records, leave, logins, holidays and notices. Bank and ID numbers are never shown here — only that they changed." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search activity…" className="w-full sm:w-72" />
        <Picker variant="chip" value={entity} onChange={setEntity} placeholder="Everything" clearable options={Object.entries(ENTITY).map(([value, label]) => ({ value, label }))} />
      </div>
      {!rows ? <Skeleton className="h-96" /> : !list.length ? <div className="surface"><EmptyState icon={Activity} title="No activity yet" /></div> : (
        <div className="space-y-5">
          {groups.map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">{fmtDate(day, { weekday: 'long' })}</h2>
              <ul className="surface divide-y divide-line overflow-hidden">
                {items.map(r => {
                  const link = r.entity === 'employee' && r.action !== 'deleted' && hr.emp(r.entity_id) ? `/people/${r.entity_id}` : r.entity === 'leave' && r.action !== 'deleted' ? `/leave?id=${r.entity_id}` : null;
                  const body = (
                    <>
                      <Avatar name={r.actor_name ?? 'System'} size={28} />
                      <div className="min-w-0 flex-1 text-[13.5px]">
                        <span className="font-semibold text-ink">{r.actor_name ?? 'System'}</span>{' '}
                        <span className={cn('font-medium', ACTION_TONE[r.action] ?? 'text-ink-2')}>{r.action}</span>{' '}
                        <span className="text-ink-3">{(ENTITY[r.entity] ?? r.entity).toLowerCase()}</span>{' '}
                        <span className="font-medium text-navy-900">{r.summary}</span>
                        {r.fields?.length ? <div className="mt-0.5 text-[12px] text-ink-3">Changed: {r.fields.map(f => FIELD[f] ?? f.replace(/_/g, ' ')).join(', ')}</div> : null}
                      </div>
                      <span className="shrink-0 text-[12px] text-ink-3" title={fmtDateTime(r.created_at)}>{timeAgo(r.created_at)}</span>
                    </>
                  );
                  return <li key={r.id}>{link ? <Link href={link} className="flex items-start gap-3 px-5 py-3 hover:bg-hover">{body}</Link> : <div className="flex items-start gap-3 px-5 py-3">{body}</div>}</li>;
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
