import { Sticker, StickerDeviceLayout, Trip } from './types'

/**
 * Sticker coordinates (document-anchored, journal style):
 * - `y` is a document pixel offset, so a sticker scrolls with the page
 *   content it was stuck onto.
 * - `xRatio` is the horizontal position as a fraction (0–1) of the page
 *   width, so stickers keep roughly the same relative spot across
 *   window sizes and phone/desktop instead of flying off-screen.
 * - `x` is kept as the pixel equivalent at placement time for
 *   backwards compatibility.
 * Legacy stickers used viewport pixels (`coordinateSpace: 'viewport'`),
 * which pinned them to the screen while the page scrolled underneath.
 */
export const clampStickerRatio = (ratio: number, width: number, pageWidth: number): number => {
  const safePageWidth = Math.max(1, pageWidth)
  const min = -(Math.max(0, width) - 32) / safePageWidth
  const max = (safePageWidth - 32) / safePageWidth
  return Math.min(max, Math.max(min, ratio))
}

/**
 * Display scale for placed stickers. Stored width/height are desktop
 * pixels (a preset is ~160px); on a phone that same sticker would cover
 * almost half the screen and stickers placed apart on desktop pile up.
 * Scale down proportionally below a 1100px page width (390px phone ->
 * 0.45, so 160px shows as ~72px); desktop at/above 1100px is unchanged.
 * Stored data never changes, so friends syncing the same trip each see
 * a size that fits their own screen.
 */
export const STICKER_REFERENCE_WIDTH = 1100
export function stickerDisplayScale(pageWidth: number): number {
  if (!Number.isFinite(pageWidth) || pageWidth <= 0) return 1
  return Math.min(1, Math.max(0.45, pageWidth / STICKER_REFERENCE_WIDTH))
}

/**
 * Rendered left edge (px) for a sticker at a given page width. On
 * scaled-down screens the sticker is clamped fully inside the page so
 * a desktop edge placement cannot fly off a phone screen; at desktop
 * scale the stored position is returned untouched (journal bleed and
 * all), preserving the exact desktop layout.
 */
export function stickerDisplayLeftPx(
  sticker: { x?: number; xRatio?: number; width: number },
  pageWidth: number,
): number {
  const safePageWidth = Math.max(1, pageWidth)
  const rawLeft = stickerLeftPx(sticker, safePageWidth)
  const scale = stickerDisplayScale(safePageWidth)
  if (scale >= 1) return rawLeft
  const displayWidth = Math.max(1, sticker.width * scale)
  const maxLeft = Math.max(2, safePageWidth - displayWidth - 2)
  return Math.min(maxLeft, Math.max(2, rawLeft))
}


/**
 * Phone and desktop keep separate sticker layouts: a sticker dragged
 * into place on the phone must not move on the computer (and vice
 * versa), because the two layouts rarely line up. One width standard
 * everywhere (overlay, drag, resize, studio): <=700px is the phone
 * layout, anything wider is desktop. Resizing across the breakpoint
 * switches which layout is shown.
 */
export const STICKER_MOBILE_MAX_WIDTH = 700
export type StickerDevice = 'mobile' | 'desktop'
export function stickerDeviceForWidth(pageWidth: number): StickerDevice {
  return pageWidth <= STICKER_MOBILE_MAX_WIDTH ? 'mobile' : 'desktop'
}

function validLayout(layout: StickerDeviceLayout | undefined): layout is StickerDeviceLayout {
  return Boolean(
    layout &&
      Number.isFinite(layout.xRatio) &&
      Number.isFinite(layout.y) &&
      Number.isFinite(layout.width) &&
      Number.isFinite(layout.height) &&
      layout.width > 0 &&
      layout.height > 0,
  )
}

/**
 * Layout to render on a device. Legacy stickers (and stickers only
 * ever arranged on the other device) fall back to the shared base
 * xRatio/y/width/height, so both screens start from the same spot and
 * only diverge once that device drags/resizes the sticker.
 */
export function resolveStickerLayout(
  sticker: Pick<Sticker, 'x' | 'xRatio' | 'y' | 'width' | 'height' | 'positions'>,
  device: StickerDevice,
  pageWidth = 1100,
): StickerDeviceLayout {
  const own = sticker.positions?.[device]
  if (validLayout(own)) return own
  return {
    xRatio:
      typeof sticker.xRatio === 'number' && Number.isFinite(sticker.xRatio)
        ? sticker.xRatio
        : (sticker.x || 0) / Math.max(1, pageWidth),
    y: sticker.y || 0,
    width: sticker.width,
    height: sticker.height,
  }
}

/**
 * Patch that writes a layout for one device only, preserving the
 * other device's layout. Desktop writes also mirror into the shared
 * base fields so older clients (which know nothing about positions)
 * still see the desktop arrangement; mobile writes leave the base
 * untouched so they never shift the desktop/legacy view.
 */
export function stickerLayoutPatch(
  existingPositions: Sticker['positions'],
  device: StickerDevice,
  layout: StickerDeviceLayout,
  pageWidth: number,
): Partial<Sticker> {
  const positions = { ...existingPositions, [device]: layout }
  if (device === 'mobile') return { positions, coordinateSpace: 'document' }
  return {
    positions,
    x: Math.round(layout.xRatio * Math.max(1, pageWidth)),
    xRatio: layout.xRatio,
    y: layout.y,
    width: layout.width,
    height: layout.height,
    coordinateSpace: 'document',
  }
}

/** Positions for a freshly placed sticker: only the current device. */
export function initialStickerPositions(
  device: StickerDevice,
  layout: StickerDeviceLayout,
): NonNullable<Sticker['positions']> {
  return { [device]: layout }
}

export function isLegacySticker(sticker: Sticker): boolean {
  return sticker.kind !== 'library' && (sticker.coordinateSpace !== 'document' || typeof sticker.xRatio !== 'number' || !Number.isFinite(sticker.xRatio))
}

/** Convert a legacy viewport-pixel sticker to document coordinates. */
export function migrateSticker(sticker: Sticker, pageWidth: number): Sticker {
  if (!isLegacySticker(sticker)) return sticker
  const safePageWidth = Math.max(1, pageWidth)
  const xRatio = clampStickerRatio((sticker.x || 0) / safePageWidth, sticker.width, safePageWidth)
  return { ...sticker, xRatio, coordinateSpace: 'document' as const }
}

/** Left offset in px for a sticker at a given page width. */
export function stickerLeftPx(sticker: { x?: number; xRatio?: number }, pageWidth: number): number {
  if (typeof sticker.xRatio === 'number' && Number.isFinite(sticker.xRatio)) return sticker.xRatio * pageWidth
  return sticker.x || 0
}

/**
 * Document position for placing a sticker centred on a client point
 * (click-to-place uses the visible centre; drop uses the pointer).
 */
export function placementFromClientPoint(options: {
  clientX: number
  clientY: number
  scrollX: number
  scrollY: number
  pageWidth: number
  width: number
  height: number
  /** Keep the whole sticker inside the page (narrow screens). */
  clampInside?: boolean
}): { x: number; xRatio: number; y: number } {
  const pageWidth = Math.max(1, options.pageWidth)
  const centredLeft = options.clientX + options.scrollX - options.width / 2
  const leftPx = options.clampInside
    ? Math.min(Math.max(2, pageWidth - options.width - 2), Math.max(2, centredLeft))
    : centredLeft
  const xRatio = options.clampInside ? leftPx / pageWidth : clampStickerRatio(leftPx / pageWidth, options.width, pageWidth)
  return {
    x: Math.round(xRatio * pageWidth),
    xRatio,
    y: Math.max(8, Math.round(options.clientY + options.scrollY - options.height / 2)),
  }
}

export type StudioPageOption = { label: string; path: string }

/**
 * Itinerary stickers are per-day: the pageKey carries the day, e.g.
 * `/trip/<id>#day-2`, so Day 1/2/3 each have their own stickers.
 * Legacy stickers placed before this have a bare `/trip/<id>` pageKey
 * and belong to Day 1. Other pages keep their plain pathname pageKey.
 */
export function tripDayPageKey(tripId: string, day: number): string {
  const safeDay = Number.isFinite(day) && day >= 1 ? Math.round(day) : 1
  return `/trip/${tripId}#day-${safeDay}`
}

export function parseTripPageKey(pageKey: string | null | undefined): { tripId: string; day: number } | null {
  if (!pageKey) return null
  const match = pageKey.match(/^\/trip\/([^/#?]+)(?:#day-(\d+)|\?day=(\d+))?$/)
  if (!match) return null
  const day = Number(match[2] ?? match[3] ?? 1)
  return { tripId: match[1], day: Number.isFinite(day) && day >= 1 ? Math.round(day) : 1 }
}

/** True when a placed sticker belongs to the target page (legacy = Day 1). */
export function stickerPageKeyMatches(stickerPageKey: string | undefined, targetPageKey: string): boolean {
  if (!stickerPageKey) return false
  if (stickerPageKey === targetPageKey) return true
  const sticker = parseTripPageKey(stickerPageKey)
  const target = parseTripPageKey(targetPageKey)
  return Boolean(sticker && target && sticker.tripId === target.tripId && sticker.day === target.day)
}

/** Route to open for a sticker pageKey (`#day-2` becomes `?day=2`). */
export function pageKeyToRoute(pageKey: string): string {
  const parsed = parseTripPageKey(pageKey)
  if (parsed && pageKey.includes('#day-')) return `/trip/${parsed.tripId}?day=${parsed.day}`
  return pageKey
}

/** Sticker pageKey for the page currently on screen. */
export function currentStickerPageKey(
  pathname: string,
  trip: Trip,
  currentTripDay: { tripId: string; day: number } | null,
): string {
  if (pathname === `/trip/${trip.id}`) {
    const day = currentTripDay && currentTripDay.tripId === trip.id ? currentTripDay.day : 1
    return tripDayPageKey(trip.id, day)
  }
  return pathname
}

export function getStickerPages(tripId: string, dayCount = 1): StudioPageOption[] {
  const days = Math.max(1, Math.round(dayCount) || 1)
  return [
    ...Array.from({ length: days }, (_, index) => ({
      label: `行程規劃 Day ${index + 1}`,
      path: tripDayPageKey(tripId, index + 1),
    })),
    { label: '首頁（我的旅程）', path: '/' },
    { label: '預算追蹤', path: '/budget' },
    { label: '預約管理', path: '/reservations' },
    { label: '購物清單', path: '/shopping' },
    { label: '分享與角色', path: '/share' },
    { label: '旅行工具', path: '/toolbox' },
  ]
}

export function normalizeStudioTargetPage(pageParam: string | null, tripId: string, dayCount?: number): string {
  if (!pageParam || pageParam.endsWith('/studio')) return tripDayPageKey(tripId, 1)
  const parsed = parseTripPageKey(pageParam)
  if (parsed) {
    const maxDay = dayCount && parsed.tripId === tripId ? Math.max(1, Math.round(dayCount)) : parsed.day
    return tripDayPageKey(parsed.tripId, Math.min(parsed.day, maxDay))
  }
  return pageParam
}

export function resolveRouteTrip(pathname: string, trips: Trip[], activeTripId: string): Trip | undefined {
  const match = pathname.match(/^\/trip\/([^/]+)/)
  if (match) {
    const routeTrip = trips.find((item) => item.id === match[1])
    if (routeTrip) return routeTrip
  }
  return trips.find((item) => item.id === activeTripId) || trips[0]
}

function fitStickerSize(naturalWidth: number, naturalHeight: number): { width: number; height: number } {
  if (!naturalWidth || !naturalHeight) return { width: 160, height: 160 }
  const maxSide = 160
  const scale = maxSide / Math.max(naturalWidth, naturalHeight)
  return {
    width: Math.max(48, Math.round(naturalWidth * scale)),
    height: Math.max(48, Math.round(naturalHeight * scale)),
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to decode image'))
    img.src = dataUrl
  })
}

export async function readStickerImage(file: File): Promise<{ src: string; name: string; width: number; height: number } | null> {
  if (!file.type.startsWith('image/')) return null
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })

  try {
    const img = await loadImage(rawUrl)
    const { width, height } = fitStickerSize(img.naturalWidth, img.naturalHeight)
    const maxStored = 680
    // Keep small files, SVGs, and GIFs untouched to preserve animations/vectors.
    const keepOriginal = file.type === 'image/gif' || file.type === 'image/svg+xml' || rawUrl.length < 180_000
    if (keepOriginal && Math.max(img.naturalWidth, img.naturalHeight) <= maxStored) {
      return { src: rawUrl, name: file.name, width, height }
    }

    const ratio = Math.min(1, maxStored / Math.max(img.naturalWidth || maxStored, img.naturalHeight || maxStored))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio))
    const ctx = canvas.getContext('2d')
    if (!ctx) return { src: rawUrl, name: file.name, width, height }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    // Use WebP (with transparency) or PNG fallback to keep localStorage compact.
    const compressed = canvas.toDataURL('image/webp', 0.86)
    const src = compressed.startsWith('data:image/webp') ? compressed : canvas.toDataURL('image/png')
    return { src: src.length < rawUrl.length ? src : rawUrl, name: file.name, width, height }
  } catch {
    return { src: rawUrl, name: file.name, width: 160, height: 140 }
  }
}
