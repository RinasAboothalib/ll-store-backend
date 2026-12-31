import type { Metadata, Viewport } from 'next';
import { DM_Sans, Inter, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'LL Shop Online shop — Admin',
  description:
    'Mobile-optimized admin dashboard matched to LL Shop Online shop for managing products, photography uploads, categories, collections, LKR pricing, and WhatsApp store details.',
  icons: {
    icon: '/images/ll_shop_logo.jpg',
    apple: '/images/ll_shop_logo.jpg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#F8FAFC] text-[#0F172B] antialiased selection:bg-[#0F172B] selection:text-white">
        {children}
      </body>
    </html>
  );
}
