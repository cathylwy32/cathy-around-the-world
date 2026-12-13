'use client'

import { ArrowLeft, Check, ExternalLink, ImagePlus, Lock, Trash2, Unlock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { StickerLibraryPanel } from '@/components/StickerLibraryPanel'
import { isSharedReadOnly } from '@/lib/shared-trip'
import { stickerImageSrc } from '@/lib/shared-sync'
import { getStickerPages, normalizeStudioTargetPage, pageKeyToRoute, parseTripPageKey, resolveStickerLayout, stickerDeviceForWidth, stickerPageKeyMatches, tripDayPageKey } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'

export default function StudioPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const { getTrip, setStudioTargetPage, setStickerEditOpen, setStickersLockedForPage, setSelectedStickerId, selectedStickerId, updateSticker, deleteSticker, currentTripDay } = useTrips()
  const trip = getTrip(params.id)
  const [targetPage, setTargetPage] = useState(tripDayPageKey(params.id, 1))
  // Phone/desktop sticker layouts are saved separately; the studio
  // follows whichever device it is opened on (<=700px = phone layout).
  const [pageWidth, setPageWidth] = useState(1100)
  useEffect(() => {
    const measure = () => setPageWidth(document.documentElement.clientWidth || window.innerWidth)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const stickerDevice = stickerDeviceForWidth(pageWidth)

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('page')
    // No explicit page: default to the day last viewed on the trip page
    // (e.g. opening the studio from the sidebar while on Day 2).
    const initialPage = param
      ? normalizeStudioTargetPage(param, params.id)
      : currentTripDay && currentTripDay.tripId === params.id
        ? tripDayPageKey(params.id, currentTripDay.day)
        : tripDayPageKey(params.id, 1)
    setTargetPage(initialPage)
    setStudioTargetPage(initialPage)
    return () => {
      setStudioTargetPage(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, setStudioTargetPage])

  // Clamp the target day to the trip's real day count once known.
  const dayCount = trip?.dailyItinerary.length || 0
  useEffect(() => {
    if (!dayCount) return
    const parsed = parseTripPageKey(targetPage)
    if (parsed && parsed.tripId === params.id && parsed.day > dayCount) {
      const clamped = tripDayPageKey(params.id, dayCount)
      setTargetPage(clamped)
      setStudioTargetPage(clamped)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayCount, params.id, targetPage])

  if (!trip) {
    return (
      <div className="page-wrap">
        <div className="empty-state"><h3>找不到這趟旅程</h3></div>
      </div>
    )
  }

  const readOnly = isSharedReadOnly(trip)
  const pageOptions = getStickerPages(trip.id, trip.dailyItinerary.length)
  const currentOptionExists = pageOptions.some((item) => item.path === targetPage)
  const placed = trip.stickers.filter((sticker) => sticker.kind !== 'library' && stickerPageKeyMatches(sticker.pageKey, targetPage))

  const handlePageChange = (nextPage: string) => {
    setTargetPage(nextPage)
    setStudioTargetPage(nextPage)
    setSelectedStickerId(null)
  }

  const lockAndReturn = () => {
    if (!readOnly) setStickersLockedForPage(trip.id, targetPage, true)
    setSelectedStickerId(null)
    router.push(pageKeyToRoute(targetPage))
  }

  const openLivePageEditor = () => {
    setSelectedStickerId(null)
    setStickerEditOpen(true)
    router.push(pageKeyToRoute(targetPage))
  }

  return (
    <div className="page-wrap">
      <div className="detail-top">
        <button type="button" className="back-link" onClick={() => router.push(pageKeyToRoute(targetPage))}>
          <ArrowLeft size={15} />回到目前頁面
        </button>
      </div>

      <header className="page-header">
        <div>
          <span className="eyebrow">TRIP STUDIO</span>
          <h1>旅程貼貼紙</h1>
          <p>從右側拖曳或點「貼到此頁」自由擺放、縮放與旋轉；完成後按「固定貼圖並返回」即可鎖定保存。</p>
        </div>
        <div className="header-actions">
          <button type="button" className="button ghost" onClick={openLivePageEditor}>
            <ExternalLink size={15} />去該頁直接對位
          </button>
          <button type="button" className="button primary" onClick={lockAndReturn}>
            <Lock size={15} />{readOnly ? '返回' : '固定貼圖並返回'}
          </button>
        </div>
      </header>

      <div className="global-studio-layout">
        <section className="panel studio-instructions">
          <div className="studio-target-bar">
            <label className="studio-page-select">
              <span>裝飾目標頁面</span>
              <select value={targetPage} onChange={(event) => handlePageChange(event.target.value)}>
                {pageOptions.map((option) => (
                  <option key={option.path} value={option.path}>{option.label}</option>
                ))}
                {!currentOptionExists && <option value={targetPage}>目前頁面</option>}
              </select>
            </label>
            <div className="studio-placement-count">
              <Check size={15} />此頁已加入 {placed.length} 張貼紙
            </div>
          </div>

          {placed.length ? (
            <div className="studio-canvas">
              <div className="studio-canvas-head">
                <h2>自由貼貼紙畫布</h2>
                <p>呢一頁嘅貼紙整齊排列喺下面，撳一張可以選取、固定或者刪除；想睇實際頁面排版，按右上角「去該頁直接對位」。手機版同電腦版貼紙位置分開儲存，而家編輯緊{stickerDevice === 'mobile' ? '手機版' : '電腦版'}位置，唔會影響另一邊。</p>
              </div>
              <div className="studio-canvas-grid">
                {[...placed].sort((a, b) => a.zIndex - b.zIndex).map((sticker) => (
                  <div
                    key={sticker.id}
                    className={`studio-canvas-tile ${selectedStickerId === sticker.id ? 'selected' : ''}`}
                    onClick={() => setSelectedStickerId(sticker.id)}
                    title={sticker.name}
                  >
                    <div className="studio-canvas-thumb">
                      <img src={stickerImageSrc(trip, sticker)} alt={sticker.name} draggable={false} loading="lazy" decoding="async" />
                    </div>
                    <span className="studio-canvas-name">{sticker.name}</span>
                    <span className="studio-canvas-name">{stickerDevice === 'mobile' ? '手機版' : '電腦版'} {Math.round(resolveStickerLayout(sticker, stickerDevice, pageWidth).width)}px</span>
                    {!readOnly && (
                    <div className="studio-canvas-actions">
                      <button
                        type="button"
                        className="mini-action"
                        title={sticker.locked ? '解鎖貼紙' : '固定貼紙'}
                        aria-label={sticker.locked ? '解鎖貼紙' : '固定貼紙'}
                        onClick={(event) => { event.stopPropagation(); updateSticker(trip.id, sticker.id, { locked: !sticker.locked }) }}
                      >
                        {sticker.locked ? <Lock size={13} /> : <Unlock size={13} />}
                      </button>
                      <button
                        type="button"
                        className="mini-action danger"
                        title="刪除貼紙"
                        aria-label="刪除貼紙"
                        onClick={(event) => { event.stopPropagation(); deleteSticker(trip.id, sticker.id); if (selectedStickerId === sticker.id) setSelectedStickerId(null) }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="global-sticker-empty">
              <ImagePlus size={28} />
              <h2>自由貼貼紙畫布</h2>
              <p>
                你可以把右側素材直接拖曳到這片畫布任意位置，或點「貼到此頁」放到畫面中央。
                貼咗嘅貼紙會整齊顯示喺呢度；想看著實際頁面排版，按右上角「去該頁直接對位」即可！
              </p>
            </div>
          )}
        </section>

        <aside className="studio-sidebar panel">
          <div className="panel-heading">
            <div>
              <h2>貼紙素材庫</h2>
              <p>管理素材並放置到「{pageOptions.find((item) => item.path === targetPage)?.label || '目前頁面'}」</p>
            </div>
          </div>
          <StickerLibraryPanel trip={trip} targetPage={targetPage} />
        </aside>
      </div>
    </div>
  )
}
