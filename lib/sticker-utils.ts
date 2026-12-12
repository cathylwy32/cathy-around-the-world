import { Sticker, Trip } from './types'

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
export function stickerLeftPx(sticker: Pick<Sticker, 'x' | 'xRatio'>, pageWidth: number): number {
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
}): { x: number; xRatio: number; y: number } {
  const pageWidth = Math.max(1, options.pageWidth)
  const leftPx = options.clientX + options.scrollX - options.width / 2
  const xRatio = clampStickerRatio(leftPx / pageWidth, options.width, pageWidth)
  return {
    x: Math.round(xRatio * pageWidth),
    xRatio,
    y: Math.max(8, Math.round(options.clientY + options.scrollY - options.height / 2)),
  }
}

export type StudioPageOption = { label: string; path: string }

export function getStickerPages(tripId: string): StudioPageOption[] {
  return [
    { label: '行程規劃', path: `/trip/${tripId}` },
    { label: '首頁（我的旅程）', path: '/' },
    { label: '預算追蹤', path: '/budget' },
    { label: '預約管理', path: '/reservations' },
    { label: '購物清單', path: '/shopping' },
    { label: '分享與角色', path: '/share' },
    { label: '旅行工具', path: '/toolbox' },
  ]
}

export function normalizeStudioTargetPage(pageParam: string | null, tripId: string): string {
  if (pageParam && !pageParam.endsWith('/studio')) return pageParam
  return `/trip/${tripId}`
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
