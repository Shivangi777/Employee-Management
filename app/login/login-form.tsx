'use client';
import { useActionState, useState } from 'react';
import { signIn, type LoginState } from './actions';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, undefined);
  const [show, setShow] = useState(false);
  const field = 'h-[52px] w-full rounded-2xl border border-[#e3e8ef] bg-[#f3f6f9] text-[15px] text-[#0e1b2a] outline-none transition placeholder:text-[#9aa5b4] focus:border-[#2f7896] focus:bg-white focus:ring-4 focus:ring-[#2f7896]/15';
  return (
    <form action={action} className="mt-9 space-y-5" autoComplete="on">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="username" className="mb-2 block text-[14px] font-medium text-[#0e1b2a]">Username</label>
        <div className="relative">
          <User className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-[#7b8796]" />
          <input id="username" name="username" required autoFocus autoCapitalize="none" spellCheck={false} autoComplete="username"
            placeholder="Enter username" className={`${field} pl-12`} maxLength={120} />
        </div>
      </div>
      <div>
        <label htmlFor="password" className="mb-2 block text-[14px] font-medium text-[#0e1b2a]">Password</label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-[#7b8796]" />
          <input id="password" name="password" type={show ? 'text' : 'password'} required autoComplete="current-password"
            placeholder="••••••••••••" className={`${field} pr-12 pl-12`} maxLength={200} />
          <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute top-1/2 right-3 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-[#5b6777] hover:bg-[#e7ecf1]">
            {show ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
      {state?.error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13.5px] text-red-700">{state.error}</div>}
      <button disabled={pending}
        className="group mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(90deg,#173d5c,#2f7896)] text-[16px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(23,61,92,0.7)] transition hover:brightness-110 disabled:opacity-70">
        {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Sign in <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-0.5" /></>}
      </button>
      <p className="pt-1 text-center text-[12.5px] text-[#8a95a3]">Forgot your password? Ask the admin.</p>
    </form>
  );
}
