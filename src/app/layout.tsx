import type { Metadata, Viewport } from 'next';
import { Caveat, Chakra_Petch, Poppins } from 'next/font/google';
import './globals.css';

const head = Chakra_Petch({ weight: ['600', '700'], subsets: ['latin'], variable: '--font-head' });
const body = Poppins({ weight: ['400', '500', '600'], subsets: ['latin'], variable: '--font-body' });
const script = Caveat({ weight: '600', subsets: ['latin'], variable: '--font-script' });

export const metadata: Metadata = { title: 'Feedback – Skillage Academy', robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#fff9e7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${head.variable} ${body.variable} ${script.variable}`}>
      <body>{children}</body>
    </html>
  );
}
