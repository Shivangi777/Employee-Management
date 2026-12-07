import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LeavePage } from '@/components/leave-page';
export const metadata: Metadata = { title: 'Leave' };
export default function Page() { return <Suspense><LeavePage /></Suspense>; }
