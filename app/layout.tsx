import type { Metadata, Viewport } from 'next'
import './globals.css'
import '@/components/new-features.css'
import { AppShell } from '@/components/AppShell'
import { TripProvider } from '@/lib/store'
import { PwaRegister } from '@/components/PwaHome'

export const metadata: Metadata = {
  title: 'Cathy 漫遊世界｜把旅行留給值得記住的日子',
  description: 'Cathy 漫遊世界的旅程規劃與旅行筆記。',
  applicationName: 'Cathy 漫遊世界',
  appleWebApp: { capable: true, title: 'Cathy 漫遊世界', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/icons/icon-192-v2.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512-v2.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon-v2.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = { themeColor: '#bc002d', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-Hant"><body><TripProvider><PwaRegister /><AppShell>{children}</AppShell></TripProvider></body></html>
}
