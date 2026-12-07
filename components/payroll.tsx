'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Download, Eye, EyeOff, Info, Landmark, Wallet } from 'lucide-react';
import { useHr } from './hr-provider';
import { Avatar, Button, Checkbox, EmptyState, IconButton, Skeleton, Tag } from './ui';
import { Card, PageHeader, Secret, Tabs } from './bits';
import { BS_MONTHS, adToBs, cn, downloadCsv, iso, npr, parseDate } from '@/lib/utils';
import type { Category } from '@/lib/types';

export function Payroll() {
  const hr = useHr();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [cat, setCat] = useState<'all' | Category>('all');
  const [reveal, setReveal] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const first = iso(month), last = iso(new Date(month.getFullYear(), month.getMonth() + 1, 0));

  // working days (Mon–Fri, minus holidays) in a date range
  const workDays = (a: string, b: string) => {
    let n = 0;
    for (let d = parseDate(a); iso(d) <= b; d.setDate(d.getDate() + 1)) if (d.getDay() % 6 !== 0 && !hr.holidaySet.has(iso(d))) n++;
    return n;
  };
  const monthDays = workDays(first, last);

  const rows = useMemo(() => hr.db.employees
    .filter(e => cat === 'all' || e.category === cat)
    .filter(e => (!e.start_date_ad || e.start_date_ad <= last) && (!e.end_date || e.end_date >= first) && (e.status !== 'former' || (e.end_date && e.end_date >= first)))
    .map(e => {
      const unpaidTypes = new Set(hr.db.leaveTypes.filter(t => !t.paid).map(t => t.id));
      const unpaid = hr.db.leaves.filter(l => l.employee_id === e.id && l.status === 'approved' && unpaidTypes.has(l.leave_type_id) && l.start_date <= last && l.end_date >= first)
        .reduce((s, l) => s + (l.half_day ? 0.5 : workDays(l.start_date > first ? l.start_date : first, l.end_date < last ? l.end_date : last)), 0);
      const from = e.start_date_ad && e.start_date_ad > first ? e.start_date_ad : first;
      const to = e.end_date && e.end_date < last ? e.end_date : last;
      const partial = from !== first || to !== last;
      const worked = partial ? workDays(from, to) : monthDays;
      const ctc = e.salary_ctc ?? 0;
      const net = monthDays ? Math.round(ctc * Math.max(0, worked - unpaid) / monthDays) : ctc;
      return { e, unpaid, partial, worked, ctc, net };
    })
    .sort((a, b) => (a.e.category === b.e.category ? a.e.full_name.localeCompare(b.e.full_name) : a.e.category === 'staff' ? -1 : 1)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [hr.db, cat, first, last]);

  const amount = (r: (typeof rows)[number]) => (adjust ? r.net : r.ctc);
  const total = rows.reduce((s, r) => s + amount(r), 0);
  const byBank = [...rows.reduce((m, r) => { const k = bankKey(r.e.bank_name); const v = m.get(k) ?? { n: 0, sum: 0 }; m.set(k, { n: v.n + 1, sum: v.sum + amount(r) }); return m; }, new Map<string, { n: number; sum: number }>())]
    .sort((a, b) => b[1].sum - a[1].sum);
  const missingAcct = rows.filter(r => !r.e.account_number || !r.e.bank_name);
  const bsLabel = (() => { const a = adToBs(first)!, b = adToBs(last)!; const m = (s: string) => `${BS_MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`; return m(a) === m(b) ? m(a) : `${m(a)} – ${m(b)}`; })();
  const label = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const exportCsv = () => downloadCsv(`payroll-${first.slice(0, 7)}.csv`, [
    ['S.N.', 'Name', 'Code', 'Type', 'Bank', 'Account number', 'Account holder name', 'Salary (CTC)', ...(adjust ? ['Unpaid leave days', 'Working days', 'Amount to pay'] : [])],
    ...rows.map((r, i) => [i + 1, r.e.full_name, r.e.employee_code, r.e.category === 'staff' ? 'Staff' : 'AI Intern', r.e.bank_name, r.e.account_number, r.e.account_holder_name ?? r.e.full_name, r.ctc,
      ...(adjust ? [r.unpaid, `${r.worked}/${monthDays}`, r.net] : [])]),
    [], ['', 'Total', '', '', '', '', '', adjust ? '' : total, ...(adjust ? ['', '', total] : [])],
  ], [5]);

  return (
    <div className="mx-auto max-w-[1300px]">
      <PageHeader title="Payroll" subtitle="Monthly bank transfer sheet: everyone working this month, with their bank details."
        actions={<>
          <Button onClick={() => setReveal(r => !r)}>{reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{reveal ? 'Hide' : 'Show'} account numbers</Button>
          <Button variant="primary" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" />Export for bank</Button>
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1 shadow-xs">
          <IconButton aria-label="Previous month" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></IconButton>
          <div className="min-w-[150px] px-2 text-center"><div className="text-[13.5px] font-semibold text-navy-900">{label}</div><div className="text-[11.5px] text-ink-3">{bsLabel}</div></div>
          <IconButton aria-label="Next month" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></IconButton>
        </div>
        <Tabs value={cat} onChange={setCat} options={[{ value: 'all', label: 'Everyone' }, { value: 'staff', label: 'Staff' }, { value: 'ai_intern', label: 'AI Interns' }]} />
        <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[13px] text-ink-2 shadow-xs">
          <Checkbox checked={adjust} onChange={setAdjust} label="Adjust for unpaid leave and partial months" />Adjust for unpaid leave &amp; partial months
        </label>
      </div>

      {hr.loading ? <Skeleton className="h-96" /> : !rows.length ? <div className="surface"><EmptyState icon={Wallet} title="No one on payroll this month" /></div> : (
        <div className="grid gap-5 2xl:grid-cols-[1fr_300px]">
          <div className="surface overflow-hidden">
            <div className="thin-scroll overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[13.5px]">
                <thead className="border-b border-line bg-[#f8fafc] text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
                  <tr><th className="w-10 py-3 pl-5">#</th><th className="px-3 py-3">Name</th><th className="px-3 py-3">Bank</th><th className="px-3 py-3">Account number</th>
                    {adjust && <th className="px-3 py-3 text-right">Unpaid</th>}<th className="py-3 pr-5 pl-3 text-right">{adjust ? 'To pay' : 'CTC'}</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r, i) => (
                    <tr key={r.e.id} className="hover:bg-[#f8fafc]">
                      <td className="py-2.5 pl-5 text-ink-3 tabular">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <Link href={`/people/${r.e.id}`} className="flex items-center gap-2.5">
                          <Avatar name={r.e.full_name} size={28} />
                          <span className="min-w-0"><span className="block truncate font-medium text-navy-900 hover:underline">{r.e.full_name}</span>
                            <span className="block text-[11.5px] text-ink-3">{r.e.category === 'staff' ? 'Staff' : 'AI Intern'}{r.e.account_holder_name && r.e.account_holder_name.toLowerCase() !== r.e.full_name.toLowerCase() && ` · A/C: ${r.e.account_holder_name}`}</span></span>
                        </Link>
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-2.5 text-ink-2">{r.e.bank_name ?? <span className="text-amber-700">Missing</span>}</td>
                      <td className="px-3 py-2.5">{reveal ? <span className="font-mono text-[13px] tabular">{r.e.account_number ?? <span className="text-amber-700">Missing</span>}</span> : <Secret value={r.e.account_number} />}</td>
                      {adjust && <td className="px-3 py-2.5 text-right tabular">{r.unpaid ? <Tag className="bg-amber-50 text-amber-700">{r.unpaid}d</Tag> : <span className="text-ink-3">—</span>}{r.partial && <Tag className="ml-1 bg-brand-50 text-brand-700" >{r.worked}/{monthDays}</Tag>}</td>}
                      <td className="py-2.5 pr-5 pl-3 text-right font-semibold whitespace-nowrap text-navy-900 tabular">
                        {npr(amount(r))}
                        {adjust && amount(r) !== r.ctc && <div className="text-[11.5px] font-normal text-ink-3 line-through">{npr(r.ctc)}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-line-strong bg-[#f8fafc]">
                  <tr><td /><td className="px-3 py-3 font-semibold text-navy-900">Total · {rows.length} people</td><td /><td />{adjust && <td />}<td className="py-3 pr-5 pl-3 text-right font-display text-[16px] font-bold text-navy-900 tabular">{npr(total)}</td></tr>
                </tfoot>
              </table>
            </div>
          </div>
          <div className="grid content-start gap-5 md:grid-cols-2 2xl:grid-cols-1">
            <Card title="By bank" icon={Landmark} bodyClass="p-0">
              <ul className="divide-y divide-line">
                {byBank.map(([bank, v]) => (
                  <li key={bank} className="flex items-center justify-between gap-3 px-5 py-2.5 text-[13px]">
                    <span className="min-w-0"><span className="block truncate font-medium text-ink">{bank}</span><span className="text-[12px] text-ink-3">{v.n} transfer{v.n > 1 ? 's' : ''}</span></span>
                    <span className="font-semibold text-navy-900 tabular">{npr(v.sum, true)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            {missingAcct.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
                <b>{missingAcct.length} missing bank details:</b> {missingAcct.map(r => r.e.full_name).join(', ')}.
              </div>
            )}
            <div className={cn('flex gap-2.5 rounded-2xl border border-line bg-white p-4 text-[12.5px] leading-relaxed text-ink-3')}>
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{adjust
                ? <>Estimate: CTC × (working days − unpaid leave days) ÷ {monthDays} working days this month. Taxes, CIT and SSF are not deducted — check before paying.</>
                : <>Amounts are the monthly CTC from each profile. Turn on <b>Adjust</b> to estimate unpaid leave and joiners / leavers mid-month.</>}
                {' '}Exports keep account numbers as text, so leading zeros stay.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** groups 'Global IME Bank' and 'Global IME Bank Ltd.' together */
function bankKey(b?: string | null) {
  return b ? b.replace(/[\s.]+(ltd|limited)\.?$/i, '').trim().replace(/\bnic asia bank\b/i, 'NIC Asia Bank') : 'No bank';
}
