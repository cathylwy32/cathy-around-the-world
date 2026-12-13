'use client'

import { Lock, RotateCcw, RotateCw, Trash2, Unlock, ZoomIn } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { clampStickerRatio, currentStickerPageKey, initialStickerPositions, isLegacySticker, migrateSticker, normalizeStudioTargetPage, placementFromClientPoint, resolveRouteTrip, resolveStickerLayout, stickerDeviceForWidth, stickerDisplayLeftPx, stickerDisplayScale, stickerLayoutPatch, stickerPageKeyMatches, type StickerDevice } from '@/lib/sticker-utils'
import { isSharedReadOnly } from '@/lib/shared-trip'
import { stickerImageSrc } from '@/lib/shared-sync'
import { useTrips } from '@/lib/store'
import { Sticker, StickerDeviceLayout } from '@/lib/types'

type DragState = {
  mode: 'move' | 'resize'
  tripId: string
  stickerId: string
  startX: number
  startY: number
  originXRatio: number
  /** Rendered left edge at drag start (already clamped on phones). */
  originLeftPx: number
  originY: number
  pageWidth: number
  docHeight: number
  originWidth: number
  originHeight: number
  rotation: number
  /** Device layout being edited; the other device is never touched. */
  device: StickerDevice
  originLayout: StickerDeviceLayout
  originPositions: Sticker['positions']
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
  // Page width drives the sticker display scale (phones shrink stickers
  // proportionally). Start at desktop scale; the effect below corrects
  // it on mount and on resize/orientation change only.
  const [pageWidth, setPageWidth] = useState(1100)
  const dragRef = useRef<DragState | null>(null)
  const pendingDragUpdateRef = useRef<{ tripId: string; stickerId: string; patch: Partial<Sticker> } | null>(null)
  const dragRafRef = useRef<number | null>(null)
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

  // Track page width for the sticker display scale. The overlay itself
  // is height:100% of the app shell (the whole document), so no
  // ResizeObserver measuring is needed — the old one re-ran on every
  // trip change and churned renders while dragging/polling on phones.
  useEffect(() => {
    const measure = () => {
      const width = document.documentElement.clientWidth || window.innerWidth
      setPageWidth((current) => (Math.abs(current - width) > 1 ? width : current))
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('orientationchange', measure)
    }
  }, [])

  const displayScale = stickerDisplayScale(pageWidth)

  useEffect(() => {
    // Coalesce pointermove updates to one store update per frame:
    // every update re-renders the app and (debounced) persists trips,
    // so raw pointermove frequency made dragging janky on phones.
    const queueUpdate = (tripId: string, stickerId: string, patch: Partial<Sticker>) => {
      pendingDragUpdateRef.current = { tripId, stickerId, patch }
      if (dragRafRef.current !== null) return
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null
        const pending = pendingDragUpdateRef.current
        pendingDragUpdateRef.current = null
        if (pending) updateSticker(pending.tripId, pending.stickerId, pending.patch)
      })
    }
    const flushUpdate = () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current)
        dragRafRef.current = null
      }
      const pending = pendingDragUpdateRef.current
      pendingDragUpdateRef.current = null
      if (pending) updateSticker(pending.tripId, pending.stickerId, pending.patch)
    }

    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY

      if (drag.mode === 'move') {
        const width = Math.max(1, document.documentElement.clientWidth || drag.pageWidth)
        const scale = stickerDisplayScale(width)
        const displayWidth = drag.originWidth * scale
        const displayHeight = drag.originHeight * scale
        let leftPx = drag.originLeftPx + dx
        if (scale < 1) {
          // Keep the whole sticker on a narrow screen.
          leftPx = Math.min(Math.max(2, width - displayWidth - 2), Math.max(2, leftPx))
        }
        const xRatio = scale < 1 ? leftPx / width : clampStickerRatio(leftPx / width, drag.originWidth, width)
        const minY = -displayHeight + 32
        const maxY = Math.max(minY, drag.docHeight - 32)
        const nextY = Math.min(maxY, Math.max(minY, Math.round(drag.originY + dy)))
        queueUpdate(
          drag.tripId,
          drag.stickerId,
          stickerLayoutPatch(drag.originPositions, drag.device, { ...drag.originLayout, xRatio, y: nextY }, width),
        )
      } else {
        const rad = (drag.rotation * Math.PI) / 180
        const localDx = dx * Math.cos(rad) + dy * Math.sin(rad)
        const localDy = -dx * Math.sin(rad) + dy * Math.cos(rad)
        // Finger moves in display px; stored size is desktop px.
        const scale = stickerDisplayScale(Math.max(1, document.documentElement.clientWidth || drag.pageWidth))
        queueUpdate(
          drag.tripId,
          drag.stickerId,
          stickerLayoutPatch(
            drag.originPositions,
            drag.device,
            {
              ...drag.originLayout,
              width: Math.max(40, Math.round(drag.originWidth + localDx / scale)),
              height: Math.max(40, Math.round(drag.originHeight + localDy / scale)),
            },
            Math.max(1, document.documentElement.clientWidth || drag.pageWidth),
          ),
        )
      }
    }

    const onUp = () => {
      if (!dragRef.current) return
      flushUpdate()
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
      const { id: _id, kind: _kind, pageKey: _pageKey, locked: _locked, positions: _positions, ...assetData } = asset
      const highest = Math.max(0, ...trip.stickers.map((item) => item.zIndex))
      const dropPageWidth = document.documentElement.clientWidth || window.innerWidth
      const dropScale = stickerDisplayScale(dropPageWidth)
      const placement = placementFromClientPoint({
        clientX: event.clientX,
        clientY: event.clientY,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        pageWidth: dropPageWidth,
        width: asset.width * dropScale,
        height: asset.height * dropScale,
        clampInside: dropScale < 1,
      })
      const createdId = addSticker(trip.id, {
        ...assetData,
        ...placement,
        positions: initialStickerPositions(stickerDeviceForWidth(dropPageWidth), {
          xRatio: placement.xRatio,
          y: placement.y,
          width: asset.width,
          height: asset.height,
        }),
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
    const beginWidth = document.documentElement.clientWidth || window.innerWidth
    const device = stickerDeviceForWidth(beginWidth)
    const layout = resolveStickerLayout(sticker, device, beginWidth)
    dragRef.current = {
      mode: 'move',
      tripId: trip.id,
      stickerId: sticker.id,
      startX: event.clientX,
      startY: event.clientY,
      originXRatio: layout.xRatio,
      originLeftPx: stickerDisplayLeftPx(layout, beginWidth),
      originY: layout.y,
      pageWidth: beginWidth,
      docHeight: document.documentElement.scrollHeight,
      originWidth: layout.width,
      originHeight: layout.height,
      rotation: sticker.rotation,
      device,
      originLayout: layout,
      originPositions: sticker.positions,
    }
    setDraggingId(sticker.id)
    document.body.classList.add('sticker-dragging')
  }

  const beginResize = (event: React.PointerEvent, sticker: Sticker) => {
    if (!isEditable || sticker.locked) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedStickerId(sticker.id)
    const beginWidth = document.documentElement.clientWidth || window.innerWidth
    const device = stickerDeviceForWidth(beginWidth)
    const layout = resolveStickerLayout(sticker, device, beginWidth)
    dragRef.current = {
      mode: 'resize',
      tripId: trip.id,
      stickerId: sticker.id,
      startX: event.clientX,
      startY: event.clientY,
      originXRatio: layout.xRatio,
      originLeftPx: stickerDisplayLeftPx(layout, beginWidth),
      originY: layout.y,
      pageWidth: beginWidth,
      docHeight: document.documentElement.scrollHeight,
      originWidth: layout.width,
      originHeight: layout.height,
      rotation: sticker.rotation,
      device,
      originLayout: layout,
      originPositions: sticker.positions,
    }
    setDraggingId(sticker.id)
    document.body.classList.add('sticker-dragging')
  }

  return (
    <div className={`global-sticker-overlay ${isEditable ? 'studio-editable' : 'page-locked'}`} aria-label="全頁貼紙圖層">
      {stickers.map((sticker) => {
        const isSelected = selectedStickerId === sticker.id
        const isLocked = Boolean(sticker.locked)
        // Phone (<=700px) and desktop each render their own saved
        // layout; resizing across the breakpoint swaps between them.
        const layout = resolveStickerLayout(sticker, stickerDeviceForWidth(pageWidth), pageWidth)
        return (
          <div
            key={sticker.id}
            className={`global-sticker ${isSelected ? 'selected' : ''} ${isLocked ? 'is-locked' : ''} ${draggingId === sticker.id ? 'dragging' : ''}`}
            style={{
              // Display size scales with page width (desktop unchanged,
              // phone ~half) and left is clamped inside narrow screens.
              left: stickerDisplayLeftPx(layout, pageWidth),
              top: layout.y,
              width: Math.round(layout.width * displayScale),
              height: Math.round(layout.height * displayScale),
              zIndex: sticker.zIndex,
              transform: `rotate(${sticker.rotation}deg)`,
            }}
            onPointerDown={(event) => beginMove(event, sticker)}
            onClick={(event) => isEditable && event.stopPropagation()}
          >
            <img src={stickerImageSrc(trip, sticker)} alt={sticker.name} draggable={false} decoding="async" />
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
