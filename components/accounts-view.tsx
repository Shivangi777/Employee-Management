'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Copy, KeyRound, Link2, MoreHorizontal, Plus, RefreshCw, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Avatar, Badge, Button, EmptyState, IconButton, Menu, Modal, Skeleton } from './ui';
import { Picker } from './pickers';
import { PageHeader, SearchInput, TextField } from './bits';
import { createLogin, deleteLogin, resetPassword, updateLogin } from '@/app/(app)/(admin)/accounts/actions';
import { cn, fmtDate } from '@/lib/utils';
import type { PortalUser } from '@/lib/types';

function genPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%^*-_=+';
  const arr = new Uint32Array(16);
  crypto.getRandomValues(arr);
  let p = Array.from(arr, n => chars[n % chars.length]).join('');
  if (!/\d/.test(p)) p = p.slice(0, -1) + '7';
  if (!/[a-z]/.test(p)) p = 'k' + p.slice(1);
  return p;
}
const suggest = (name: string) => name.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';

export function AccountsView({ canManage, domain }: { canManage: boolean; domain: string }) {
  const hr = useHr();
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState<string | null | undefined>(undefined);
  const [resetFor, setResetFor] = useState<PortalUser | null>(null);
  const [linkFor, setLinkFor] = useState<PortalUser | null>(null);
  const [, start] = useTransition();

  useEffect(() => { const n = params.get('new'); if (n && canManage) { setCreating(n); router.replace('/accounts', { scroll: false }); } }, [params, canManage, router]);

  const refresh = () => start(() => { hr.reload(['users']); });
  const run = async (p: Promise<{ ok: boolean; error?: string }>, msg: string) => {
    const r = await p;
    if (r.ok) { toast.success(msg); refresh(); } else toast.error(r.error);
    return r.ok;
  };

  const users = hr.db.users.filter(u => !q || `${u.username} ${u.display_name} ${hr.emp(u.employee_id)?.full_name ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const without = hr.db.employees.filter(e => e.status !== 'former' && !hr.userFor(e.id));

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Logins" subtitle={<>People sign in with their username (it becomes <span className="font-mono">username@{domain}</span> behind the scenes). Nobody can sign up on their own.</>}
        actions={<Button variant="primary" disabled={!canManage} onClick={() => setCreating(null)}><Plus className="h-4 w-4" />New login</Button>} />

      {!canManage && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[13.5px] leading-relaxed text-amber-900">
          <b>Read-only for now.</b> To create logins and reset passwords from here, add <span className="font-mono">SUPABASE_SECRET_KEY</span> (Supabase → Project Settings → API keys → secret key) to the server’s environment variables and redeploy.
          It stays on the server and is never sent to the browser.
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search logins…" className="w-full sm:w-72" />
        {without.length > 0 && <span className="text-[13px] text-ink-3">{without.length} current {without.length === 1 ? 'person has' : 'people have'} no login yet.</span>}
      </div>

      {hr.loading ? <Skeleton className="h-64" /> : !users.length ? <div className="surface"><EmptyState icon={KeyRound} title="No logins found" /></div> : (
        <div className="surface overflow-hidden">
          <ul className="divide-y divide-line">
            {users.map(u => {
              const e = hr.emp(u.employee_id), self = u.id === hr.me.id;
              return (
                <li key={u.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5', !u.active && 'bg-[#fafbfd]')}>
                  <Avatar name={e?.full_name ?? u.display_name} size={36} className={cn(!u.active && 'opacity-50')} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13.5px] font-semibold text-navy-900">{u.username}</span>
                      {u.role === 'admin' ? <Badge className="bg-navy-900/5 text-navy-800 ring-navy-800/15"><ShieldCheck className="h-3 w-3" />Admin</Badge> : <Badge className="bg-[#eef2f6] text-ink-2 ring-transparent">Employee</Badge>}
                      {!u.active && <Badge className="bg-red-50 text-red-700 ring-red-600/15">Disabled</Badge>}
                      {self && <span className="text-[12px] text-ink-3">(you)</span>}
                    </div>
                    <div className="mt-0.5 truncate text-[12.5px] text-ink-3">
                      {e ? <>Linked to <Link href={`/people/${e.id}`} className="font-medium text-ink-2 hover:underline">{e.full_name}</Link></> : u.role === 'employee' ? <span className="text-amber-700">Not linked to a staff record</span> : u.display_name}
                      {' · '}created {fmtDate(u.created_at)}
                    </div>
                  </div>
                  <Menu width={230} trigger={open => <IconButton onClick={open} disabled={!canManage} aria-label={`Options for ${u.username}`}><MoreHorizontal className="h-4 w-4" /></IconButton>} items={[
                    { label: 'Reset password', icon: RefreshCw, onClick: () => setResetFor(u) },
                    { label: e ? 'Change linked person' : 'Link to a staff record', icon: Link2, onClick: () => setLinkFor(u) },
                    { label: u.role === 'admin' ? 'Make employee' : 'Make admin', icon: ShieldCheck, disabled: self, onClick: async () => {
                      if (u.role === 'employee' && !(await hr.confirm({ title: `Make ${u.username} an admin?`, body: 'Admins can see and edit everyone’s salary, bank and ID details, approve leave and manage logins.', confirm: 'Make admin' }))) return;
                      run(updateLogin(u.id, { role: u.role === 'admin' ? 'employee' : 'admin' }), 'Role updated');
                    } },
                    { label: u.active ? 'Disable login' : 'Enable login', icon: u.active ? UserX : UserCheck, disabled: self, onClick: () => run(updateLogin(u.id, { active: !u.active }), u.active ? 'Login disabled' : 'Login enabled') },
                    { divider: true, label: '' },
                    { label: 'Delete login', icon: Trash2, danger: true, disabled: self, onClick: async () => {
                      if (await hr.confirm({ title: `Delete login “${u.username}”?`, body: 'They won’t be able to sign in. Their staff record and leave history are kept.', danger: true, confirm: 'Delete login' })) run(deleteLogin(u.id), 'Login deleted');
                    } },
                  ]} />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {creating !== undefined && <CreateLogin preselect={creating} domain={domain} onClose={() => setCreating(undefined)} onDone={refresh} />}
      {resetFor && <ResetPassword u={resetFor} onClose={() => setResetFor(null)} />}
      {linkFor && <LinkPerson u={linkFor} onClose={() => setLinkFor(null)} onDone={refresh} />}
    </div>
  );
}

function PasswordField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <span className="label">Password</span>
      <div className="flex gap-2">
        <input value={value} onChange={e => onChange(e.target.value)} className="input font-mono" aria-label="Password" maxLength={72} autoComplete="new-password" />
        <IconButton className="h-10 w-10 border border-line-strong" title="Generate a new one" aria-label="Generate password" onClick={() => onChange(genPassword())}><RefreshCw className="h-4 w-4" /></IconButton>
        <IconButton className="h-10 w-10 border border-line-strong" title="Copy" aria-label="Copy password" onClick={async () => { try { await navigator.clipboard.writeText(value); toast.success('Password copied'); } catch { toast.error('Couldn’t copy'); } }}><Copy className="h-4 w-4" /></IconButton>
      </div>
      <p className="mt-1 text-[12px] text-ink-3">At least 10 characters with letters and numbers. Share it privately — they can change it under My profile.</p>
    </div>
  );
}

function CreateLogin({ preselect, domain, onClose, onDone }: { preselect: string | null; domain: string; onClose: () => void; onDone: () => void }) {
  const hr = useHr();
  const pre = preselect ? hr.emp(preselect) : undefined;
  const [emp, setEmp] = useState<string | null>(pre?.id ?? null);
  const [role, setRole] = useState<'admin' | 'employee'>('employee');
  const [username, setUsername] = useState(pre ? suggest(pre.full_name) : '');
  const [password, setPassword] = useState(genPassword);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ username: string; password: string } | null>(null);
  const candidates = hr.db.employees.filter(e => !hr.userFor(e.id) && e.status !== 'former');
  const person = hr.emp(emp);

  const save = async () => {
    if (role === 'employee' && !emp) return toast.error('Choose the person this login belongs to');
    setSaving(true);
    const r = await createLogin({ username, password, role, employeeId: emp, displayName: person?.full_name ?? username });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    onDone();
    setDone({ username: username.trim().toLowerCase(), password });
  };

  if (done) return (
    <Modal title="Login created" subtitle="Copy these now — the password isn’t shown again." onClose={onClose} width={440} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="space-y-2 rounded-xl bg-canvas p-4 font-mono text-[14px]">
        <div><span className="text-ink-3">Username: </span><b>{done.username}</b></div>
        <div><span className="text-ink-3">Password: </span><b>{done.password}</b></div>
      </div>
      <Button className="mt-3 w-full" onClick={async () => { try { await navigator.clipboard.writeText(`Staff Portal login\nUsername: ${done.username}\nPassword: ${done.password}`); toast.success('Copied'); } catch { toast.error('Couldn’t copy'); } }}><Copy className="h-4 w-4" />Copy both</Button>
    </Modal>
  );

  return (
    <Modal title="New login" onClose={onClose} width={500} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Creating…' : 'Create login'}</Button></>}>
      <div className="space-y-4">
        <div>
          <span className="label">Access</span>
          <div className="grid grid-cols-2 gap-2">
            {(['employee', 'admin'] as const).map(r => (
              <button key={r} type="button" onClick={() => setRole(r)} className={cn('rounded-xl border px-3 py-2.5 text-left', role === r ? 'border-brand-400 bg-brand-50/60 ring-4 ring-brand-100' : 'border-line-strong hover:bg-hover')}>
                <div className="text-[13px] font-semibold text-ink">{r === 'admin' ? 'Admin' : 'Employee'}</div>
                <div className="text-[11.5px] text-ink-3">{r === 'admin' ? 'Sees and edits everything' : 'Own profile + apply leave'}</div>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Person {role === 'admin' && <span className="font-normal normal-case">(optional for admins)</span>}</span>
          <Picker value={emp} onChange={v => { setEmp(v); const e = hr.emp(v); if (e && !username) setUsername(suggest(e.full_name)); }} placeholder={candidates.length ? 'Choose who this login is for' : 'Everyone already has a login'} searchable width="anchor" clearable
            options={candidates.map(e => ({ value: e.id, label: e.full_name, icon: <Avatar name={e.full_name} size={18} />, hint: e.category === 'staff' ? 'Staff' : 'Intern' }))} />
        </div>
        <TextField label="Username" value={username} onChange={v => setUsername(v.toLowerCase().replace(/\s/g, ''))} mono maxLength={40}
          hint={<>They type this to sign in. Stored as <span className="font-mono">{username || 'username'}@{domain}</span></>} />
        <PasswordField value={password} onChange={setPassword} />
      </div>
    </Modal>
  );
}

function ResetPassword({ u, onClose }: { u: PortalUser; onClose: () => void }) {
  const [password, setPassword] = useState(genPassword);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const r = await resetPassword(u.id, password);
    setSaving(false);
    if (r.ok) { toast.success(`Password reset for ${u.username}`); onClose(); } else toast.error(r.error);
  };
  return (
    <Modal title={`Reset password for ${u.username}`} subtitle="Copy it before saving, then share it privately." onClose={onClose} width={460}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving}>Set password</Button></>}>
      <PasswordField value={password} onChange={setPassword} />
    </Modal>
  );
}

function LinkPerson({ u, onClose, onDone }: { u: PortalUser; onClose: () => void; onDone: () => void }) {
  const hr = useHr();
  const [emp, setEmp] = useState<string | null>(u.employee_id);
  const save = async () => {
    const e = hr.emp(emp);
    const r = await updateLogin(u.id, { employeeId: emp, ...(e ? { displayName: e.full_name } : {}) });
    if (r.ok) { toast.success('Updated'); onDone(); onClose(); } else toast.error(r.error);
  };
  return (
    <Modal title={`Link ${u.username} to a staff record`} subtitle="An employee login shows this person’s profile and leave." onClose={onClose} width={460}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <Picker value={emp} onChange={setEmp} placeholder="No one" clearable searchable width="anchor"
        options={hr.db.employees.filter(e => !hr.userFor(e.id) || e.id === u.employee_id).map(e => ({ value: e.id, label: e.full_name, icon: <Avatar name={e.full_name} size={18} /> }))} />
    </Modal>
  );
}
