'use client'

import { Lock, RotateCcw, RotateCw, Trash2, Unlock, ZoomIn } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { clampStickerRatio, currentStickerPageKey, isLegacySticker, migrateSticker, normalizeStudioTargetPage, placementFromClientPoint, resolveRouteTrip, stickerPageKeyMatches } from '@/lib/sticker-utils'
import { isSharedReadOnly } from '@/lib/shared-trip'
import { stickerImageSrc } from '@/lib/shared-sync'
import { useTrips } from '@/lib/store'
import { Sticker } from '@/lib/types'

type DragState = {
  mode: 'move' | 'resize'
  tripId: string
  stickerId: string
  startX: number
  startY: number
  originXRatio: number
  originY: number
  pageWidth: number
  docHeight: number
  originWidth: number
  originHeight: number
  rotation: number
}

export function GlobalStickerOverlay() {
  const pathname = usePathname()
  const isStudio = pathname.endsWith('/studio')
  const {
    trips,
    settings,
    stickerEditOpen,
    selectedStickerId,
    setSelectedStickerId,
    studioTargetPage,
    currentTripDay,
    updateTrip,
    addSticker,
    updateSticker,
    deleteSticker,
  } = useTrips()

  const trip = resolveRouteTrip(pathname, trips, settings.activeTripId)
  const [urlPage, setUrlPage] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [docHeight, setDocHeight] = useState(0)
  const dragRef = useRef<DragState | null>(null)
  const migratedRef = useRef<string>('')

  // View-only / removed friends can see the stickers but never move,
  // resize, lock or delete them.
  const readOnly = trip ? isSharedReadOnly(trip) : false
  const isEditable = (isStudio || stickerEditOpen) && !readOnly
  const pageKey = trip ? (isStudio ? studioTargetPage || normalizeStudioTargetPage(urlPage, trip.id, trip.dailyItinerary.length) : currentStickerPageKey(pathname, trip, currentTripDay)) : pathname

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('page')
    setUrlPage(param)
    setSelectedStickerId(null)
  }, [pathname, setSelectedStickerId])

  // One-time migration: legacy viewport-pixel stickers become
  // document-anchored (x as a page-width ratio, y as document px) so
  // they scroll with the page instead of staying pinned to the screen.
  useEffect(() => {
    if (!trip || isSharedReadOnly(trip)) return
    const legacy = trip.stickers.filter(isLegacySticker)
    if (!legacy.length) return
    const signature = `${trip.id}:${legacy.map((item) => item.id).join(',')}`
    if (migratedRef.current === signature) return
    migratedRef.current = signature
    const pageWidth = document.documentElement.clientWidth || window.innerWidth
    updateTrip(trip.id, { stickers: trip.stickers.map((sticker) => migrateSticker(sticker, pageWidth)) })
  }, [trip, updateTrip])

  // The overlay is absolutely positioned over the whole document; keep
  // its height covering the content (and the lowest sticker, e.g. when
  // the studio shows another page's stickers) without clipping.
  useEffect(() => {
    const measure = () => {
      const main = document.querySelector('.main-content')
      const mainBottom = main ? main.getBoundingClientRect().bottom + window.scrollY : 0
      const stickerBottom = trip
        ? Math.max(0, ...trip.stickers.filter((item) => item.kind !== 'library' && stickerPageKeyMatches(item.pageKey, pageKey)).map((item) => item.y + item.height + 48))
        : 0
      setDocHeight(Math.max(window.innerHeight, Math.ceil(mainBottom), stickerBottom))
    }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    const main = document.querySelector('.main-content')
    if (observer && main) observer.observe(main)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [pathname, trip, pageKey])

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY

      if (drag.mode === 'move') {
        const pageWidth = Math.max(1, document.documentElement.clientWidth || drag.pageWidth)
        const xRatio = clampStickerRatio(drag.originXRatio + dx / pageWidth, drag.originWidth, pageWidth)
        const minY = -drag.originHeight + 32
        const maxY = Math.max(minY, drag.docHeight - 32)
        const nextY = Math.min(maxY, Math.max(minY, Math.round(drag.originY + dy)))
        updateSticker(drag.tripId, drag.stickerId, {
          x: Math.round(xRatio * pageWidth),
          xRatio,
          y: nextY,
          coordinateSpace: 'document',
        })
      } else {
        const rad = (drag.rotation * Math.PI) / 180
        const localDx = dx * Math.cos(rad) + dy * Math.sin(rad)
        const localDy = -dx * Math.sin(rad) + dy * Math.cos(rad)
        updateSticker(drag.tripId, drag.stickerId, {
          width: Math.max(40, Math.round(drag.originWidth + localDx)),
          height: Math.max(40, Math.round(drag.originHeight + localDy)),
        })
      }
    }

    const onUp = () => {
      if (!dragRef.current) return
      dragRef.current = null
      setDraggingId(null)
      document.body.classList.remove('sticker-dragging')
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [updateSticker])

  // Allow dropping a sticker directly from the library onto anywhere on the page.
  useEffect(() => {
    if (!isEditable || !trip) return

    const onDragOver = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('application/x-cathy-sticker')) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
      }
    }

    const onDrop = (event: DragEvent) => {
      const assetId = event.dataTransfer?.getData('application/x-cathy-sticker')
      if (!assetId) return
      const targetEl = event.target as HTMLElement | null
      if (targetEl?.closest('.sticker-drawer, .studio-sidebar')) return
      event.preventDefault()
      const asset = trip.stickers.find((item) => item.id === assetId && item.kind === 'library')
      if (!asset) return
      const { id: _id, kind: _kind, pageKey: _pageKey, locked: _locked, ...assetData } = asset
      const highest = Math.max(0, ...trip.stickers.map((item) => item.zIndex))
      const placement = placementFromClientPoint({
        clientX: event.clientX,
        clientY: event.clientY,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        pageWidth: document.documentElement.clientWidth || window.innerWidth,
        width: asset.width,
        height: asset.height,
      })
      const createdId = addSticker(trip.id, {
        ...assetData,
        ...placement,
        zIndex: highest + 1,
        kind: 'placed',
        pageKey,
        coordinateSpace: 'document',
        locked: false,
      })
      setSelectedStickerId(createdId)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedStickerId(null)
    }

    const onOutsidePointerDown = (event: PointerEvent) => {
      const targetEl = event.target as HTMLElement | null
      if (!targetEl?.closest('.global-sticker, .sticker-drawer, .studio-sidebar, .studio-canvas-tile')) {
        setSelectedStickerId(null)
      }
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onOutsidePointerDown)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onOutsidePointerDown)
    }
  }, [isEditable, trip, pageKey, addSticker, setSelectedStickerId])

  if (!trip) return null

  // In the studio the placed stickers are shown neatly in the canvas grid,
  // so the floating overlay must not draw them again on top of the page.
  const stickers = isStudio
    ? []
    : trip.stickers.filter((sticker) => sticker.kind !== 'library' && stickerPageKeyMatches(sticker.pageKey, pageKey))

  const beginMove = (event: React.PointerEvent, sticker: Sticker) => {
    if (!isEditable) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedStickerId(sticker.id)
    if (sticker.locked) return

    const highest = Math.max(0, ...trip.stickers.map((item) => item.zIndex))
    updateSticker(trip.id, sticker.id, { zIndex: highest + 1 })
    dragRef.current = {
      mode: 'move',
      tripId: trip.id,
      stickerId: sticker.id,
      startX: event.clientX,
      startY: event.clientY,
      originXRatio: typeof sticker.xRatio === 'number' ? sticker.xRatio : sticker.x / Math.max(1, document.documentElement.clientWidth || window.innerWidth),
      originY: sticker.y,
      pageWidth: document.documentElement.clientWidth || window.innerWidth,
      docHeight: Math.max(docHeight, document.documentElement.scrollHeight),
      originWidth: sticker.width,
      originHeight: sticker.height,
      rotation: sticker.rotation,
    }
    setDraggingId(sticker.id)
    document.body.classList.add('sticker-dragging')
  }

  const beginResize = (event: React.PointerEvent, sticker: Sticker) => {
    if (!isEditable || sticker.locked) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedStickerId(sticker.id)
    dragRef.current = {
      mode: 'resize',
      tripId: trip.id,
      stickerId: sticker.id,
      startX: event.clientX,
      startY: event.clientY,
      originXRatio: typeof sticker.xRatio === 'number' ? sticker.xRatio : sticker.x / Math.max(1, document.documentElement.clientWidth || window.innerWidth),
      originY: sticker.y,
      pageWidth: document.documentElement.clientWidth || window.innerWidth,
      docHeight: Math.max(docHeight, document.documentElement.scrollHeight),
      originWidth: sticker.width,
      originHeight: sticker.height,
      rotation: sticker.rotation,
    }
    setDraggingId(sticker.id)
    document.body.classList.add('sticker-dragging')
  }

  return (
    <div className={`global-sticker-overlay ${isEditable ? 'studio-editable' : 'page-locked'}`} style={{ height: docHeight || undefined }} aria-label="全頁貼紙圖層">
      {stickers.map((sticker) => {
        const isSelected = selectedStickerId === sticker.id
        const isLocked = Boolean(sticker.locked)
        return (
          <div
            key={sticker.id}
            className={`global-sticker ${isSelected ? 'selected' : ''} ${isLocked ? 'is-locked' : ''} ${draggingId === sticker.id ? 'dragging' : ''}`}
            style={{
              left: typeof sticker.xRatio === 'number' ? `${sticker.xRatio * 100}%` : sticker.x,
              top: sticker.y,
              width: sticker.width,
              height: sticker.height,
              zIndex: sticker.zIndex,
              transform: `rotate(${sticker.rotation}deg)`,
            }}
            onPointerDown={(event) => beginMove(event, sticker)}
            onClick={(event) => isEditable && event.stopPropagation()}
          >
            <img src={stickerImageSrc(trip, sticker)} alt={sticker.name} draggable={false} />
            {isEditable && (
              <>
                <div className="global-sticker-controls" onPointerDown={(event) => event.stopPropagation()}>
                  {!isLocked && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateSticker(trip.id, sticker.id, { rotation: sticker.rotation - 15 })}
                        aria-label="向左旋轉"
                        title="向左旋轉"
                      >
                        <RotateCcw size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSticker(trip.id, sticker.id, { rotation: sticker.rotation + 15 })}
                        aria-label="向右旋轉"
                        title="向右旋轉"
                      >
                        <RotateCw size={13} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={isLocked ? 'pinned' : ''}
                    onClick={() => updateSticker(trip.id, sticker.id, { locked: !isLocked })}
                    aria-label={isLocked ? '解鎖貼紙' : '固定此貼紙'}
                    title={isLocked ? '解鎖移動' : '固定此貼紙'}
                  >
                    {isLocked ? <Unlock size={13} /> : <Lock size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      deleteSticker(trip.id, sticker.id)
                      setSelectedStickerId(null)
                    }}
                    aria-label="刪除"
                    title="刪除"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                {isSelected && !isLocked && (
                  <button
                    type="button"
                    className="global-resize-handle"
                    onPointerDown={(event) => beginResize(event, sticker)}
                    aria-label="調整大小"
                    title="拖曳調整大小"
                  >
                    <ZoomIn size={13} />
                  </button>
                )}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
