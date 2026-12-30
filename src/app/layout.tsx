import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Tycoon Atlas — Global 3D Property Board Game',
  description:
    'Play online 3D isometric board game with 19 maps, 20 historical tycoons, 24 global events, live auctions, smart economic Bot AI, and voice chat.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap"
        />
      </head>
      <body
        className="min-h-screen bg-[#070b14] text-slate-100 antialiased"
        style={{ fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
      >
        {children}
      </body>
    </html>
  );
}
