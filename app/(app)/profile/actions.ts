'use server';
import { createClient } from '@/lib/supabase/server';

export async function changePassword(current: string, next: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (next.length < 10) return { ok: false, error: 'Use at least 10 characters.' };
  if (next.length > 72) return { ok: false, error: 'Use at most 72 characters.' };
  if (!/[a-z]/i.test(next) || !/\d/.test(next)) return { ok: false, error: 'Mix letters and numbers.' };
  if (next === current) return { ok: false, error: 'The new password must be different.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, error: 'Please sign in again.' };
  // re-check the current password before changing it
  const { error: authErr } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (authErr) return { ok: false, error: authErr.status === 429 ? 'Too many attempts. Try again in a few minutes.' : 'Your current password is incorrect.' };
  const { error } = await supabase.auth.updateUser({ password: next });
  return error ? { ok: false, error: error.message } : { ok: true };
}
