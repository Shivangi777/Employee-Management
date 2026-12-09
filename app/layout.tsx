import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import { Toaster } from 'sonner';

export const metadata: Metadata = {
  title: { default: 'Staff Portal · Global Teams AI', template: '%s · GTeams Staff Portal' },
  description: 'Internal staff portal for Global Teams AI.',
  robots: { index: false, follow: false, nocache: true },
};
export const viewport: Viewport = { themeColor: '#0b2540' };

// Sets the .dark class before first paint, so there's no light-mode flash for people who chose dark.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('gteams-theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined; // dynamic rendering so the CSP nonce applies to every script
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {children}
        <Toaster position="bottom-right" richColors closeButton toastOptions={{ className: 'font-sans' }} />
      </body>
    </html>
  );
}
