import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Moneta — Bauhaus Economic Strategy Board Game',
  description:
    'Play Moneta, an online 3D & 2D strategic property board game featuring 19 curated maps, live auctions, option contracts, economic micro-insights, smart Bot AI, and voice chat.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&family=Jost:wght@500;600;700;800&display=swap"
        />
      </head>
      <body
        className="min-h-screen bg-[#f2eee3] text-[#141414] antialiased"
        style={{ fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
      >
        {children}
      </body>
    </html>
  );
}
