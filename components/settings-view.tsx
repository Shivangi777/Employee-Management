'use client';
import { useState } from 'react';
import { CalendarOff, MoreHorizontal, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Button, Checkbox, IconButton, Menu, Modal } from './ui';
import { Card, PageHeader, TextField } from './bits';
import { IDLE_MINUTES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { LeaveType } from '@/lib/types';

const COLORS = ['#1593b8', '#0f3a5f', '#e8483a', '#16a34a', '#eab308', '#7c5cff', '#ec4899', '#f97316', '#8592a3'];

export function SettingsView() {
  const hr = useHr();
  const [edit, setEdit] = useState<LeaveType | 'new' | null>(null);
  return (
    <div className="mx-auto max-w-[860px] space-y-5">
      <PageHeader title="Settings" />
      <Card title="Leave types" icon={CalendarOff} bodyClass="p-0" action={<Button size="sm" onClick={() => setEdit('new')}><Plus className="h-3.5 w-3.5" />Add type</Button>}>
        <ul className="divide-y divide-line">
          {hr.db.leaveTypes.map(t => (
            <li key={t.id} className={cn('group flex items-center gap-3 px-5 py-3', !t.active && 'opacity-50')}>
              <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold text-navy-900">{t.name}{!t.active && <span className="ml-2 text-[12px] font-normal text-ink-3">(turned off)</span>}</div>
                <div className="text-[12.5px] text-ink-3">{t.annual_allowance != null ? `${t.annual_allowance} days a year` : 'No yearly limit'} · {t.paid ? 'Paid' : 'Unpaid (counted in payroll adjustments)'}</div>
              </div>
              <Menu trigger={open => <IconButton onClick={open} aria-label="Leave type options" className="opacity-60 group-hover:opacity-100"><MoreHorizontal className="h-4 w-4" /></IconButton>} items={[
                { label: 'Edit', icon: Pencil, onClick: () => setEdit(t) },
                { label: t.active ? 'Turn off' : 'Turn on', onClick: () => hr.leaveTypes.save({ active: !t.active }, t.id) },
                { label: 'Delete', icon: Trash2, danger: true, onClick: async () => { if (await hr.confirm({ title: `Delete “${t.name}”?`, body: 'Only possible if no leave request uses it. Otherwise turn it off.', danger: true, confirm: 'Delete' })) hr.leaveTypes.remove(t.id); } },
              ]} />
            </li>
          ))}
        </ul>
      </Card>
      <Card title="How the portal works" icon={ShieldCheck}>
        <ul className="space-y-2.5 text-[13.5px] leading-relaxed text-ink-2">
          <li><b className="text-ink">Working week:</b> Monday – Friday. Saturdays, Sundays and public holidays aren’t counted as leave days.</li>
          <li><b className="text-ink">Leave balance:</b> resets every calendar year (January). Approved days count as used; pending days are shown separately.</li>
          <li><b className="text-ink">Who sees what:</b> employees see only their own profile, their own leave, holidays and notices. Only admins see salaries, other people’s details and the activity log.</li>
          <li><b className="text-ink">Security:</b> everyone is signed out after {IDLE_MINUTES} minutes of inactivity. Every change to a staff record, leave or login is recorded in Activity (the actual bank and ID numbers are never copied there).</li>
        </ul>
      </Card>
      {edit && <TypeForm t={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function TypeForm({ t, onClose }: { t?: LeaveType; onClose: () => void }) {
  const hr = useHr();
  const [name, setName] = useState(t?.name ?? '');
  const [allow, setAllow] = useState(t?.annual_allowance != null ? String(t.annual_allowance) : '');
  const [paid, setPaid] = useState(t?.paid ?? true);
  const [color, setColor] = useState(t?.color ?? COLORS[0]);
  const save = async () => {
    if (!name.trim()) return toast.error('Add a name');
    if (allow && (isNaN(Number(allow)) || Number(allow) < 0)) return toast.error('Days per year must be a number');
    const r = await hr.leaveTypes.save({ name: name.trim(), annual_allowance: allow ? Number(allow) : null, paid, color, ...(t ? {} : { position: hr.db.leaveTypes.length + 1 }) }, t?.id);
    if (r.ok) onClose();
  };
  return (
    <Modal title={t ? 'Edit leave type' : 'Add leave type'} onClose={onClose} width={440} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Maternity leave" autoFocus />
        <TextField label="Days per year" value={allow} onChange={setAllow} inputMode="decimal" hint="Leave empty for no limit" />
        <div><span className="label">Colour</span>
          <div className="flex flex-wrap gap-2">{COLORS.map(c => <button key={c} type="button" aria-label={c} onClick={() => setColor(c)} className={cn('h-8 w-8 rounded-full ring-offset-2 transition', color === c && 'ring-2 ring-navy-800')} style={{ background: c }} />)}</div></div>
        <label className="flex items-center gap-2 text-[13px] text-ink-2"><Checkbox checked={paid} onChange={setPaid} label="Paid" />Paid leave</label>
      </div>
    </Modal>
  );
}
