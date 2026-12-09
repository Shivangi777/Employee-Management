import type { Metadata } from 'next';
import { ReportsPage } from '@/components/reports-page';
export const metadata: Metadata = { title: 'Weekly reports' };
export default function Page() { return <ReportsPage />; }
