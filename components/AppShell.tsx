'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, BriefcaseBusiness, CalendarDays, ChevronRight, CircleDollarSign, ClipboardList, Home, ImagePlus, Link2, Menu, Plane, ShoppingBag, Sparkles, TentTree, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { tripDayPageKey } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'
import { BackgroundWeatherPicker, WeatherBackground } from './WeatherBackground'
import { TripPicker } from './TripPicker'
import { StickerHeartButton } from './StickerHeartButton'
import { GlobalStickerOverlay } from './GlobalStickerOverlay'
import { StickerDrawer } from './StickerDrawer'

const navItems = [
  { href: '/', label: '首頁', caption: '我的旅程', icon: Home },
  { href: '/trip/tokyo-sakura-2026', label: '行程規劃', caption: '每日時間線', icon: CalendarDays },
  { href: '/budget', label: '預算追蹤', caption: '花費總覽', icon: CircleDollarSign },
  { href: '/reservations', label: '預約管理', caption: '票券與住宿', icon: ClipboardList },
  { href: '/shopping', label: '購物清單', caption: '待買與已買', icon: ShoppingBag },
  { href: '/share', label: '分享與角色', caption: '旅伴權限', icon: Link2 },
  { href: '/trip-studio', label: '貼紙工作室', caption: '上傳與排版', icon: ImagePlus },
  { href: '/toolbox', label: '旅行工具', caption: '出發前準備', icon: BriefcaseBusiness },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(), router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const { trips, settings, storageWarning, currentTripDay } = useTrips()
  const activeTrip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const rootStyle = { '--theme': settings.themeColor, '--app-font-size': `${settings.fontSize}px` } as React.CSSProperties
  const activeDay = activeTrip && currentTripDay && currentTripDay.tripId === activeTrip.id ? currentTripDay.day : 1
  const targetFor = (href: string) => href === '/trip/tokyo-sakura-2026' ? (activeTrip ? `/trip/${activeTrip.id}?day=${activeDay}` : '/') : href === '/trip-studio' ? (activeTrip ? `/trip/${activeTrip.id}/studio?page=${encodeURIComponent(tripDayPageKey(activeTrip.id, activeDay))}` : '/') : href
  const nav = (mobile = false) => navItems.map(({ href, label, caption, icon: Icon }) => { const active = href === '/' ? pathname === '/' : href === '/trip-studio' ? pathname.endsWith('/studio') : href === '/trip/tokyo-sakura-2026' ? pathname.startsWith('/trip/') && !pathname.endsWith('/studio') : pathname.startsWith(href); return <button key={label} className={`nav-item ${active ? 'active' : ''}`} onClick={() => { if (mobile) setMenuOpen(false); router.push(targetFor(href)) }}><span className="nav-icon"><Icon size={18} /></span><span className="nav-copy"><b>{label}</b><small>{caption}</small></span>{!mobile && active && <ChevronRight size={16} className="nav-arrow" />}</button> })
  return <div className="app-shell" data-font-size={settings.fontSize} style={rootStyle}><WeatherBackground /><GlobalStickerOverlay /><StickerDrawer /><aside className="sidebar"><div className="brand" onClick={() => router.push('/')} role="button" tabIndex={0} aria-label="回到首頁" onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); router.push('/') } }}><span className="brand-mark"><Plane size={20} strokeWidth={2.2} /></span><span><strong>Cathy 漫遊世界</strong><small>CATHY AROUND THE WORLD</small></span></div><div className="side-section-label">旅程空間</div><TripPicker /><nav className="side-nav">{nav()}</nav><div className="sidebar-spacer" /><div className="side-tip"><div className="tip-spark"><Sparkles size={16} /></div><strong>把旅行留給<br />值得記住的日子</strong><p>整理好路線，出發就會變得很輕。</p><button onClick={() => router.push('/toolbox')}>檢查行前清單 <ArrowRight size={14} /></button></div><BackgroundWeatherPicker compact /><div className="sidebar-footer"><span className="status-dot" />資料已儲存至此裝置</div></aside><header className="mobile-header"><button className="icon-button" onClick={() => setMenuOpen(true)} aria-label="開啟選單" aria-expanded={menuOpen}><Menu size={22} /></button><div className="mobile-brand"><span className="brand-mark"><Plane size={17} /></span><strong>Cathy 漫遊世界</strong></div></header><AnimatePresence>{menuOpen && <><motion.div className="mobile-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuOpen(false)} /><motion.div className="mobile-drawer" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', damping: 25 }}><div className="drawer-top"><div className="mobile-brand"><span className="brand-mark"><Plane size={17} /></span><strong>Cathy 漫遊世界</strong></div><button className="icon-button" onClick={() => setMenuOpen(false)} aria-label="關閉選單"><X size={20} /></button></div><div className="side-section-label">旅程空間</div><TripPicker />{nav(true)}<BackgroundWeatherPicker compact /><div className="drawer-note"><TentTree size={22} /><strong>出發前，先讓心情<br />留一點空白。</strong></div></motion.div></>}</AnimatePresence><main className="main-content"><StickerHeartButton />{storageWarning && <div className="storage-warning" role="alert">{storageWarning}</div>}{children}</main></div>
}
