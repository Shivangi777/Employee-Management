'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { LOGIN_DOMAIN } from '@/lib/constants';

export type LoginState = { error?: string } | undefined;

const GENERIC = 'Incorrect username or password.';

function safeNext(n: unknown) {
  const s = typeof n === 'string' ? n : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') && !s.startsWith('/login') ? s : '/dashboard';
}

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const raw = String(formData.get('username') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  if (!raw || !password) return { error: 'Enter your username and password.' };
  if (raw.length > 120 || password.length > 200) return { error: GENERIC };

  const email = raw.includes('@') ? raw : `${raw}@${LOGIN_DOMAIN}`;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return { error: GENERIC };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    if (error?.status === 429) return { error: 'Too many attempts. Please wait a few minutes and try again.' };
    return { error: GENERIC };
  }

  // second gate: the login must be enabled in the portal
  const { data: me } = await supabase.from('portal_users').select('id').eq('id', data.user.id).eq('active', true).maybeSingle();
  if (!me) {
    await supabase.auth.signOut();
    return { error: 'This login is disabled. Please contact the admin.' };
  }
  redirect(safeNext(formData.get('next')));
}
