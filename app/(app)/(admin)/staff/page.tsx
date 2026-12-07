import type { Metadata } from 'next';
import { Directory } from '@/components/directory';
export const metadata: Metadata = { title: 'Staff' };
export default function Page() { return <Directory category="staff" />; }
