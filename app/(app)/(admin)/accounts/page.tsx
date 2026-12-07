import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountsView } from '@/components/accounts-view';
import { LOGIN_DOMAIN } from '@/lib/constants';

export const metadata: Metadata = { title: 'Logins' };
export default function Page() {
  return <Suspense><AccountsView canManage={!!process.env.SUPABASE_SECRET_KEY} domain={LOGIN_DOMAIN} /></Suspense>;
}
