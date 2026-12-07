import type { Metadata } from 'next';
import { Directory } from '@/components/directory';
export const metadata: Metadata = { title: 'AI Interns' };
export default function Page() { return <Directory category="ai_intern" />; }
