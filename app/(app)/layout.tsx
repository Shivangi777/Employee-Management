import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { HrProvider } from '@/components/hr-provider';
import { AppShell } from '@/components/app-shell';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, me } = await getSession();
  if (!user) redirect('/login');
  if (!me) redirect('/auth/signout?reason=unauthorized');
  return (
    <HrProvider me={me}>
      <AppShell>{children}</AppShell>
    </HrProvider>
  );
}
