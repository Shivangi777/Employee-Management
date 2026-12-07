import type { Metadata } from 'next';
import { ActivityLog } from '@/components/activity-log';
export const metadata: Metadata = { title: 'Activity' };
export default function Page() { return <ActivityLog />; }
