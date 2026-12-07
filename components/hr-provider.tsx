'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import { Button, Modal } from './ui';
import type { AuditRow, Employee, History, Holiday, LeaveRequest, LeaveType, Notice, Notification, PortalUser } from '@/lib/types';
import { parseDate } from '@/lib/utils';

interface DB {
  employees: Employee[];
  history: History[];
  users: PortalUser[];
  leaveTypes: LeaveType[];
  leaves: LeaveRequest[];
  holidays: Holiday[];
  notices: Notice[];
  notifications: Notification[];
}
const EMPTY: DB = { employees: [], history: [], users: [], leaveTypes: [], leaves: [], holidays: [], notices: [], notifications: [] };

type ConfirmOpts = { title: string; body?: React.ReactNode; confirm?: string; danger?: boolean };
type Result<T = void> = Promise<{ ok: true; data: T } | { ok: false; error: string }>;

function useHrValue(me: PortalUser) {
  const sb = getSupabase();
  const isAdmin = me.role === 'admin';
  const [db, setDb] = useState<DB>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const seenNotifs = useRef<Set<string> | null>(null);

  const fail = (e: { message?: string } | null | undefined, fallback = 'Something went wrong') => {
    const msg = e?.message?.replace(/^.*?ERROR:\s*/, '') || fallback;
    toast.error(msg);
    return { ok: false as const, error: msg };
  };

  const load = useCallback(async (only?: (keyof DB)[]) => {
    const want = (k: keyof DB) => !only || only.includes(k);
    const q = {
      employees: () => sb.from('employees').select('*').order('full_name'),
      history: () => sb.from('employment_history').select('*').order('start_date', { ascending: false }),
      users: () => sb.from('portal_users').select('id, username, display_name, role, employee_id, active, created_at').order('username'),
      leaveTypes: () => sb.from('leave_types').select('*').order('position'),
      leaves: () => sb.from('leave_requests').select('*').order('start_date', { ascending: false }).limit(2000),
      holidays: () => sb.from('holidays').select('*').order('date'),
      notices: () => sb.from('notices').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(100),
      notifications: () => sb.from('portal_notifications').select('*').eq('recipient_id', me.id).order('created_at', { ascending: false }).limit(60),
    } as const;
    const keys = (Object.keys(q) as (keyof DB)[]).filter(want);
    const res = await Promise.all(keys.map(k => q[k]()));
    const firstErr = res.find(r => r.error)?.error;
    if (firstErr) { if (!only) setError(firstErr.message); else toast.error(firstErr.message); return; }
    setDb(prev => {
      const next = { ...prev };
      keys.forEach((k, i) => { (next as Record<string, unknown>)[k] = res[i].data ?? []; });
      return next;
    });
    setError(null);
    setLoading(false);
  }, [sb, me.id]);

  useEffect(() => { load(); }, [load]);

  // toast new notifications that arrive live
  useEffect(() => {
    if (loading) return;
    const ids = new Set(db.notifications.map(n => n.id));
    if (seenNotifs.current) {
      db.notifications.filter(n => !seenNotifs.current!.has(n.id) && !n.read_at).slice(0, 3).forEach(n => toast(n.title, { description: n.body ?? undefined }));
    }
    seenNotifs.current = ids;
  }, [db.notifications, loading]);

  // realtime: leave, notices and my notifications refresh live
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const pending = new Set<keyof DB>();
    const queue = (k: keyof DB) => { pending.add(k); if (t) clearTimeout(t); t = setTimeout(() => { load([...pending]); pending.clear(); }, 350); };
    const ch = sb.channel('hr-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, () => queue('leaves'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, () => queue('notices'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portal_notifications', filter: `recipient_id=eq.${me.id}` }, () => queue('notifications'))
      .subscribe();
    const onFocus = () => load(['leaves', 'notifications', 'notices']);
    window.addEventListener('focus', onFocus);
    return () => { sb.removeChannel(ch); window.removeEventListener('focus', onFocus); if (t) clearTimeout(t); };
  }, [sb, load, me.id]);

  /* ---------------- lookups ---------------- */
  const empMap = useMemo(() => new Map(db.employees.map(e => [e.id, e])), [db.employees]);
  const typeMap = useMemo(() => new Map(db.leaveTypes.map(t => [t.id, t])), [db.leaveTypes]);
  const holidaySet = useMemo(() => new Set(db.holidays.map(h => h.date)), [db.holidays]);
  const myEmployee = me.employee_id ? empMap.get(me.employee_id) ?? null : null;

  const balances = useCallback((employeeId: string, year = new Date().getFullYear()) => {
    const mine = db.leaves.filter(l => l.employee_id === employeeId && parseDate(l.start_date).getFullYear() === year);
    return db.leaveTypes.filter(t => t.active).map(t => {
      const of = mine.filter(l => l.leave_type_id === t.id);
      const used = of.filter(l => l.status === 'approved').reduce((s, l) => s + Number(l.days), 0);
      const pending = of.filter(l => l.status === 'pending').reduce((s, l) => s + Number(l.days), 0);
      return { type: t, used, pending, left: t.annual_allowance == null ? null : Math.max(0, Number(t.annual_allowance) - used) };
    });
  }, [db.leaves, db.leaveTypes]);

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>(resolve => setConfirmState({ ...o, resolve })), []);

  /* ---------------- employees ---------------- */
  const saveEmployee = async (patch: Partial<Employee>, id?: string): Result<Employee> => {
    const clean = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]));
    delete (clean as Record<string, unknown>).id; delete (clean as Record<string, unknown>).created_at; delete (clean as Record<string, unknown>).updated_at;
    const r = id
      ? await sb.from('employees').update(clean).eq('id', id).select('*').single()
      : await sb.from('employees').insert(clean).select('*').single();
    if (r.error) return fail(r.error.code === '23505' ? { message: 'That employee code is already used.' } : r.error);
    setDb(d => ({ ...d, employees: id ? d.employees.map(e => e.id === id ? r.data : e) : [...d.employees, r.data].sort((a, b) => a.full_name.localeCompare(b.full_name)) }));
    return { ok: true, data: r.data as Employee };
  };
  const deleteEmployee = async (id: string): Result => {
    const r = await sb.from('employees').delete().eq('id', id);
    if (r.error) return fail(r.error);
    setDb(d => ({ ...d, employees: d.employees.filter(e => e.id !== id), leaves: d.leaves.filter(l => l.employee_id !== id), history: d.history.filter(h => h.employee_id !== id) }));
    return { ok: true, data: undefined };
  };
  const updateMyContact = async (v: { phone: string; email: string; guardian_phone: string; guardian_relation: string; address: string; date_of_birth: string }): Result => {
    const r = await sb.rpc('update_my_contact', { p_phone: v.phone, p_email: v.email, p_guardian_phone: v.guardian_phone, p_guardian_relation: v.guardian_relation, p_address: v.address, p_dob: v.date_of_birth });
    if (r.error) return fail(r.error);
    await load(['employees']);
    return { ok: true, data: undefined };
  };

  /* ---------------- history ---------------- */
  const saveHistory = async (patch: Partial<History>, id?: string): Result => {
    const r = id ? await sb.from('employment_history').update(patch).eq('id', id) : await sb.from('employment_history').insert(patch);
    if (r.error) return fail(r.error);
    await load(['history']);
    return { ok: true, data: undefined };
  };
  const deleteHistory = async (id: string): Result => {
    const r = await sb.from('employment_history').delete().eq('id', id);
    if (r.error) return fail(r.error);
    setDb(d => ({ ...d, history: d.history.filter(h => h.id !== id) }));
    return { ok: true, data: undefined };
  };

  /* ---------------- leave ---------------- */
  const applyLeave = async (v: { employee_id: string; leave_type_id: string; start_date: string; end_date: string; half_day: boolean; reason: string; status?: 'approved' }): Result => {
    const r = await sb.from('leave_requests').insert(v).select('*').single();
    if (r.error) return fail(r.error);
    setDb(d => ({ ...d, leaves: [r.data as LeaveRequest, ...d.leaves] }));
    return { ok: true, data: undefined };
  };
  const cancelLeave = async (id: string): Result => {
    const r = await sb.rpc('cancel_my_leave', { p_id: id });
    if (r.error) return fail(r.error);
    await load(['leaves']);
    return { ok: true, data: undefined };
  };
  const reviewLeave = async (id: string, decision: 'approved' | 'rejected' | 'pending' | 'cancelled', note: string): Result => {
    const r = await sb.rpc('review_leave', { p_id: id, p_decision: decision, p_note: note });
    if (r.error) return fail(r.error);
    await load(['leaves']);
    return { ok: true, data: undefined };
  };
  const deleteLeave = async (id: string): Result => {
    const r = await sb.from('leave_requests').delete().eq('id', id);
    if (r.error) return fail(r.error);
    setDb(d => ({ ...d, leaves: d.leaves.filter(l => l.id !== id) }));
    return { ok: true, data: undefined };
  };

  /* ---------------- simple admin tables ---------------- */
  const table = <K extends 'holidays' | 'notices' | 'leaveTypes'>(key: K, name: string) => ({
    save: async (patch: Record<string, unknown>, id?: string): Result => {
      const r = id ? await sb.from(name).update(patch).eq('id', id) : await sb.from(name).insert(patch);
      if (r.error) return fail(r.error.code === '23505' ? { message: 'That already exists.' } : r.error);
      await load([key]);
      return { ok: true, data: undefined };
    },
    remove: async (id: string): Result => {
      const r = await sb.from(name).delete().eq('id', id);
      if (r.error) return fail(r.error.code === '23503' ? { message: 'It is used by existing leave requests — turn it off instead.' } : r.error);
      await load([key]);
      return { ok: true, data: undefined };
    },
  });

  /* ---------------- notifications ---------------- */
  const markRead = async (ids?: string[]) => {
    const targets = ids ?? db.notifications.filter(n => !n.read_at).map(n => n.id);
    if (!targets.length) return;
    const now = new Date().toISOString();
    setDb(d => ({ ...d, notifications: d.notifications.map(n => targets.includes(n.id) ? { ...n, read_at: now } : n) }));
    await sb.from('portal_notifications').update({ read_at: now }).in('id', targets);
  };

  const loadAudit = async (limit = 300) => {
    const r = await sb.from('audit_log').select('*').order('created_at', { ascending: false }).limit(limit);
    if (r.error) { fail(r.error); return [] as AuditRow[]; }
    return r.data as AuditRow[];
  };

  return {
    me, isAdmin, db, loading, error, reload: load, myEmployee,
    emp: (id?: string | null) => (id ? empMap.get(id) : undefined),
    leaveType: (id?: string | null) => (id ? typeMap.get(id) : undefined),
    userFor: (employeeId?: string | null) => db.users.find(u => u.employee_id === employeeId),
    userName: (id?: string | null) => db.users.find(u => u.id === id)?.display_name,
    holidaySet, balances,
    saveEmployee, deleteEmployee, updateMyContact, saveHistory, deleteHistory,
    applyLeave, cancelLeave, reviewLeave, deleteLeave,
    holidays: table('holidays', 'holidays'), notices: table('notices', 'notices'), leaveTypes: table('leaveTypes', 'leave_types'),
    markRead, loadAudit,
    unread: db.notifications.filter(n => !n.read_at).length,
    paletteOpen, setPaletteOpen, confirm,
    _confirmState: confirmState, _setConfirmState: setConfirmState,
  };
}

export type Hr = ReturnType<typeof useHrValue>;
const Ctx = createContext<Hr | null>(null);
export const useHr = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useHr outside provider');
  return v;
};

export function HrProvider({ me, children }: { me: PortalUser; children: React.ReactNode }) {
  const v = useHrValue(me);
  const c = v._confirmState;
  const close = (ok: boolean) => { c?.resolve(ok); v._setConfirmState(null); };
  return (
    <Ctx.Provider value={v}>
      {children}
      {c && (
        <Modal title={c.title} onClose={() => close(false)} width={420}
          footer={<><Button onClick={() => close(false)}>Cancel</Button><Button variant={c.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>{c.confirm ?? 'Confirm'}</Button></>}>
          <div className="text-[13.5px] leading-relaxed text-ink-2">{c.body}</div>
        </Modal>
      )}
    </Ctx.Provider>
  );
}
