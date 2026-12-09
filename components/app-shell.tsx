'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, Bell, BriefcaseBusiness, CalendarCheck, CalendarDays, CalendarOff, CheckCheck, ChevronDown, CornerDownLeft, FileText, GraduationCap, KeyRound,
  LayoutDashboard, LogOut, Megaphone, Menu as MenuIcon, Plus, Receipt, Search, Settings, UserRound, Users, Wallet, X,
} from 'lucide-react';
import { useHr } from './hr-provider';
import { Avatar, Button, CategoryBadge, IconButton, Kbd, Menu, Popover, modKey } from './ui';
import { EmployeeForm } from './employee-form';
import { ApplyLeave } from './leave-apply';
import { ThemeToggle } from './theme-toggle';
import { IDLE_MINUTES } from '@/lib/constants';
import { cn, fmtDateTime, timeAgo } from '@/lib/utils';
import type { Category } from '@/lib/types';

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number };

/* ---------------- shell-level actions (open global modals) ---------------- */
const ShellCtx = createContext<{ addPerson: (c?: Category) => void; applyLeave: (employeeId?: string) => void } | null>(null);
export const useShell = () => useContext(ShellCtx)!;

export function AppShell({ children }: { children: React.ReactNode }) {
  const hr = useHr();
  const path = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [addCat, setAddCat] = useState<Category | null>(null);
  const [leaveFor, setLeaveFor] = useState<string | null | undefined>(undefined);
  useEffect(() => setMobileOpen(false), [path]);

  const pending = hr.db.leaves.filter(l => l.status === 'pending').length;
  const nav: { title?: string; items: NavItem[] }[] = hr.isAdmin ? [
    { items: [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
    { title: 'People', items: [
      { href: '/staff', label: 'Staff', icon: BriefcaseBusiness },
      { href: '/interns', label: 'AI Interns', icon: GraduationCap },
    ] },
    { title: 'Time off & pay', items: [
      { href: '/leave', label: 'Leave', icon: CalendarOff, badge: pending },
      { href: '/payroll', label: 'Payroll', icon: Wallet },
      { href: '/holidays', label: 'Holidays', icon: CalendarDays },
    ] },
    { title: 'Work', items: [
      { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
      { href: '/reports', label: 'Weekly reports', icon: FileText },
      { href: '/billing', label: 'Billing', icon: Receipt },
    ] },
    { title: 'Workspace', items: [
      { href: '/notices', label: 'Notices', icon: Megaphone },
      { href: '/accounts', label: 'Logins', icon: KeyRound },
      { href: '/activity', label: 'Activity', icon: Activity },
      { href: '/settings', label: 'Settings', icon: Settings },
    ] },
  ] : [
    { items: [
      { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
      { href: '/profile', label: 'My profile', icon: UserRound },
      { href: '/leave', label: 'My leave', icon: CalendarOff },
      { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
      { href: '/reports', label: 'Weekly report', icon: FileText },
      { href: '/billing', label: 'Billing', icon: Receipt },
      { href: '/holidays', label: 'Holidays', icon: CalendarDays },
      { href: '/notices', label: 'Notices', icon: Megaphone },
    ] },
  ];
  const flat = nav.flatMap(g => g.items);
  const isActive = (href: string) => path === href || path.startsWith(href + '/') || (href === '/staff' && path.startsWith('/people/') && hr.emp(path.split('/')[2])?.category === 'staff') || (href === '/interns' && path.startsWith('/people/') && hr.emp(path.split('/')[2])?.category === 'ai_intern');

  // Ctrl/⌘ K search · idle sign-out
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); hr.setPaletteOpen(true); }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [hr]);
  useIdleSignOut();

  const shell = useMemo(() => ({ addPerson: (c: Category = 'staff') => setAddCat(c), applyLeave: (id?: string) => setLeaveFor(id ?? null) }), []);
  const myName = hr.myEmployee?.full_name ?? hr.me.display_name;

  return (
    <ShellCtx.Provider value={shell}>
      <div className="min-h-screen">
        <aside className={cn('fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col border-r border-line bg-paper/95 backdrop-blur-xl transition-transform lg:translate-x-0',
          mobileOpen ? 'translate-x-0 shadow-modal' : '-translate-x-full')}>
          <div className="flex h-[72px] items-center justify-between px-5">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <Image src="/logo.png" alt="Global Teams AI" width={150} height={85} priority className="h-10 w-auto" />
              <span className="border-l border-line pl-2.5 text-[11px] leading-tight font-bold tracking-wider text-ink-3 uppercase">Staff<br />Portal</span>
            </Link>
            <IconButton className="lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-4 w-4" /></IconButton>
          </div>

          <nav className="thin-scroll flex-1 overflow-y-auto px-3 pt-2 pb-4">
            {nav.map((g, gi) => (
              <div key={gi} className={gi ? 'mt-6' : ''}>
                {g.title && <div className="mb-1.5 px-3 text-[11px] font-bold tracking-widest text-ink-3 uppercase">{g.title}</div>}
                <div className="space-y-0.5">
                  {g.items.map(({ href, label, icon: I, badge }) => {
                    const active = isActive(href);
                    return (
                      <Link key={href} href={href} className={cn('flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium transition-colors',
                        active ? 'bg-navy-900 text-white shadow-lift' : 'text-ink-2 hover:bg-hover hover:text-ink')}>
                        <I className={cn('h-[18px] w-[18px]', active ? 'text-brand-300' : 'text-ink-3')} />
                        <span className="flex-1">{label}</span>
                        {!!badge && <span className={cn('grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular', active ? 'bg-white/15 text-white' : 'bg-amber-100 text-amber-800')}>{badge}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-line p-3">
            <Menu align="left" width={220} trigger={open => (
              <button onClick={open} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-hover">
                <Avatar name={myName} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-ink">{myName}</span>
                  <span className="block truncate text-[11.5px] text-ink-3">{hr.isAdmin ? 'Administrator' : hr.myEmployee?.job_title || 'Team member'}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-3" />
              </button>
            )} items={[
              { label: 'My profile & password', icon: UserRound, onClick: () => router.push('/profile') },
              { divider: true, label: '' },
              { label: 'Sign out', icon: LogOut, onClick: () => (document.getElementById('signout-form') as HTMLFormElement | null)?.requestSubmit() },
            ]} />
            <form id="signout-form" action="/auth/signout" method="post" className="hidden" />
            <form id="idle-signout-form" action="/auth/signout?reason=idle" method="post" className="hidden" />
          </div>
        </aside>
        {mobileOpen && <div className="fixed inset-0 z-40 bg-black/20 lg:hidden" onClick={() => setMobileOpen(false)} />}

        <div className="lg:pl-[256px]">
          <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-xl">
            <div className="flex h-[72px] items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
              <IconButton className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><MenuIcon className="h-5 w-5" /></IconButton>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">Global Teams AI</div>
                <div className="truncate font-display text-[17px] font-bold text-ink sm:text-lg">{flat.find(n => isActive(n.href))?.label ?? (path.startsWith('/profile') ? 'My profile' : 'Staff Portal')}</div>
              </div>
              <div className="flex-1" />
              {hr.isAdmin && <>
                <button onClick={() => hr.setPaletteOpen(true)} aria-label="Search people"
                  className="hidden h-10 w-full max-w-xs items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 text-[13.5px] text-ink-3 transition-colors hover:border-line-strong hover:bg-paper md:flex">
                  <Search className="h-4 w-4" /><span className="flex-1 text-left">Search people…</span><Kbd>{modKey()} K</Kbd>
                </button>
                <IconButton className="md:hidden" onClick={() => hr.setPaletteOpen(true)} aria-label="Search"><Search className="h-4 w-4" /></IconButton>
              </>}
              <ThemeToggle />
              <NotificationBell />
              {hr.isAdmin
                ? <Button variant="primary" onClick={() => setAddCat(path.startsWith('/interns') ? 'ai_intern' : 'staff')}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Add person</span></Button>
                : hr.myEmployee && <Button variant="primary" onClick={() => setLeaveFor(null)}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Apply leave</span></Button>}
            </div>
          </header>
          <main className="px-3 pt-4 pb-24 sm:px-6 sm:pt-6 lg:px-8">
            {hr.error ? (
              <div className="surface mx-auto mt-10 max-w-md p-8 text-center">
                <h2 className="text-[15px]">Couldn&apos;t load the portal</h2>
                <p className="mt-2 text-[13px] text-ink-3">{hr.error}</p>
                <Button className="mt-5" onClick={() => hr.reload()}>Try again</Button>
              </div>
            ) : children}
          </main>
        </div>

        {hr.isAdmin && <CommandPalette onAdd={c => setAddCat(c)} />}
        {addCat && <EmployeeForm category={addCat} onClose={() => setAddCat(null)} onSaved={e => router.push('/people/' + e.id)} />}
        {leaveFor !== undefined && <ApplyLeave employeeId={leaveFor ?? hr.me.employee_id ?? undefined} onClose={() => setLeaveFor(undefined)} />}
      </div>
    </ShellCtx.Provider>
  );
}

/* ---------------- idle sign-out (HR data: 30 minutes) ---------------- */
function useIdleSignOut() {
  useEffect(() => {
    const KEY = 'gteams-staff-last-active';
    const limit = IDLE_MINUTES * 60 * 1000;
    let last = Date.now();
    const mark = () => { last = Date.now(); try { localStorage.setItem(KEY, String(last)); } catch { /* storage unavailable */ } };
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const;
    let throttle = 0;
    const onAct = () => { if (Date.now() - throttle > 5000) { throttle = Date.now(); mark(); } };
    events.forEach(e => window.addEventListener(e, onAct, { passive: true }));
    mark();
    const id = setInterval(() => {
      let shared = last;
      try { shared = Math.max(last, Number(localStorage.getItem(KEY)) || 0); } catch { /* ignore */ }
      if (Date.now() - shared > limit) (document.getElementById('idle-signout-form') as HTMLFormElement | null)?.requestSubmit();
    }, 30000);
    return () => { clearInterval(id); events.forEach(e => window.removeEventListener(e, onAct)); };
  }, []);
}

/* ---------------- notifications ---------------- */
function NotificationBell() {
  const hr = useHr();
  const router = useRouter();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const list = hr.db.notifications.filter(n => tab === 'all' || !n.read_at);
  const width = typeof window === 'undefined' ? 380 : Math.min(380, window.innerWidth - 16);
  const tone = (k: string) => k === 'leave_approved' ? 'bg-emerald-500' : k === 'leave_rejected' ? 'bg-red-500' : k === 'notice' ? 'bg-navy-800' : 'bg-amber-500';
  return (
    <>
      <IconButton ref={ref} onClick={() => setOpen(o => !o)} aria-label={`Notifications${hr.unread ? ` (${hr.unread} unread)` : ''}`} className="relative h-9 w-9">
        <Bell className="h-[18px] w-[18px]" />
        {hr.unread > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#dc2626] px-1 text-[10px] font-semibold text-white tabular">{hr.unread > 99 ? '99+' : hr.unread}</span>}
      </IconButton>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={width} align="end">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <h3 className="text-[13.5px]">Notifications</h3>
          <div className="ml-2 flex rounded-md bg-hover p-0.5 text-[12px]">
            {(['all', 'unread'] as const).map(k => (
              <button key={k} onClick={() => setTab(k)} className={cn('h-6 rounded-[5px] px-2 capitalize', tab === k ? 'bg-paper font-medium text-ink shadow-xs' : 'text-ink-3')}>{k}{k === 'unread' && hr.unread ? ` ${hr.unread}` : ''}</button>
            ))}
          </div>
          <button disabled={!hr.unread} onClick={() => hr.markRead()} className="ml-auto flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink disabled:opacity-40"><CheckCheck className="h-3.5 w-3.5" />Mark all read</button>
        </div>
        <div className="thin-scroll max-h-[min(460px,70vh)] overflow-y-auto">
          {!list.length && <p className="px-4 py-10 text-center text-[13px] text-ink-3">{tab === 'unread' ? 'You’re all caught up.' : hr.isAdmin ? 'Leave requests and changes will show up here.' : 'Leave decisions and notices will show up here.'}</p>}
          {list.map(n => (
            <button key={n.id} onClick={() => { hr.markRead([n.id]); setOpen(false); if (n.link?.startsWith('/')) router.push(n.link); }}
              className={cn('flex w-full gap-3 border-b border-line px-3 py-2.5 text-left last:border-0 hover:bg-hover', !n.read_at && 'bg-brand-50/50')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', tone(n.kind))} />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-[13px] leading-snug', n.read_at ? 'text-ink-2' : 'font-semibold text-ink')}>{n.title}</span>
                {n.body && <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-ink-3">{n.body}</span>}
                <span className="mt-0.5 block text-[11.5px] text-ink-3" title={fmtDateTime(n.created_at)}>{timeAgo(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}

/* ---------------- command palette (admin) ---------------- */
type Item = { id: string; group: string; label: string; sub?: string; icon: React.ReactNode; right?: React.ReactNode; run: () => void };
function CommandPalette({ onAdd }: { onAdd: (c: Category) => void }) {
  const hr = useHr();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const open = hr.paletteOpen;
  const close = () => { hr.setPaletteOpen(false); setQ(''); };
  const items = useMemo<Item[]>(() => {
    if (!open) return [];
    const s = q.trim().toLowerCase();
    const go = (href: string) => () => { router.push(href); close(); };
    const people: Item[] = hr.db.employees
      .map(e => {
        const hay = [e.full_name, e.employee_code, e.job_title, e.phone, e.bank_name, e.client_company, e.email].join(' ').toLowerCase();
        return { e, score: !s ? 1 : e.full_name.toLowerCase().startsWith(s) ? 3 : hay.includes(s) ? 2 : 0 };
      })
      .filter(x => x.score).sort((a, b) => b.score - a.score || a.e.full_name.localeCompare(b.e.full_name)).slice(0, s ? 30 : 6)
      .map(({ e }) => ({ id: e.id, group: s ? 'People' : 'People', label: e.full_name, sub: [e.employee_code, e.job_title].filter(Boolean).join(' · '),
        icon: <Avatar name={e.full_name} size={20} />, right: <CategoryBadge category={e.category} />, run: go('/people/' + e.id) }));
    const actions: Item[] = [
      { id: 'add-s', group: 'Actions', label: 'Add staff member', icon: <Plus className="h-4 w-4" />, run: () => { close(); onAdd('staff'); } },
      { id: 'add-i', group: 'Actions', label: 'Add AI intern', icon: <Plus className="h-4 w-4" />, run: () => { close(); onAdd('ai_intern'); } },
      { id: 'g-dash', group: 'Go to', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, run: go('/dashboard') },
      { id: 'g-staff', group: 'Go to', label: 'Staff', icon: <BriefcaseBusiness className="h-4 w-4" />, run: go('/staff') },
      { id: 'g-int', group: 'Go to', label: 'AI Interns', icon: <GraduationCap className="h-4 w-4" />, run: go('/interns') },
      { id: 'g-leave', group: 'Go to', label: 'Leave', icon: <CalendarOff className="h-4 w-4" />, run: go('/leave') },
      { id: 'g-pay', group: 'Go to', label: 'Payroll', icon: <Wallet className="h-4 w-4" />, run: go('/payroll') },
      { id: 'g-att', group: 'Go to', label: 'Attendance', icon: <CalendarCheck className="h-4 w-4" />, run: go('/attendance') },
      { id: 'g-rep', group: 'Go to', label: 'Weekly reports', icon: <FileText className="h-4 w-4" />, run: go('/reports') },
      { id: 'g-bill', group: 'Go to', label: 'Billing', icon: <Receipt className="h-4 w-4" />, run: go('/billing') },
      { id: 'g-hol', group: 'Go to', label: 'Holidays', icon: <CalendarDays className="h-4 w-4" />, run: go('/holidays') },
      { id: 'g-acc', group: 'Go to', label: 'Logins', icon: <KeyRound className="h-4 w-4" />, run: go('/accounts') },
      { id: 'g-users', group: 'Go to', label: 'Notices', icon: <Users className="h-4 w-4" />, run: go('/notices') },
    ].filter(i => !s || i.label.toLowerCase().includes(s));
    return [...people, ...actions];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, q, hr.db.employees]);
  useEffect(() => setHi(0), [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' }); }, [hi]);
  if (!open) return null;
  let lastGroup = '';
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-start justify-center bg-navy-950/35 p-4 pt-[14vh] backdrop-blur-[2px]" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label="Search" className="w-full max-w-[620px] animate-in overflow-hidden rounded-2xl bg-paper shadow-modal"
        onKeyDown={e => {
          if (e.key === 'Escape') { e.preventDefault(); close(); }
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(items.length - 1, h + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
          if (e.key === 'Enter') { e.preventDefault(); items[hi]?.run(); }
        }}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 text-ink-3" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name, code, phone, bank, client…" aria-label="Search"
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
          <span className="rounded border border-line px-1.5 text-[11px] text-ink-3">Esc</span>
        </div>
        <div ref={listRef} className="thin-scroll max-h-[420px] overflow-y-auto p-1.5">
          {items.map((it, i) => {
            const header = it.group !== lastGroup ? (lastGroup = it.group) : null;
            return (
              <div key={it.id}>
                {header && <div className="px-2.5 pt-2.5 pb-1 text-[11.5px] font-medium text-ink-3">{header}</div>}
                <button data-i={i} onMouseMove={() => setHi(i)} onClick={it.run} className={cn('flex h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left', hi === i && 'bg-brand-50')}>
                  <span className="grid w-5 shrink-0 place-items-center text-ink-3">{it.icon}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{it.label}</span>
                  {it.sub && <span className="hidden shrink-0 truncate text-[12px] text-ink-3 sm:block">{it.sub}</span>}
                  {it.right}
                  {hi === i && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-ink-3" />}
                </button>
              </div>
            );
          })}
          {!items.length && <div className="py-10 text-center text-[13px] text-ink-3">Nothing matches “{q}”.</div>}
        </div>
      </div>
    </div>, document.body);
}
