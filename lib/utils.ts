import clsx, { type ClassValue } from 'clsx';
import NepaliDate from 'nepali-date-converter';
import { AVATAR_COLORS } from './constants';

export const cn = (...c: ClassValue[]) => clsx(c);

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayStr = () => iso(new Date());
export const parseDate = (s: string) => new Date(s + 'T00:00:00');

export function fmtDate(d?: string | null, opts: Intl.DateTimeFormatOptions = {}) {
  if (!d) return '';
  const dt = d.length === 10 ? parseDate(d) : new Date(d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...opts });
}
export function fmtDateTime(d?: string | null) {
  return d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
}
export function timeAgo(isoStr?: string | null) {
  if (!isoStr) return '';
  const s = (Date.now() - new Date(isoStr).getTime()) / 1000;
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
  return fmtDate(isoStr);
}
export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/* ---------- money ---------- */
export function npr(n?: number | null, compact = false) {
  if (n == null) return '—';
  if (compact && n >= 1000) return `Rs ${(n / 1000).toLocaleString('en-IN', { maximumFractionDigits: 1 })}K`;
  return `Rs ${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/* ---------- Nepali (Bikram Sambat) dates ---------- */
export const BS_MONTHS = ['Baisakh', 'Jestha', 'Ashar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
/** "2026-05-15" (AD) → "2083-02-01" (BS) */
export function adToBs(ad?: string | null): string | null {
  if (!ad) return null;
  try {
    const nd = new NepaliDate(parseDate(ad));
    return `${nd.getYear()}-${String(nd.getMonth() + 1).padStart(2, '0')}-${String(nd.getDate()).padStart(2, '0')}`;
  } catch { return null; }
}
/** "2083-02-01" (BS) → "2026-05-15" (AD) */
export function bsToAd(bs?: string | null): string | null {
  if (!bs || !/^\d{4}-\d{2}-\d{2}$/.test(bs)) return null;
  try {
    const [y, m, d] = bs.split('-').map(Number);
    return iso(new NepaliDate(y, m - 1, d).toJsDate());
  } catch { return null; }
}
/** "2083-02-01" → "Jestha 1, 2083" */
export function fmtBs(bs?: string | null) {
  if (!bs) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bs);
  if (!m) return bs;
  return `${BS_MONTHS[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}, ${m[1]}`;
}

/* ---------- people ---------- */
export function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
export function colorFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
export function fmtPhone(p?: string | null) {
  if (!p) return '';
  const d = p.replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3)}` : p;
}
export function mask(v?: string | null, keep = 4) {
  if (!v) return '';
  return v.length <= keep ? v : '•'.repeat(Math.min(8, v.length - keep)) + v.slice(-keep);
}
export function tenure(start?: string | null, end?: string | null) {
  if (!start) return '';
  const a = parseDate(start), b = end ? parseDate(end) : new Date();
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months--;
  if (months < 0) return 'Starts ' + fmtDate(start);
  if (months < 1) return 'Less than a month';
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} yr${y > 1 ? 's' : ''}`, m && `${m} mo`].filter(Boolean).join(' ');
}

/* ---------- leave ---------- */
export function businessDays(start: string, end: string, half: boolean, holidays: Set<string>) {
  if (!start || !end || end < start) return 0;
  const isWork = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !holidays.has(iso(d));
  if (half) return isWork(parseDate(start)) ? 0.5 : 0;
  let n = 0;
  for (let d = parseDate(start); iso(d) <= end; d.setDate(d.getDate() + 1)) if (isWork(d)) n++;
  return n;
}
export const overlaps = (a1: string, a2: string, b1: string, b2: string) => a1 <= b2 && b1 <= a2;
export function rangeLabel(a: string, b: string) {
  if (a === b) return fmtDate(a, { weekday: 'short' });
  const A = parseDate(a), B = parseDate(b);
  const sameYear = A.getFullYear() === B.getFullYear();
  return `${A.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })} – ${fmtDate(b)}`;
}

/* ---------- company time (Nepal) ---------- */
export const COMPANY_TZ = 'Asia/Kathmandu';
/** Today's date in Nepal, as YYYY-MM-DD — the same day the server uses for attendance. */
export function companyToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: COMPANY_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
export function addDays(s: string, n: number) {
  const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d);
}
/** Monday of the week that contains the given date. */
export function weekStartOf(s: string) {
  const d = parseDate(s);
  return addDays(s, -((d.getDay() + 6) % 7));
}
export function fmtTime(d?: string | null) {
  return d ? new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: COMPANY_TZ }) : '';
}
export function fmtWeek(monday: string) {
  const end = addDays(monday, 6);
  return rangeLabel(monday, end);
}
/** Hours between two timestamps, e.g. 7.42 */
export function hoursBetween(a?: string | null, b?: string | null) {
  if (!a || !b) return 0;
  return Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 3600000);
}
/** 7.42 → "7h 25m" */
export function fmtHours(h: number) {
  if (!h) return '0h';
  const mins = Math.round(h * 60);
  const hh = Math.floor(mins / 60), mm = mins % 60;
  return [hh && `${hh}h`, mm && `${mm}m`].filter(Boolean).join(' ') || '0h';
}
export function fmtBytes(n?: number | null) {
  if (n == null) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ---------- CSV ---------- */
/** textCols: columns of long digit strings (account / PAN numbers) that Excel must keep as text, leading zeros included */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][], textCols: number[] = []) {
  const esc = (v: unknown, col: number, row: number) => {
    let s = v == null ? '' : String(v);
    if (row > 0 && textCols.includes(col) && /^\d+$/.test(s)) return `="${s}"`;
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = rows.map((r, ri) => r.map((v, ci) => esc(v, ci, ri)).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
