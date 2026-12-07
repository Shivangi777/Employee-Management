'use server';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/supabase/server';
import { adminClient } from '@/lib/supabase/admin';
import { LOGIN_DOMAIN } from '@/lib/constants';

type Res = { ok: true } | { ok: false; error: string };
const NO_KEY = 'Login management needs the SUPABASE_SECRET_KEY environment variable on the server (Vercel → Settings → Environment Variables). Until then, create logins with the SQL script.';

/** Every action re-checks on the server that the caller is an active admin. */
async function guard() {
  const { me } = await getSession();
  if (!me || me.role !== 'admin') return { error: 'Only admins can manage logins.' } as const;
  const admin = adminClient();
  if (!admin) return { error: NO_KEY } as const;
  return { me, admin } as const;
}

function checkPassword(p: string) {
  if (p.length < 10) return 'Use at least 10 characters.';
  if (p.length > 72) return 'Use at most 72 characters.';
  if (!/[a-z]/i.test(p) || !/\d/.test(p)) return 'Mix letters and numbers.';
  return null;
}
const USERNAME = /^[a-z0-9._-]{2,40}$/;

export async function createLogin(input: { username: string; displayName: string; role: 'admin' | 'employee'; employeeId: string | null; password: string }): Promise<Res> {
  const g = await guard(); if ('error' in g) return { ok: false, error: g.error! };
  const username = input.username.trim().toLowerCase();
  if (!USERNAME.test(username)) return { ok: false, error: 'Username: 2–40 lowercase letters, numbers, dots, dashes or underscores.' };
  const pwErr = checkPassword(input.password); if (pwErr) return { ok: false, error: pwErr };
  if (input.role !== 'admin' && input.role !== 'employee') return { ok: false, error: 'Invalid role.' };
  const displayName = input.displayName.trim().slice(0, 120) || username;

  const { data: taken } = await g.admin.from('portal_users').select('id').eq('username', username).maybeSingle();
  if (taken) return { ok: false, error: 'That username is already taken.' };
  if (input.employeeId) {
    const { data: linked } = await g.admin.from('portal_users').select('username').eq('employee_id', input.employeeId).maybeSingle();
    if (linked) return { ok: false, error: `This person already has a login (${linked.username}).` };
  }
  const { data, error } = await g.admin.auth.admin.createUser({ email: `${username}@${LOGIN_DOMAIN}`, password: input.password, email_confirm: true, user_metadata: { username } });
  if (error || !data.user) return { ok: false, error: error?.message?.includes('already') ? 'That username is already registered.' : error?.message ?? 'Couldn’t create the login.' };
  const { error: e2 } = await g.admin.from('portal_users').insert({ id: data.user.id, username, display_name: displayName, role: input.role, employee_id: input.employeeId });
  if (e2) { await g.admin.auth.admin.deleteUser(data.user.id); return { ok: false, error: e2.message }; }
  revalidatePath('/accounts');
  return { ok: true };
}

export async function resetPassword(userId: string, password: string): Promise<Res> {
  const g = await guard(); if ('error' in g) return { ok: false, error: g.error! };
  const pwErr = checkPassword(password); if (pwErr) return { ok: false, error: pwErr };
  const { error } = await g.admin.auth.admin.updateUserById(userId, { password });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function updateLogin(userId: string, patch: { role?: 'admin' | 'employee'; active?: boolean; employeeId?: string | null; displayName?: string }): Promise<Res> {
  const g = await guard(); if ('error' in g) return { ok: false, error: g.error! };
  if (userId === g.me.id && (patch.role === 'employee' || patch.active === false)) return { ok: false, error: 'You can’t remove your own admin access or disable yourself.' };
  const row: Record<string, unknown> = {};
  if (patch.role) row.role = patch.role === 'admin' ? 'admin' : 'employee';
  if (patch.active !== undefined) row.active = !!patch.active;
  if (patch.employeeId !== undefined) row.employee_id = patch.employeeId;
  if (patch.displayName !== undefined) row.display_name = patch.displayName.trim().slice(0, 120);
  const { error } = await g.admin.from('portal_users').update(row).eq('id', userId);
  if (error) return { ok: false, error: error.code === '23505' ? 'That person already has a login.' : error.message };
  // disabled logins are also blocked at Supabase Auth, so existing sessions can't refresh
  if (patch.active !== undefined) await g.admin.auth.admin.updateUserById(userId, { ban_duration: patch.active ? 'none' : '876000h' });
  revalidatePath('/accounts');
  return { ok: true };
}

export async function deleteLogin(userId: string): Promise<Res> {
  const g = await guard(); if ('error' in g) return { ok: false, error: g.error! };
  if (userId === g.me.id) return { ok: false, error: 'You can’t delete your own login.' };
  const { error } = await g.admin.auth.admin.deleteUser(userId); // portal_users row goes with it (on delete cascade)
  if (error) return { ok: false, error: error.message };
  revalidatePath('/accounts');
  return { ok: true };
}
