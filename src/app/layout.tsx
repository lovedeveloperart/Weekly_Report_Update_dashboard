import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Thai } from 'next/font/google';
import './globals.css';

const sans = IBM_Plex_Sans({ weight: ['400', '500', '600'], subsets: ['latin'], variable: '--font-ibm-plex-sans', display: 'swap' });
const thai = IBM_Plex_Sans_Thai({ weight: ['400', '500', '600'], subsets: ['thai', 'latin'], variable: '--font-ibm-plex-sans-thai', display: 'swap' });
const mono = IBM_Plex_Mono({ weight: ['400', '500', '600'], subsets: ['latin'], variable: '--font-ibm-plex-mono', display: 'swap' });

// The CSP nonce is per request, so nothing may be statically prerendered.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cadence',
  description: 'ระบบติดตามงานรายสัปดาห์ (Invite-Only)',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${sans.variable} ${thai.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
