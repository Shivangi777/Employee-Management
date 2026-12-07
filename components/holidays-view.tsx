'use client';
import { useState } from 'react';
import { CalendarDays, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Button, EmptyState, IconButton, Menu, Modal, Skeleton } from './ui';
import { DatePicker } from './pickers';
import { PageHeader, Tabs, TextField } from './bits';
import { adToBs, cn, fmtBs, parseDate, todayStr } from '@/lib/utils';
import type { Holiday } from '@/lib/types';

export function HolidaysView() {
  const hr = useHr();
  const now = new Date().getFullYear();
  const years = [...new Set([String(now), String(now + 1), ...hr.db.holidays.map(h => h.date.slice(0, 4))])].sort();
  const [year, setYear] = useState(String(now));
  const [edit, setEdit] = useState<Holiday | 'new' | 'bulk' | null>(null);
  const list = hr.db.holidays.filter(h => h.date.startsWith(year));
  const today = todayStr();
  const weekdays = list.filter(h => { const d = parseDate(h.date).getDay(); return d !== 0 && d !== 6; }).length;

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Public holidays" subtitle={`${list.length} in ${year} · ${weekdays} fall on working days and aren’t counted as leave.`}
        actions={hr.isAdmin && <><Button onClick={() => setEdit('bulk')}>Add several</Button><Button variant="primary" onClick={() => setEdit('new')}><Plus className="h-4 w-4" />Add holiday</Button></>} />
      <Tabs className="mb-4" value={year} onChange={setYear} options={years.map(y => ({ value: y, label: y, count: hr.db.holidays.filter(h => h.date.startsWith(y)).length }))} />
      {hr.loading ? <Skeleton className="h-64" /> : !list.length ? (
        <div className="surface"><EmptyState icon={CalendarDays} title={`No holidays for ${year} yet`} body={hr.isAdmin ? 'Add Dashain, Tihar and the other public holidays so leave days are counted correctly.' : 'The admin hasn’t added them yet.'}
          action={hr.isAdmin && <Button variant="primary" onClick={() => setEdit('bulk')}><Plus className="h-4 w-4" />Add holidays</Button>} /></div>
      ) : (
        <ul className="surface divide-y divide-line overflow-hidden">
          {list.map(h => {
            const d = parseDate(h.date), past = h.date < today, weekend = d.getDay() === 0 || d.getDay() === 6;
            return (
              <li key={h.id} className={cn('group flex items-center gap-4 px-5 py-3', past && 'opacity-55')}>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-rose-50 text-center leading-none text-rose-700">
                  <span><span className="block text-[10.5px] font-semibold uppercase">{d.toLocaleDateString('en-US', { month: 'short' })}</span><span className="block font-display text-[18px] font-bold">{d.getDate()}</span></span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold text-navy-900">{h.name}</div>
                  <div className="text-[12.5px] text-ink-3">{d.toLocaleDateString('en-US', { weekday: 'long' })} · {fmtBs(adToBs(h.date))} BS{weekend && ' · weekend'}</div>
                </div>
                {hr.isAdmin && (
                  <Menu trigger={open => <IconButton onClick={open} aria-label="Holiday options" className="opacity-60 group-hover:opacity-100"><MoreHorizontal className="h-4 w-4" /></IconButton>} items={[
                    { label: 'Edit', icon: Pencil, onClick: () => setEdit(h) },
                    { label: 'Delete', icon: Trash2, danger: true, onClick: async () => { if (await hr.confirm({ title: `Delete “${h.name}”?`, danger: true, confirm: 'Delete' })) hr.holidays.remove(h.id); } },
                  ]} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {edit === 'bulk' ? <BulkHolidays onClose={() => setEdit(null)} /> : edit && <HolidayForm h={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function HolidayForm({ h, onClose }: { h?: Holiday; onClose: () => void }) {
  const hr = useHr();
  const [date, setDate] = useState<string | null>(h?.date ?? null);
  const [name, setName] = useState(h?.name ?? '');
  const save = async () => {
    if (!date || !name.trim()) return toast.error('Add a date and a name');
    if ((await hr.holidays.save({ date, name: name.trim() }, h?.id)).ok) onClose();
  };
  return (
    <Modal title={h ? 'Edit holiday' : 'Add holiday'} onClose={onClose} width={420} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        <div><span className="label">Date</span><DatePicker value={date} onChange={setDate} quick={false} /></div>
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Vijaya Dashami" maxLength={120} />
      </div>
    </Modal>
  );
}

function BulkHolidays({ onClose }: { onClose: () => void }) {
  const hr = useHr();
  const [text, setText] = useState('');
  const parsed = text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = /^(\d{4}-\d{2}-\d{2})\s*[,\t;-]\s*(.+)$/.exec(l);
    return m ? { date: m[1], name: m[2].trim().slice(0, 120) } : null;
  });
  const good = parsed.filter((p): p is { date: string; name: string } => !!p && !isNaN(parseDate(p.date).getTime()));
  const save = async () => {
    let ok = 0;
    for (const p of good) if ((await hr.holidays.save(p)).ok) ok++;
    toast.success(`Added ${ok} holiday${ok === 1 ? '' : 's'}`);
    onClose();
  };
  return (
    <Modal title="Add several holidays" subtitle="One per line: date (YYYY-MM-DD), then the name." onClose={onClose} width={520}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={!good.length}>Add {good.length || ''}</Button></>}>
      <textarea autoFocus value={text} onChange={e => setText(e.target.value)} rows={8} aria-label="Holidays" className="input resize-y font-mono text-[13px]"
        placeholder={'2026-10-21, Ghatasthapana\n2026-10-28, Fulpati\n2026-11-08, Laxmi Puja'} />
      {parsed.length > good.length && <p className="mt-2 text-[12px] text-amber-700">{parsed.length - good.length} line(s) couldn’t be read and will be skipped.</p>}
    </Modal>
  );
}
