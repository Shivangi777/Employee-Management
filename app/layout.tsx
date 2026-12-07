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

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers(); // dynamic rendering so the CSP nonce applies to every script
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="bottom-right" richColors closeButton toastOptions={{ className: 'font-sans' }} />
      </body>
    </html>
  );
}
