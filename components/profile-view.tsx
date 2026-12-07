'use client';
import { useState } from 'react';
import { KeyRound, Pencil, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Button, Modal } from './ui';
import { DatePicker, Picker } from './pickers';
import { Card, TextField } from './bits';
import { HistoryCard, LeaveSummary, PersonHeader, PersonInfo } from './employee-detail';
import { changePassword } from '@/app/(app)/profile/actions';
import { RELATIONS } from '@/lib/constants';
import { cn } from '@/lib/utils';

export function ProfileView() {
  const hr = useHr();
  const [editing, setEditing] = useState(false);
  const [pw, setPw] = useState(false);
  const me = hr.myEmployee;
  return (
    <div className="mx-auto max-w-[1200px]">
      {me ? (
        <>
          <PersonHeader e={me} actions={<>
            <Button onClick={() => setPw(true)}><KeyRound className="h-4 w-4" />Change password</Button>
            <Button variant="primary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />Update contact</Button>
          </>} />
          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              <PersonInfo e={me} />
              <HistoryCard e={me} />
            </div>
            <div className="space-y-5">
              <LeaveSummary employeeId={me.id} />
              <Card title="Something wrong?" icon={ShieldCheck}>
                <p className="text-[13px] leading-relaxed text-ink-2">You can update your phone, email, guardian, address and date of birth yourself. For bank, PAN, citizenship or salary changes, please tell the admin.</p>
              </Card>
            </div>
          </div>
        </>
      ) : (
        <Card title={hr.me.display_name} icon={ShieldCheck} className="mx-auto max-w-lg">
          <p className="text-[13.5px] text-ink-2">Signed in as <span className="font-mono font-semibold">{hr.me.username}</span> · {hr.isAdmin ? 'Administrator' : 'Employee'}</p>
          {!hr.isAdmin && <p className="mt-2 text-[13px] text-amber-700">This login isn’t linked to a staff record yet — ask the admin to link it.</p>}
          <Button className="mt-4" onClick={() => setPw(true)}><KeyRound className="h-4 w-4" />Change password</Button>
        </Card>
      )}
      {editing && me && <ContactForm onClose={() => setEditing(false)} />}
      {pw && <PasswordForm onClose={() => setPw(false)} />}
    </div>
  );
}

function ContactForm({ onClose }: { onClose: () => void }) {
  const hr = useHr();
  const me = hr.myEmployee!;
  const [v, setV] = useState({ phone: me.phone ?? '', email: me.email ?? '', guardian_phone: me.guardian_phone ?? '', guardian_relation: me.guardian_relation ?? '', address: me.address ?? '', date_of_birth: me.date_of_birth ?? '' });
  const set = (k: keyof typeof v) => (x: string | null) => setV(p => ({ ...p, [k]: x ?? '' }));
  const save = async () => {
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return toast.error('Check the email address');
    if ((await hr.updateMyContact(v)).ok) { toast.success('Your details were updated'); onClose(); }
  };
  return (
    <Modal title="Update my contact details" onClose={onClose} width={560} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Contact number" value={v.phone} onChange={set('phone')} inputMode="tel" maxLength={30} />
        <TextField label="Email" value={v.email} onChange={set('email')} type="email" maxLength={120} />
        <TextField label="Guardian’s contact" value={v.guardian_phone} onChange={set('guardian_phone')} inputMode="tel" maxLength={30} />
        <div><span className="label">Relation</span>
          <Picker value={v.guardian_relation || null} onChange={set('guardian_relation')} placeholder="Choose" searchable clearable
            options={[...new Set([...RELATIONS, ...(v.guardian_relation ? [v.guardian_relation] : [])])].map(r => ({ value: r, label: r }))} onCreate={q => set('guardian_relation')(q.slice(0, 40))} /></div>
        <div><span className="label">Date of birth</span><DatePicker value={v.date_of_birth || null} onChange={set('date_of_birth')} quick={false} placeholder="Not set" /></div>
        <TextField label="Address" value={v.address} onChange={set('address')} maxLength={300} />
      </div>
    </Modal>
  );
}

function PasswordForm({ onClose }: { onClose: () => void }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [saving, setSaving] = useState(false);
  const strong = next.length >= 10 && /[a-z]/i.test(next) && /\d/.test(next);
  const save = async () => {
    if (next !== again) return toast.error('The new passwords don’t match');
    setSaving(true);
    const r = await changePassword(cur, next);
    setSaving(false);
    if (r.ok) { toast.success('Password changed'); onClose(); } else toast.error(r.error);
  };
  return (
    <Modal title="Change password" onClose={onClose} width={440} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving || !cur || !strong || next !== again}>{saving ? 'Saving…' : 'Change password'}</Button></>}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
        <input type="text" autoComplete="username" className="hidden" readOnly />
        <TextField label="Current password" value={cur} onChange={setCur} type="password" autoFocus />
        <TextField label="New password" value={next} onChange={setNext} type="password" maxLength={72}
          hint={<span className={cn(next && (strong ? 'text-emerald-700' : 'text-amber-700'))}>{next ? (strong ? 'Strong enough' : 'At least 10 characters, with letters and numbers') : 'At least 10 characters, with letters and numbers'}</span>} />
        <TextField label="New password again" value={again} onChange={setAgain} type="password" maxLength={72} error={again && again !== next ? 'Doesn’t match' : null} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
