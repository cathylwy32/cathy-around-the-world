'use client'

import { Heart } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { normalizeStudioTargetPage, pageKeyToRoute, resolveRouteTrip } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'

export function StickerHeartButton({ inline = false }: { inline?: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const { trips, settings, stickerEditOpen, setStickerEditOpen, setSelectedStickerId, studioTargetPage } = useTrips()
  const trip = resolveRouteTrip(pathname, trips, settings.activeTripId)
  if (!trip) return null

  const isStudio = pathname.endsWith('/studio')
  const active = isStudio || stickerEditOpen

  const handleClick = () => {
    if (isStudio) {
      const urlPage = new URLSearchParams(window.location.search).get('page')
      router.push(pageKeyToRoute(studioTargetPage || normalizeStudioTargetPage(urlPage, trip.id, trip.dailyItinerary.length)))
      return
    }
    if (stickerEditOpen) setSelectedStickerId(null)
    setStickerEditOpen(!stickerEditOpen)
  }

  return (
    <button
      type="button"
      className={`sticker-heart-button ${inline ? 'inline' : ''} ${active ? 'active' : ''}`}
      onClick={handleClick}
      aria-label={isStudio ? '回到原頁面' : stickerEditOpen ? '完成貼貼紙' : '開啟貼貼紙模式'}
      title={isStudio ? '回到原頁面' : stickerEditOpen ? '完成貼貼紙' : '貼貼紙'}
    >
      <Heart size={inline ? 17 : 19} fill="currentColor" />
    </button>
  )
}
