import type { Metadata } from 'next'
import './globals.css'
import '@/components/new-features.css'
import { AppShell } from '@/components/AppShell'
import { TripProvider } from '@/lib/store'

export const metadata: Metadata = { title: 'Cathy 漫遊世界｜把旅行留給值得記住的日子', description: 'Cathy 漫遊世界的旅程規劃與旅行筆記。' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-Hant"><body><TripProvider><AppShell>{children}</AppShell></TripProvider></body></html>
}
