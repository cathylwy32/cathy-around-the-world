'use client'

import { Check, ExternalLink, Heart, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { currentStickerPageKey, getStickerPages, resolveRouteTrip } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'
import { StickerLibraryPanel } from './StickerLibraryPanel'

export function StickerDrawer() {
  const pathname = usePathname()
  const router = useRouter()
  const { trips, settings, stickerEditOpen, setStickerEditOpen, setSelectedStickerId, setStickersLockedForPage, currentTripDay } = useTrips()

  if (!stickerEditOpen || pathname.endsWith('/studio')) return null

  const trip = resolveRouteTrip(pathname, trips, settings.activeTripId)
  if (!trip) return null

  const targetPage = currentStickerPageKey(pathname, trip, currentTripDay)
  const pageLabel = getStickerPages(trip.id, trip.dailyItinerary.length).find((item) => item.path === targetPage)?.label || pathname

  const finishAndLock = () => {
    setStickersLockedForPage(trip.id, targetPage, true)
    setSelectedStickerId(null)
    setStickerEditOpen(false)
  }

  return (
    <aside className="sticker-drawer" aria-label="貼貼紙工具列">
      <div className="sticker-drawer-head">
        <div>
          <span className="eyebrow">STICKER MODE</span>
          <h3><Heart size={14} fill="currentColor" /> 貼貼紙 · {pageLabel}</h3>
          <p>拖曳圖片到畫面上自由擺放、縮放旋轉，按「固定貼圖」即鎖定保存。</p>
        </div>
        <button
          type="button"
          className="mini-action"
          onClick={() => {
            setSelectedStickerId(null)
            setStickerEditOpen(false)
          }}
          aria-label="關閉貼貼紙模式"
        >
          <X size={16} />
        </button>
      </div>

      <StickerLibraryPanel trip={trip} targetPage={targetPage} compact />

      <div className="sticker-drawer-footer">
        <button
          type="button"
          className="button ghost"
          onClick={() => {
            setStickerEditOpen(false)
            router.push(`/trip/${trip.id}/studio?page=${encodeURIComponent(targetPage)}`)
          }}
        >
          <ExternalLink size={14} />完整工作室
        </button>
        <button type="button" className="button primary" onClick={finishAndLock}>
          <Check size={15} />固定貼圖
        </button>
      </div>
    </aside>
  )
}
