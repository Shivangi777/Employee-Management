'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownUp, Building2, Download, KeyRound, Landmark, Plus, Users } from 'lucide-react';
import { useHr } from './hr-provider';
import { useShell } from './app-shell';
import { Avatar, Button, EmptyState, Skeleton, StatusBadge, Tag } from './ui';
import { Picker } from './pickers';
import { PageHeader, SearchInput, Secret, Tabs } from './bits';
import { CATEGORY_PLURAL } from '@/lib/constants';
import { adToBs, cn, downloadCsv, fmtBs, fmtDate, fmtPhone, npr, tenure, todayStr } from '@/lib/utils';
import type { Category, Employee } from '@/lib/types';

type Sort = 'name' | 'start' | 'salary' | 'code';

export function Directory({ category }: { category: Category }) {
  const hr = useHr();
  const shell = useShell();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'current' | 'former' | 'all'>('current');
  const [bank, setBank] = useState<string | null>(null);
  const [client, setClient] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('name');
  const isIntern = category === 'ai_intern';

  const all = hr.db.employees.filter(e => e.category === category);
  const onLeaveToday = new Set(hr.db.leaves.filter(l => l.status === 'approved' && l.start_date <= todayStr() && l.end_date >= todayStr()).map(l => l.employee_id));
  const banks = [...new Set(all.map(e => e.bank_name).filter(Boolean) as string[])].sort();
  const clients = [...new Set(all.map(e => e.client_company).filter(Boolean) as string[])].sort();

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all
      .filter(e => status === 'all' || (status === 'former' ? e.status === 'former' : e.status !== 'former'))
      .filter(e => !bank || e.bank_name === bank)
      .filter(e => !client || e.client_company === client)
      .filter(e => !s || [e.full_name, e.employee_code, e.job_title, e.phone, e.email, e.bank_name, e.client_company, e.reporting_manager, e.citizenship_number, e.pan_number, e.account_number]
        .join(' ').toLowerCase().includes(s))
      .sort((a, b) => sort === 'name' ? a.full_name.localeCompare(b.full_name)
        : sort === 'start' ? (b.start_date_ad ?? '').localeCompare(a.start_date_ad ?? '')
        : sort === 'salary' ? (b.salary_ctc ?? 0) - (a.salary_ctc ?? 0)
        : (a.employee_code ?? '').localeCompare(b.employee_code ?? ''));
  }, [all, q, status, bank, client, sort]);

  const current = all.filter(e => e.status !== 'former');
  const payroll = current.reduce((s, e) => s + (e.salary_ctc ?? 0), 0);

  const exportCsv = () => {
    const head = ['Code', 'Name', 'Type', 'Status', 'Job title', 'Contact number', 'Email', "Guardian's contact", 'Relation', 'Date of birth', 'Address', 'PAN', 'Citizenship', 'CIT number', 'Bank',
      'Account number', 'Account holder', 'Salary (CTC)', 'Start date (AD)', 'Start date (BS)', 'End date', 'Company/Client', 'Reporting manager', 'Manager contact', 'Working hours', 'Working days', 'Location', 'Notes'];
    downloadCsv(`${CATEGORY_PLURAL[category].replace(' ', '-')}-${todayStr()}.csv`, [head, ...rows.map(e => [e.employee_code, e.full_name, e.category === 'staff' ? 'Staff' : 'AI Intern', e.status, e.job_title, e.phone, e.email,
      e.guardian_phone, e.guardian_relation, e.date_of_birth, e.address, e.pan_number, e.citizenship_number, e.cit_number, e.bank_name, e.account_number, e.account_holder_name, e.salary_ctc,
      e.start_date_ad, fmtBs(e.start_date_bs), e.end_date, e.client_company, e.reporting_manager, e.manager_contact, e.working_hours, e.working_days, e.work_location, e.notes])], [5, 7, 11, 15]);
  };

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title={CATEGORY_PLURAL[category]}
        subtitle={<>{current.length} current · {npr(payroll)} monthly CTC{isIntern && clients.length ? ` · ${clients.length} clients` : ''}</>}
        actions={<>
          <Button onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" />Export</Button>
          <Button variant="primary" onClick={() => shell.addPerson(category)}><Plus className="h-4 w-4" />Add {isIntern ? 'intern' : 'staff'}</Button>
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder={`Search ${isIntern ? 'interns' : 'staff'} by name, phone, bank, PAN…`} className="w-full sm:w-80" />
        <Tabs value={status} onChange={setStatus} options={[
          { value: 'current', label: 'Current', count: current.length },
          { value: 'former', label: 'Former', count: all.length - current.length },
          { value: 'all', label: 'All', count: all.length },
        ]} />
        <Picker variant="chip" value={bank} onChange={setBank} placeholder="All banks" clearable icon={<Landmark className="h-3.5 w-3.5 text-ink-3" />} options={banks.map(b => ({ value: b, label: b }))} />
        {isIntern && <Picker variant="chip" value={client} onChange={setClient} placeholder="All clients" clearable searchable icon={<Building2 className="h-3.5 w-3.5 text-ink-3" />} options={clients.map(c => ({ value: c, label: c }))} />}
        <div className="flex-1" />
        <Picker variant="chip" value={sort} onChange={v => setSort((v as Sort) ?? 'name')} icon={<ArrowDownUp className="h-3.5 w-3.5 text-ink-3" />}
          options={[{ value: 'name', label: 'Sort: Name' }, { value: 'start', label: 'Sort: Newest' }, { value: 'salary', label: 'Sort: Salary' }, { value: 'code', label: 'Sort: Code' }]} />
      </div>

      {hr.loading ? (
        <div className="surface space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : !rows.length ? (
        <div className="surface"><EmptyState icon={Users} title={all.length ? 'No one matches these filters' : `No ${isIntern ? 'interns' : 'staff'} yet`}
          body={all.length ? 'Try clearing the search or filters.' : 'Add the first person to get started.'}
          action={all.length ? <Button onClick={() => { setQ(''); setBank(null); setClient(null); setStatus('all'); }}>Clear filters</Button> : <Button variant="primary" onClick={() => shell.addPerson(category)}><Plus className="h-4 w-4" />Add</Button>} /></div>
      ) : (
        <>
          {/* desktop table */}
          <div className="surface hidden overflow-hidden md:block">
            <div className="thin-scroll overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-[13.5px]">
                <thead className="border-b border-line bg-[#f8fafc] text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
                  <tr>
                    <th className="py-3 pr-3 pl-5">Name</th>
                    <th className="px-3 py-3">Contact</th>
                    {isIntern ? <th className="px-3 py-3">Client · hours</th> : <th className="px-3 py-3">PAN · CIT</th>}
                    <th className="px-3 py-3">Bank account</th>
                    <th className="px-3 py-3 text-right">Salary</th>
                    <th className="px-3 py-3">Started</th>
                    <th className="py-3 pr-5 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map(e => <Row key={e.id} e={e} intern={isIntern} onLeave={onLeaveToday.has(e.id)} hasLogin={!!hr.userFor(e.id)} onOpen={() => router.push('/people/' + e.id)} />)}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line bg-[#f8fafc] px-5 py-2.5 text-[12px] text-ink-3">{rows.length} of {all.length} · Account numbers are hidden until you click the eye.</div>
          </div>

          {/* mobile cards */}
          <div className="space-y-2.5 md:hidden">
            {rows.map(e => (
              <button key={e.id} onClick={() => router.push('/people/' + e.id)} className="surface flex w-full items-center gap-3 p-4 text-left">
                <Avatar name={e.full_name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-navy-900">{e.full_name}</span>
                  <span className="block truncate text-[12.5px] text-ink-3">{[e.job_title, isIntern ? e.client_company : e.bank_name].filter(Boolean).join(' · ')}</span>
                  <span className="mt-1 block text-[12.5px] text-ink-2">{npr(e.salary_ctc)} · {fmtPhone(e.phone) || 'No phone'}</span>
                </span>
                <StatusBadge status={e.status} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Row({ e, intern, onLeave, hasLogin, onOpen }: { e: Employee; intern: boolean; onLeave: boolean; hasLogin: boolean; onOpen: () => void }) {
  return (
    <tr onClick={onOpen} className="cursor-pointer transition-colors hover:bg-[#f8fafc]">
      <td className="py-3 pr-3 pl-5">
        <div className="flex items-center gap-3">
          <Avatar name={e.full_name} size={36} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-semibold text-navy-900">
              <span className="truncate">{e.full_name}</span>
              {hasLogin && <span title="Has a portal login"><KeyRound className="h-3 w-3 text-brand-500" /></span>}
            </div>
            <div className="truncate text-[12px] text-ink-3"><span className="font-mono">{e.employee_code}</span>{e.job_title && ` · ${e.job_title}`}</div>
          </div>
        </div>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <div className="tabular">{fmtPhone(e.phone) || <span className="text-ink-3">—</span>}</div>
        {e.guardian_phone && <div className="text-[12px] text-ink-3 tabular">{e.guardian_relation ?? 'Guardian'}: {fmtPhone(e.guardian_phone)}</div>}
      </td>
      {intern ? (
        <td className="max-w-[220px] px-3 py-3">
          <div className="truncate">{e.client_company ?? <span className="text-ink-3">—</span>}</div>
          <div className="truncate text-[12px] text-ink-3">{[e.working_hours, e.working_days].filter(Boolean).join(' · ')}</div>
        </td>
      ) : (
        <td className="px-3 py-3" onClick={ev => ev.stopPropagation()}>
          <Secret value={e.pan_number} keep={3} />
          {e.cit_number && <div className="text-[12px] text-ink-3"><span className="font-mono">{e.cit_number}</span></div>}
        </td>
      )}
      <td className="px-3 py-3" onClick={ev => ev.stopPropagation()}>
        <div className="max-w-[200px] truncate text-[12.5px] text-ink-2">{e.bank_name ?? '—'}</div>
        <Secret value={e.account_number} />
      </td>
      <td className="px-3 py-3 text-right font-semibold whitespace-nowrap text-navy-900 tabular">{npr(e.salary_ctc)}</td>
      <td className="px-3 py-3 whitespace-nowrap">
        <div>{e.start_date_ad ? fmtDate(e.start_date_ad) : <span className="text-ink-3">—</span>}</div>
        <div className="text-[12px] text-ink-3">{fmtBs(e.start_date_bs ?? adToBs(e.start_date_ad))}{e.start_date_ad && ` · ${tenure(e.start_date_ad, e.end_date)}`}</div>
      </td>
      <td className={cn('py-3 pr-5 pl-3')}>
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={e.status} />
          {onLeave && <Tag className="bg-amber-50 text-amber-700">On leave today</Tag>}
        </div>
      </td>
    </tr>
  );
}
