import type { Metadata } from 'next';
import { HolidaysView } from '@/components/holidays-view';
export const metadata: Metadata = { title: 'Holidays' };
export default function Page() { return <HolidaysView />; }
