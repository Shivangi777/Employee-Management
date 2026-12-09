'use client';
import { useEffect, useState } from 'react';
import { Laptop, Moon, Sun } from 'lucide-react';
import { IconButton, Menu } from './ui';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'gteams-theme';

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

/** Light / Dark / System toggle. The actual class is set before paint by the inline script in layout.tsx — this just lets the person change it. */
export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>('system');

  useEffect(() => {
    const stored = (localStorage.getItem(KEY) as ThemeChoice | null) ?? 'system';
    setChoice(stored);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if ((localStorage.getItem(KEY) as ThemeChoice | null ?? 'system') === 'system') apply('system'); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const set = (c: ThemeChoice) => {
    setChoice(c);
    localStorage.setItem(KEY, c);
    apply(c);
  };

  const Icon = choice === 'dark' ? Moon : choice === 'light' ? Sun : Laptop;
  const options: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Laptop },
  ];

  return (
    <Menu align="right" width={160} trigger={open => (
      <IconButton onClick={open} aria-label={`Theme: ${choice}`} className="h-9 w-9"><Icon className="h-[18px] w-[18px]" /></IconButton>
    )} items={options.map(o => ({
      label: o.label, icon: o.icon, hint: choice === o.value ? '✓' : undefined, onClick: () => set(o.value),
    }))} />
  );
}
