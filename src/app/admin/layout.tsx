import type { Metadata } from 'next';
import '../admin.css';

export const metadata: Metadata = { title: 'Feedback admin – Skillage Academy' };
export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }: { children: React.ReactNode }) { return children; }
