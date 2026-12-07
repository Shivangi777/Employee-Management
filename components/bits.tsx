'use client';
import { useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { cn, mask } from '@/lib/utils';

/** Sensitive value (bank / ID numbers): masked until revealed, one-click copy. */
export function Secret({ value, keep = 4, className }: { value?: string | null; keep?: number; className?: string }) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="text-ink-3">—</span>;
  return (
    <span className={cn('group inline-flex items-center gap-1', className)}>
      <span className="font-mono text-[13px] tracking-tight tabular">{show ? value : mask(value, keep)}</span>
      <button type="button" onClick={e => { e.stopPropagation(); setShow(s => !s); }} aria-label={show ? 'Hide' : 'Show'}
        className="grid h-6 w-6 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">{show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
      <button type="button" aria-label="Copy" onClick={async e => {
        e.stopPropagation();
        try { await navigator.clipboard.writeText(value); setCopied(true); toast.success('Copied'); setTimeout(() => setCopied(false), 1200); } catch { toast.error('Couldn’t copy'); }
      }} className="grid h-6 w-6 place-items-center rounded-md text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-hover hover:text-ink focus:opacity-100">
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}

export function Field({ label, children, className, hint }: { label: string; children: React.ReactNode; className?: string; hint?: React.ReactNode }) {
  const empty = children == null || children === '' || children === false;
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">{label}</dt>
      <dd className="mt-1 text-[14px] break-words text-ink">{empty ? <span className="text-ink-3">—</span> : children}</dd>
      {hint && <dd className="mt-0.5 text-[12px] text-ink-3">{hint}</dd>}
    </div>
  );
}

export function Card({ title, action, children, className, bodyClass, icon: I }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <section className={cn('surface overflow-hidden', className)}>
      {(title || action) && (
        <header className="flex min-h-[54px] items-center gap-3 border-b border-line px-5 py-3">
          {I && <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><I className="h-4 w-4" /></span>}
          <h2 className="flex-1 text-[15px]">{title}</h2>
          {action}
        </header>
      )}
      <div className={cn('p-5', bodyClass)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-[22px] sm:text-[24px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13.5px] text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-xs', className)}>
      {options.map(o => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cn('flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-colors',
            value === o.value ? 'bg-navy-900 text-white' : 'text-ink-2 hover:bg-hover hover:text-ink')}>
          {o.label}
          {o.count != null && <span className={cn('rounded-full px-1.5 text-[11px] font-bold tabular', value === o.value ? 'bg-white/15' : 'bg-[#eef2f6] text-ink-3')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <svg className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="input pl-9" />
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, type = 'text', required, error, hint, className, inputMode, maxLength = 200, mono, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; required?: boolean; error?: string | null; hint?: React.ReactNode;
  className?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; maxLength?: number; mono?: boolean; autoFocus?: boolean;
}) {
  const id = 'f-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}{required && <span className="text-red-500"> *</span>}</label>
      <input id={id} type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} inputMode={inputMode} maxLength={maxLength} autoFocus={autoFocus}
        aria-invalid={!!error} className={cn('input', mono && 'font-mono tracking-tight', error && 'border-red-400 focus:border-red-400 focus:ring-red-100')} />
      {error ? <p className="mt-1 text-[12px] text-red-600">{error}</p> : hint ? <p className="mt-1 text-[12px] text-ink-3">{hint}</p> : null}
    </div>
  );
}

export function Stat({ label, value, sub, icon: I, tone = 'brand', onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: React.ComponentType<{ className?: string }>; tone?: 'brand' | 'navy' | 'amber' | 'emerald' | 'rose'; onClick?: () => void }) {
  const tones = { brand: 'bg-brand-50 text-brand-700', navy: 'bg-navy-900/5 text-navy-800', amber: 'bg-amber-50 text-amber-700', emerald: 'bg-emerald-50 text-emerald-700', rose: 'bg-rose-50 text-rose-700' };
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={cn('surface flex items-start gap-4 p-5 text-left', onClick && 'transition hover:-translate-y-px hover:shadow-lift')}>
      <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', tones[tone])}><I className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block text-[12.5px] font-medium text-ink-3">{label}</span>
        <span className="mt-0.5 block font-display text-[26px] leading-tight font-bold text-navy-900 tabular">{value}</span>
        {sub && <span className="mt-0.5 block text-[12px] text-ink-3">{sub}</span>}
      </span>
    </Tag>
  );
}
