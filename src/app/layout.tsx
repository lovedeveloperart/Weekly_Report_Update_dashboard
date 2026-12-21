import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Thai } from 'next/font/google';
import './globals.css';

const plexSans = IBM_Plex_Sans({ weight: ['400', '500', '600'], subsets: ['latin'], variable: '--font-ibm-plex-sans', display: 'swap' });
const plexThai = IBM_Plex_Sans_Thai({
  weight: ['400', '500', '600'],
  subsets: ['thai', 'latin'],
  variable: '--font-ibm-plex-sans-thai',
  display: 'swap',
});
const plexMono = IBM_Plex_Mono({ weight: ['400', '500', '600'], subsets: ['latin'], variable: '--font-ibm-plex-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Cadence', template: '%s · Cadence' },
  robots: { index: false, follow: false, nocache: true },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading request headers makes every page dynamic, so Next.js stamps the middleware's per-request
  // CSP nonce on its scripts. Statically prerendered pages would ship without a nonce and be blocked.
  await headers();
  return (
    <html lang="th" className={`${plexSans.variable} ${plexThai.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
