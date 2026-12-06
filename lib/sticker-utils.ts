import { Trip } from './types'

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
