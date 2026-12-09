'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalIcon, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Plus, Search, X } from 'lucide-react';
import { Popover } from './ui';
import { adToBs, cn, fmtBs, fmtDate, todayStr } from '@/lib/utils';

export type Variant = 'field' | 'chip' | 'cell';

/* =================== trigger =================== */
type TriggerProps = { variant: Variant; empty?: boolean; disabled?: boolean; className?: string; children: React.ReactNode; onClick: () => void; label: string; active?: boolean };
const Trigger = ({ ref, variant, empty, disabled, className, children, onClick, label, active }: TriggerProps & { ref: React.Ref<HTMLButtonElement> }) => (
  <button ref={ref} type="button" disabled={disabled} aria-label={label} aria-haspopup="listbox"
    onClick={e => { e.stopPropagation(); onClick(); }}
    className={cn('inline-flex min-w-0 items-center gap-1.5 text-left transition-colors disabled:cursor-default',
      variant === 'field' && 'h-9 w-full rounded-lg px-2.5 text-[13.5px] hover:bg-hover',
      variant === 'chip' && 'h-8 rounded-lg border border-line-strong bg-white px-2.5 text-[12.5px] font-medium shadow-xs hover:border-[#c2cbd7] hover:bg-hover',
      variant === 'cell' && 'h-8 max-w-full rounded-lg px-1.5 text-[13px] hover:bg-hover',
      active && 'bg-hover',
      empty ? 'text-ink-3' : 'text-ink', className)}>
    {children}
  </button>
);

/* =================== option list =================== */
export interface Opt { value: string; label: string; icon?: React.ReactNode; hint?: string }
export function OptionList({ options, selected, onPick, searchable = true, placeholder = 'Search…', onCreate, multi, footer }: {
  options: Opt[]; selected: string[]; onPick: (v: string) => void; searchable?: boolean; placeholder?: string;
  onCreate?: (q: string) => void; multi?: boolean; footer?: React.ReactNode;
}) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => { const s = q.trim().toLowerCase(); return s ? options.filter(o => o.label.toLowerCase().includes(s)) : options; }, [q, options]);
  const canCreate = !!onCreate && q.trim() && !options.some(o => o.label.toLowerCase() === q.trim().toLowerCase());
  const total = shown.length + (canCreate ? 1 : 0);
  useEffect(() => setHi(0), [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' }); }, [hi]);
  const choose = (i: number) => { if (i < shown.length) onPick(shown[i].value); else if (canCreate) { onCreate!(q.trim()); setQ(''); } };
  return (
    <div onKeyDown={e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(total - 1, h + 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
      if (e.key === 'Enter') { e.preventDefault(); choose(hi); }
    }}>
      {searchable && (
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search className="h-3.5 w-3.5 text-ink-3" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} className="h-9 flex-1 bg-transparent text-[13px] outline-none placeholder:text-ink-3" />
        </div>
      )}
      <div ref={listRef} className="thin-scroll max-h-64 overflow-y-auto p-1.5" role="listbox" tabIndex={searchable ? -1 : 0} autoFocus={!searchable}>
        {shown.map((o, i) => {
          const on = selected.includes(o.value);
          return (
            <button key={o.value || '__none'} data-i={i} role="option" aria-selected={on} type="button" onMouseEnter={() => setHi(i)} onClick={() => choose(i)}
              className={cn('flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-ink', hi === i && 'bg-hover')}>
              {multi && <span className={cn('grid h-4 w-4 place-items-center rounded-[5px] border', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-[#c2cbd7]')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>}
              {o.icon && <span className="grid w-4 shrink-0 place-items-center">{o.icon}</span>}
              <span className="flex-1 truncate">{o.label}</span>
              {o.hint && <span className="text-[11.5px] text-ink-3">{o.hint}</span>}
              {!multi && on && <Check className="h-3.5 w-3.5 text-brand-600" />}
            </button>
          );
        })}
        {canCreate && (
          <button type="button" data-i={shown.length} onMouseEnter={() => setHi(shown.length)} onClick={() => choose(shown.length)}
            className={cn('flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink', hi === shown.length && 'bg-hover')}>
            <Plus className="h-3.5 w-3.5 text-ink-3" />Create “{q.trim()}”
          </button>
        )}
        {!total && <div className="px-2 py-6 text-center text-[12.5px] text-ink-3">No matches</div>}
      </div>
      {footer && <div className="border-t border-line p-1">{footer}</div>}
    </div>
  );
}

export function usePicker() {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return { ref, open, setOpen, close: () => setOpen(false), toggle: () => setOpen(o => !o) };
}

/* =================== Generic picker (replaces <select>) =================== */
export function Picker({ value, onChange, options, placeholder = 'Select…', variant = 'input', searchable, disabled, width = 240, icon, clearable, onCreate, label }: {
  value?: string | null; onChange: (v: string | null) => void; options: Opt[]; placeholder?: string; variant?: Variant | 'input';
  searchable?: boolean; disabled?: boolean; width?: number | 'anchor'; icon?: React.ReactNode; clearable?: boolean; onCreate?: (q: string) => void; label?: string;
}) {
  const p = usePicker();
  const cur = options.find(o => o.value === value);
  const text = cur?.label ?? (value || placeholder);
  return (
    <>
      {variant === 'input' ? (
        <button ref={p.ref} type="button" disabled={disabled} aria-label={label ?? placeholder} aria-haspopup="listbox" onClick={p.toggle}
          className={cn('input flex items-center gap-2 text-left', p.open && 'border-brand-400 ring-4 ring-brand-100', !value && 'text-ink-3')}>
          {cur?.icon ?? icon}<span className="flex-1 truncate">{text}</span><ChevronDown className="h-4 w-4 shrink-0 text-ink-3" />
        </button>
      ) : (
        <Trigger ref={p.ref} variant={variant} disabled={disabled} onClick={p.toggle} label={label ?? placeholder} empty={!value} active={p.open}>
          {cur?.icon ?? icon}<span className="truncate">{text}</span>{variant === 'chip' && <ChevronDown className="h-3.5 w-3.5 text-ink-3" />}
        </Trigger>
      )}
      <Popover anchor={p.ref} open={p.open} onClose={p.close} width={width === 'anchor' ? 'anchor' : width}>
        <OptionList searchable={searchable ?? options.length > 7} selected={value ? [value] : []} onCreate={onCreate ? q => { onCreate(q); p.close(); } : undefined}
          options={[...(clearable && value ? [{ value: '', label: 'Clear', icon: <X className="h-3.5 w-3.5 text-ink-3" /> }] : []), ...options]}
          onPick={v => { onChange(v || null); p.close(); }} />
      </Popover>
    </>
  );
}

/* =================== Date picker =================== */
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => new Date(s + 'T00:00:00');

export function Calendar({ value, onPick, min, quick: showQuick = true }: { value?: string | null; onPick: (d: string | null) => void; min?: string | null; quick?: boolean }) {
  const [view, setView] = useState(() => { const d = value ? parse(value) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const today = todayStr();
  const start = new Date(view); start.setDate(1 - ((view.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const add = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const nextMon = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return iso(d); };
  const quick: [string, string][] = [['Today', today], ['Tomorrow', add(1)], ['Next Monday', nextMon()], ['In 2 weeks', add(14)]];
  return (
    <div className="w-[264px] select-none">
      {showQuick && <div className="grid grid-cols-2 gap-1 border-b border-line p-2">
        {quick.map(([l, d]) => (
          <button key={l} type="button" onClick={() => onPick(d)} className={cn('flex h-7 items-center justify-between rounded-md px-2 text-[12.5px] hover:bg-hover', value === d ? 'bg-hover font-medium text-ink' : 'text-ink-2')}>
            {l}<span className="text-[11px] text-ink-3">{fmtDate(d, { weekday: 'short' }).split(',')[0]}</span>
          </button>
        ))}
      </div>}
      <div className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1 text-[13px] font-semibold">{view.toLocaleDateString('en-US', { month: 'long' })}
            <button type="button" aria-label="Previous year" onClick={() => setView(v => new Date(v.getFullYear() - 1, v.getMonth(), 1))} className="rounded px-0.5 text-ink-3 hover:bg-hover hover:text-ink">‹</button>
            <span className="tabular">{view.getFullYear()}</span>
            <button type="button" aria-label="Next year" onClick={() => setView(v => new Date(v.getFullYear() + 1, v.getMonth(), 1))} className="rounded px-0.5 text-ink-3 hover:bg-hover hover:text-ink">›</button>
          </span>
          <span className="flex gap-0.5">
            <button type="button" aria-label="Previous month" onClick={() => setView(v => new Date(v.getFullYear(), v.getMonth() - 1, 1))} className="grid h-6 w-6 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Next month" onClick={() => setView(v => new Date(v.getFullYear(), v.getMonth() + 1, 1))} className="grid h-6 w-6 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink"><ChevronRight className="h-4 w-4" /></button>
          </span>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-medium text-ink-3">{WEEK.map(w => <div key={w} className="py-1">{w}</div>)}</div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {days.map(d => {
            const s = iso(d), inMonth = d.getMonth() === view.getMonth(), sel = s === value, isToday = s === today, before = !!min && s < min;
            return (
              <button key={s} type="button" disabled={before} onClick={() => onPick(s)}
                className={cn('mx-auto grid h-8 w-8 place-items-center rounded-lg text-[12.5px] tabular transition-colors disabled:cursor-not-allowed disabled:opacity-30',
                  sel ? 'bg-navy-800 font-semibold text-white' : isToday ? 'bg-brand-50 font-semibold text-brand-700 hover:bg-brand-100' : inMonth ? 'text-ink hover:bg-hover' : 'text-ink-3/60 hover:bg-hover')}>
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
      {value && (
        <div className="flex items-center justify-between border-t border-line px-3 py-2">
          <span className="text-[12px] text-ink-3">{parse(value).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · <span className="text-ink-2">{fmtBs(adToBs(value))} BS</span></span>
          <button type="button" onClick={() => onPick(null)} className="text-[12px] font-medium text-ink-2 hover:text-ink">Clear</button>
        </div>
      )}
    </div>
  );
}

export function DatePicker({ value, onChange, placeholder = 'Pick a date', variant = 'input', disabled, tone, min, showBs = true, quick = true }: {
  value?: string | null; onChange: (d: string | null) => void; placeholder?: string; variant?: Variant | 'input'; disabled?: boolean; tone?: 'bad' | 'warn' | null; min?: string | null; showBs?: boolean; quick?: boolean;
}) {
  const p = usePicker();
  return (
    <>
      {variant === 'input' ? (
        <button ref={p.ref} type="button" disabled={disabled} aria-label={placeholder} onClick={p.toggle}
          className={cn('input flex items-center gap-2 text-left', p.open && 'border-brand-400 ring-4 ring-brand-100', !value && 'text-ink-3')}>
          <CalIcon className="h-4 w-4 shrink-0 text-ink-3" />
          <span className="flex-1 truncate">{value ? fmtDate(value, { weekday: 'short' }) : placeholder}</span>
          {value && showBs && <span className="hidden text-[11.5px] text-ink-3 sm:inline">{fmtBs(adToBs(value))}</span>}
        </button>
      ) : (
        <Trigger ref={p.ref} variant={variant} disabled={disabled} onClick={p.toggle} label={placeholder} empty={!value} active={p.open}
          className={cn(tone === 'bad' && 'text-[#dc2626]', tone === 'warn' && 'text-[#b45309]')}>
          <CalIcon className="h-3.5 w-3.5 shrink-0 opacity-70" /><span className="truncate">{value ? fmtDate(value, { weekday: 'short' }) : placeholder}</span>
        </Trigger>
      )}
      <Popover anchor={p.ref} open={p.open} onClose={p.close} width={264}>
        <Calendar value={value} min={min} quick={quick} onPick={d => { onChange(d); p.close(); }} />
      </Popover>
    </>
  );
}

/* =================== Time picker =================== */
const pad = (n: number) => String(n).padStart(2, '0');
/** "13:05" → "1:05 PM" */
export function fmtClock(v?: string | null) {
  if (!v) return '';
  const [h, m] = v.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Styled time picker (value "HH:MM", 24h). Hours, 5-minute steps, AM/PM, plus quick picks. */
export function TimePicker({ value, onChange, placeholder = 'Pick a time', clearable, label }: {
  value?: string | null; onChange: (v: string | null) => void; placeholder?: string; clearable?: boolean; label?: string;
}) {
  const p = usePicker();
  const [h24, m] = value ? value.split(':').map(Number) : [9, 0];
  const pm = h24 >= 12, h12 = ((h24 + 11) % 12) + 1;
  const set = (h12v: number, mv: number, pmv: boolean) => onChange(`${pad((h12v % 12) + (pmv ? 12 : 0))}:${pad(mv)}`);
  const now = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const quick: [string, string][] = [['9:00 AM', '09:00'], ['10:00 AM', '10:00'], ['5:00 PM', '17:00'], ['6:00 PM', '18:00']];
  const cell = (on: boolean) => cn('grid h-8 place-items-center rounded-lg text-[12.5px] tabular transition-colors', on ? 'bg-navy-800 font-semibold text-white' : 'text-ink hover:bg-hover');
  return (
    <>
      <button ref={p.ref} type="button" aria-label={label ?? placeholder} onClick={p.toggle}
        className={cn('input flex items-center gap-2 text-left', p.open && 'border-brand-400 ring-4 ring-brand-100', !value && 'text-ink-3')}>
        <Clock className="h-4 w-4 shrink-0 text-ink-3" />
        <span className="flex-1 truncate tabular">{value ? fmtClock(value) : placeholder}</span>
        {clearable && value && <span role="button" aria-label="Clear time" onClick={e => { e.stopPropagation(); onChange(null); }} className="grid h-5 w-5 place-items-center rounded text-ink-3 hover:bg-hover hover:text-ink"><X className="h-3.5 w-3.5" /></span>}
      </button>
      <Popover anchor={p.ref} open={p.open} onClose={p.close} width={284}>
        <div className="select-none">
          <div className="grid grid-cols-2 gap-1 border-b border-line p-2">
            <button type="button" onClick={() => { onChange(now()); p.close(); }} className="col-span-2 flex h-7 items-center justify-between rounded-md bg-brand-50 px-2 text-[12.5px] font-medium text-brand-700 hover:bg-brand-100">Now<span className="tabular">{fmtClock(now())}</span></button>
            {quick.map(([l, v]) => (
              <button key={v} type="button" onClick={() => { onChange(v); p.close(); }} className={cn('h-7 rounded-md px-2 text-left text-[12.5px] hover:bg-hover', value === v ? 'bg-hover font-medium text-ink' : 'text-ink-2')}>{l}</button>
            ))}
          </div>
          <div className="space-y-3 p-3">
            <div>
              <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">Hour</div>
              <div className="grid grid-cols-6 gap-1">{Array.from({ length: 12 }, (_, i) => i + 1).map(h => <button key={h} type="button" onClick={() => set(h, m, pm)} className={cell(!!value && h === h12)}>{h}</button>)}</div>
            </div>
            <div>
              <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">Minute</div>
              <div className="grid grid-cols-6 gap-1">{Array.from({ length: 12 }, (_, i) => i * 5).map(mm => <button key={mm} type="button" onClick={() => set(h12, mm, pm)} className={cell(!!value && mm === m)}>{pad(mm)}</button>)}</div>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-hover p-1">
              {[false, true].map(isPm => <button key={String(isPm)} type="button" onClick={() => set(h12, m, isPm)} className={cn('h-8 rounded-lg text-[12.5px] font-semibold', value && pm === isPm ? 'bg-white text-navy-900 shadow-xs' : 'text-ink-3')}>{isPm ? 'PM' : 'AM'}</button>)}
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-line px-3 py-2">
            <span className="text-[12px] text-ink-3">{value ? <>Selected <b className="text-ink tabular">{fmtClock(value)}</b></> : 'Nepal time'}</span>
            <button type="button" onClick={p.close} className="text-[12px] font-semibold text-brand-700 hover:underline">Done</button>
          </div>
        </div>
      </Popover>
    </>
  );
}
