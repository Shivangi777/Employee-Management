'use client';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Avatar, Button, Checkbox, Modal } from './ui';
import { DatePicker, Picker } from './pickers';
import { adToBs, businessDays, cn, fmtBs, overlaps, todayStr } from '@/lib/utils';

export function ApplyLeave({ employeeId, onClose }: { employeeId?: string; onClose: () => void }) {
  const hr = useHr();
  const types = hr.db.leaveTypes.filter(t => t.active);
  const [emp, setEmp] = useState<string | null>(employeeId ?? (hr.isAdmin ? null : hr.me.employee_id));
  const [type, setType] = useState<string | null>(types[0]?.id ?? null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [half, setHalf] = useState(false);
  const [reason, setReason] = useState('');
  const [approve, setApprove] = useState(hr.isAdmin);
  const [saving, setSaving] = useState(false);

  const endDate = half ? start : end ?? start;
  const days = start && endDate ? businessDays(start, endDate, half, hr.holidaySet) : 0;
  const bal = emp && type ? hr.balances(emp, start ? Number(start.slice(0, 4)) : undefined).find(b => b.type.id === type) : undefined;
  const clash = useMemo(() => emp && start && endDate
    ? hr.db.leaves.find(l => l.employee_id === emp && ['pending', 'approved'].includes(l.status) && overlaps(l.start_date, l.end_date, start, endDate))
    : undefined, [emp, start, endDate, hr.db.leaves]);
  const holidaysIn = start && endDate ? hr.db.holidays.filter(h => h.date >= start && h.date <= endDate) : [];
  const over = bal?.left != null && days > bal.left;

  const submit = async () => {
    if (!emp) return toast.error('Choose a person');
    if (!type) return toast.error('Choose a leave type');
    if (!start) return toast.error('Pick the first day');
    if (!reason.trim()) return toast.error('Add a short reason');
    if (!days) return toast.error('Those days are weekends or holidays');
    setSaving(true);
    const r = await hr.applyLeave({ employee_id: emp, leave_type_id: type, start_date: start, end_date: endDate!, half_day: half, reason: reason.trim(), ...(hr.isAdmin && approve ? { status: 'approved' as const } : {}) });
    setSaving(false);
    if (r.ok) { toast.success(hr.isAdmin && approve ? 'Leave added' : 'Leave request sent — you’ll be notified when it’s reviewed'); onClose(); }
  };

  return (
    <Modal title={hr.isAdmin ? 'Add leave' : 'Apply for leave'} subtitle={hr.isAdmin ? 'Record leave for anyone on the team.' : 'Your request goes to the admin for approval.'} onClose={onClose} width={520}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={saving || !!clash}>{saving ? 'Sending…' : hr.isAdmin ? 'Save leave' : 'Send request'}</Button></>}>
      <div className="space-y-4">
        {hr.isAdmin && (
          <div>
            <span className="label">Person</span>
            <Picker value={emp} onChange={setEmp} placeholder="Choose a person" searchable width="anchor"
              options={hr.db.employees.filter(e => e.status !== 'former').map(e => ({ value: e.id, label: e.full_name, icon: <Avatar name={e.full_name} size={18} />, hint: e.category === 'staff' ? 'Staff' : 'Intern' }))} />
          </div>
        )}
        <div>
          <span className="label">Leave type</span>
          <div className="grid grid-cols-2 gap-2">
            {types.map(t => {
              const b = emp ? hr.balances(emp).find(x => x.type.id === t.id) : undefined;
              return (
                <button key={t.id} type="button" onClick={() => setType(t.id)}
                  className={cn('flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition', type === t.id ? 'border-brand-400 bg-brand-50/60 ring-4 ring-brand-100' : 'border-line-strong hover:bg-hover')}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{t.name}</span>
                    <span className="block text-[11.5px] text-ink-3">{b?.left != null ? `${b.left} of ${t.annual_allowance} left` : t.paid ? 'No fixed limit' : 'Unpaid'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="label">{half ? 'Day' : 'From'}</span>
            <DatePicker value={start} onChange={d => { setStart(d); if (d && end && end < d) setEnd(d); }} min={hr.isAdmin ? null : todayStr()} showBs={false} />
          </div>
          {!half && (
            <div>
              <span className="label">To</span>
              <DatePicker value={end ?? start} onChange={setEnd} min={start ?? (hr.isAdmin ? null : todayStr())} placeholder="Same day" showBs={false} />
            </div>
          )}
        </div>
        <label className={cn('flex items-center gap-2 text-[13px] text-ink-2', start && end && end !== start && 'opacity-40')}>
          <Checkbox checked={half} onChange={v => { setHalf(v); if (v) setEnd(start); }} label="Half day" /> Half day
        </label>

        {start && (
          <div className={cn('rounded-xl border px-4 py-3 text-[13px]', clash ? 'border-red-200 bg-red-50 text-red-700' : over ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-line bg-canvas text-ink-2')}>
            {clash ? <>This overlaps another {clash.status} request ({clash.start_date === clash.end_date ? clash.start_date : `${clash.start_date} → ${clash.end_date}`}).</> : (
              <>
                <b className="text-ink">{days} working day{days === 1 ? '' : 's'}</b>
                <span className="text-ink-3"> · {fmtBs(adToBs(start))}{endDate !== start ? ` → ${fmtBs(adToBs(endDate))}` : ''} BS</span>
                {holidaysIn.length > 0 && <div className="mt-1 text-[12px] text-ink-3">Not counted: {holidaysIn.map(h => h.name).join(', ')}</div>}
                {over && <div className="mt-1 text-[12px]">This is more than the {bal!.left} day(s) left this year — it can still be sent.</div>}
                <div className="mt-1 text-[12px] text-ink-3">Saturdays, Sundays and public holidays aren’t counted.</div>
              </>
            )}
          </div>
        )}

        <div>
          <label htmlFor="leave-reason" className="label">Reason</label>
          <textarea id="leave-reason" value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={1000} className="input resize-none" placeholder="e.g. Family function in Pokhara" />
        </div>
        {hr.isAdmin && (
          <label className="flex items-center gap-2 text-[13px] text-ink-2"><Checkbox checked={approve} onChange={setApprove} label="Approve now" /> Mark as approved right away</label>
        )}
      </div>
    </Modal>
  );
}
