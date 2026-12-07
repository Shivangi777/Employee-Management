import Image from 'next/image';
import type { Metadata } from 'next';
import { LoginForm } from './login-form';
import { NetworkBackground } from '@/components/network-bg';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0b2135] px-4 py-10">
      {/* backdrop: deep navy → teal, soft vignette, faint dot grid, live network */}
      <div className="absolute inset-0 bg-[radial-gradient(1100px_700px_at_45%_-10%,#2c6d8c_0%,transparent_60%),radial-gradient(900px_700px_at_100%_100%,#2f5a56_0%,transparent_55%),radial-gradient(900px_700px_at_0%_100%,#081826_0%,transparent_60%)]" />
      <div className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:28px_28px]" />
      <NetworkBackground color="140, 205, 215" />

      <section className="relative w-full max-w-[460px] rounded-[28px] bg-white px-7 py-10 shadow-[0_40px_120px_-20px_rgba(2,12,24,0.65)] sm:px-11 sm:py-12">
        <Image src="/logo.png" alt="Global Teams AI" width={250} height={142} priority className="mx-auto h-[72px] w-auto" />
        <h1 className="mt-8 text-center font-display text-[30px] leading-tight font-bold tracking-[-0.02em] text-[#0e1b2a]">Staff Portal</h1>
        <p className="mt-2 text-center text-[15px] text-[#6b7686]">Sign in to continue</p>
        {sp.error === 'unauthorized' && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">This login doesn&apos;t have access to the portal.</div>
        )}
        {sp.error === 'idle' && (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-800">You were signed out after 30 minutes of inactivity.</div>
        )}
        <LoginForm next={sp.next ?? ''} />
      </section>

      <p className="relative mt-10 text-[13px] text-white/45">© Global Teams AI</p>
    </main>
  );
}
