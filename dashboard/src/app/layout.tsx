import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Project Replay — Distributed Tracing & Observability',
  description: 'Interactive distributed trace explorer, waterfall timeline, and log inspector.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090e1a] text-slate-100 antialiased selection:bg-blue-500/30 selection:text-blue-200">
        {children}
      </body>
    </html>
  );
}
