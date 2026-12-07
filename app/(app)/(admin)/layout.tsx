import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';

/** Admin-only pages. (Row Level Security also blocks the data itself.) */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { me } = await getSession();
  if (me?.role !== 'admin') redirect('/dashboard');
  return children;
}
