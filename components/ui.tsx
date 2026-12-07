'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Minus, X } from 'lucide-react';

import { cn, colorFor, initials } from '@/lib/utils';
import { LEAVE_STATUS_META, STATUS_META } from '@/lib/constants';
import type { Category, EmpStatus, LeaveStatus } from '@/lib/types';

/* ---------------- Avatar ---------------- */
export function Avatar({ name, size = 28, className }: { name?: string | null; size?: number; className?: string }) {
  const s = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (!name) return <span style={s} className={cn('inline-grid shrink-0 place-items-center rounded-full bg-[#e3e8ef] text-ink-3', className)}>?</span>;
  return (
    <span title={name} style={{ ...s, background: colorFor(name) }}
      className={cn('inline-grid shrink-0 place-items-center rounded-full font-semibold tracking-tight text-white select-none', className)}>
      {initials(name)}
    </span>
  );
}

/* ---------------- Badges ---------------- */
export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[11.5px] font-semibold whitespace-nowrap ring-1 ring-inset', className)}>{children}</span>;
}
export function StatusBadge({ status }: { status: EmpStatus }) {
  const m = STATUS_META[status];
  return <Badge className={m.cls}><span className={cn('h-1.5 w-1.5 rounded-full', m.dot)} />{m.label}</Badge>;
}
export function LeaveBadge({ status }: { status: LeaveStatus }) {
  const m = LEAVE_STATUS_META[status];
  return <Badge className={m.cls}>{m.label}</Badge>;
}
export function CategoryBadge({ category }: { category: Category }) {
  return category === 'staff'
    ? <Badge className="bg-navy-900/5 text-navy-800 ring-navy-800/10">Staff</Badge>
    : <Badge className="bg-brand-50 text-brand-700 ring-brand-600/20">AI Intern</Badge>;
}
export function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-5 items-center rounded-md bg-[#eef2f6] px-1.5 text-[11px] font-semibold whitespace-nowrap text-ink-2', className)}>{children}</span>;
}

/** "⌘" on Mac, "Ctrl" everywhere else (Windows / Linux / Android). */
export function modKey() {
  if (typeof navigator === 'undefined') return 'Ctrl';
  const p = ((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
  return /mac|iphone|ipad|ipod/.test(p) ? '⌘' : 'Ctrl';
}
export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-grid h-[18px] min-w-[18px] place-items-center rounded border border-line bg-white px-1 font-sans text-[10.5px] font-medium text-ink-3">{children}</kbd>;
}

/* ---------------- Buttons ---------------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' };
export function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...p }: BtnProps) {
  return (
    <button type={type} {...p} className={cn(
      'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50',
      size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-10 px-4 text-[13.5px]',
      variant === 'primary' && 'bg-navy-800 text-white shadow-[0_1px_2px_rgb(7_26_44/0.2)] hover:bg-navy-900',
      variant === 'secondary' && 'border border-line-strong bg-white text-ink shadow-xs hover:bg-hover',
      variant === 'ghost' && 'text-ink-2 hover:bg-hover hover:text-ink',
      variant === 'danger' && 'bg-[#dc2626] text-white hover:bg-[#b91c1c]',
      className)} />
  );
}
export function IconButton({ className, type = 'button', ...p }: React.ComponentProps<'button'>) {
  return <button type={type} {...p} className={cn('inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-hover hover:text-ink', className)} />;
}

/* ---------------- Checkbox ---------------- */
export function Checkbox({ checked, indeterminate, onChange, className, label }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean, e: React.MouseEvent) => void; className?: string; label?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={indeterminate ? 'mixed' : checked} aria-label={label}
      onClick={e => { e.stopPropagation(); onChange(!checked, e); }}
      className={cn('grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors',
        checked || indeterminate ? 'border-brand-500 bg-brand-500 text-white' : 'border-[#c4c4cb] bg-white hover:border-ink-3', className)}>
      {indeterminate ? <Minus className="h-3 w-3" strokeWidth={3} /> : checked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
    </button>
  );
}

/* ---------------- Popover ---------------- */
export function Popover({ anchor, open, onClose, children, width = 240, align = 'start', className }: {
  anchor: React.RefObject<HTMLElement | null>; open: boolean; onClose: () => void; children: React.ReactNode; width?: number | 'anchor'; align?: 'start' | 'end'; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; w: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !anchor.current) { setPos(null); return; }
    const place = () => {
      const r = anchor.current!.getBoundingClientRect();
      const w = width === 'anchor' ? r.width : width;
      let x = align === 'end' ? r.right - w : r.left;
      x = Math.max(8, Math.min(x, window.innerWidth - w - 8));
      const h = ref.current?.offsetHeight ?? 280;
      let y = r.bottom + 4;
      if (y + h > window.innerHeight - 8 && r.top - h - 4 > 8) y = r.top - h - 4;
      setPos({ x, y, w });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', place); };
  }, [open, anchor, width, align]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const scroll = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); window.removeEventListener('scroll', scroll, true); };
  }, [open, onClose, anchor]);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div ref={ref} onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}
      style={{ left: pos?.x ?? -9999, top: pos?.y ?? -9999, width: pos?.w }}
      className={cn('fixed z-[300] animate-in rounded-xl bg-white shadow-pop', className)}>
      {children}
    </div>, document.body);
}

/* ---------------- Menu ---------------- */
export interface MenuItem { label: string; icon?: React.ComponentType<{ className?: string }>; onClick?: () => void; danger?: boolean; disabled?: boolean; divider?: boolean; hint?: string }
export function Menu({ trigger, items, align = 'right', width = 210 }: { trigger: (open: () => void) => React.ReactNode; items: MenuItem[]; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <>
      <span ref={ref} className="inline-flex" onClick={e => e.stopPropagation()}>{trigger(() => setOpen(o => !o))}</span>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={width} align={align === 'right' ? 'end' : 'start'}>
        <div className="p-1">
          {items.map((it, i) => it.divider ? <div key={i} className="mx-1 my-1 h-px bg-line" /> : (
            <button key={i} disabled={it.disabled} onClick={() => { setOpen(false); it.onClick?.(); }}
              className={cn('flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors disabled:opacity-40',
                it.danger ? 'text-[#dc2626] hover:bg-[#fef2f2]' : 'text-ink hover:bg-hover')}>
              {it.icon && <it.icon className="h-4 w-4 shrink-0 opacity-60" />}<span className="flex-1 truncate">{it.label}</span>
              {it.hint && <span className="text-[11px] text-ink-3">{it.hint}</span>}
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}

/* ---------------- Modal & Sheet ---------------- */
function useEscape(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose(); };
    document.addEventListener('keydown', h);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = prev; };
  }, [onClose]);
}
export function Modal({ title, subtitle, onClose, children, footer, width = 460, bare }: { title?: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; width?: number; bare?: boolean }) {
  useEscape(onClose);
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-navy-950/35 p-4 pt-[10vh] backdrop-blur-[2px]" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }} className="w-full animate-in rounded-2xl bg-white shadow-modal">
        {!bare && title && (
          <div className="flex items-start gap-3 px-6 pt-5 pb-1">
            <div className="flex-1"><h2 className="text-[17px]">{title}</h2>{subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}</div>
            <IconButton onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></IconButton>
          </div>
        )}
        <div className={bare ? '' : 'px-6 py-4'}>{children}</div>
        {footer && <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 rounded-b-2xl border-t border-line bg-[#f8fafc] px-6 py-3.5">{footer}</div>}
      </div>
    </div>, document.body);
}
export function Sheet({ onClose, children, width = 720 }: { onClose: () => void; children: React.ReactNode; width?: number }) {
  useEscape(onClose);
  return createPortal(
    <div className="fixed inset-0 z-[110] flex justify-end bg-navy-950/25" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" style={{ maxWidth: width }} className="flex h-full w-full animate-slide flex-col border-l border-line bg-white shadow-modal">{children}</aside>
    </div>, document.body);
}

/* ---------------- misc ---------------- */
export function Ring({ value, size = 16, stroke = 2, color = '#16a34a', track = '#e4e4e7', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
      </svg>
      {children && <span className="absolute inset-0 grid place-items-center">{children}</span>}
    </span>
  );
}
export function EmptyState({ icon: I, title, body, action }: { icon: React.ComponentType<{ className?: string }>; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <I className="mb-3 h-6 w-6 text-ink-3" />
      <h3 className="text-[14px]">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-[#ececef]', className)} />;
}
export function shade(hex: string, pct: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (pct / 100) * (pct < 0 ? c : 255 - c))));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(x => x.toString(16).padStart(2, '0')).join('');
}
/** Native select kept only for rare places — prefer pickers. */
export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cn('input', className)}>{children}</select>;
}
