import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Service-role client. SERVER ONLY — bypasses Row Level Security.
 * Used solely by admin server actions (creating logins, resetting passwords)
 * after the caller has been verified as an active admin.
 */
export function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
