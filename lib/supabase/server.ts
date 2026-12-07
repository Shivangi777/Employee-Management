import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { PortalUser } from '@/lib/types';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // called from a Server Component — the proxy refreshes the session instead
          }
        },
      },
    }
  );
}

/** Verified user + their portal login row (null when signed out or not allowed). */
export async function getSession() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser(); // verified against Supabase Auth
  if (!user) return { supabase, user: null, me: null };
  const { data: me } = await supabase
    .from('portal_users')
    .select('id, username, display_name, role, employee_id, active, created_at')
    .eq('id', user.id)
    .eq('active', true)
    .maybeSingle();
  return { supabase, user, me: (me as PortalUser | null) ?? null };
}
