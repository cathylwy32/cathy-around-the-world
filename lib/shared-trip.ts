import type { Trip } from './types'

/**
 * Pure helpers shared by the client sync engine and the server API.
 * The cloud copy of a trip never contains local-only sharing secrets.
 * Reservation PDFs sync as cloud file references (fileId/fileName/
 * fileSize); the PDF bytes live in blob storage and inline fileDataUrl
 * copies never leave the device. Stickers sync too (placed + library):
 * public-path and small inline SVG sources travel in the JSON, while
 * large photo/custom images sync as cloudFileId references to image
 * files in the same blob storage.
 */

export const MAX_PDF_BYTES = 2_500_000
export const MAX_STICKER_IMAGE_BYTES = 2_500_000
/** Inline sticker sources up to this size sync inside the trip JSON. */
export const MAX_INLINE_STICKER_SRC = 8192
/** Total inline sticker source budget, keeping the payload under the cap. */
const MAX_INLINE_STICKER_TOTAL = 320_000
export const MAX_SHARED_STICKERS = 300
const FILE_ID_RE = /^[A-Za-z0-9_-]{16,64}$/
export const isValidFileId = (value: unknown): value is string =>
  typeof value === 'string' && FILE_ID_RE.test(value)

/** Member identity is the display name; compare trimmed + case-insensitive. */
export const normalizeMemberName = (name: string) => name.trim().toLowerCase()

export const isNameInRemovedList = (
  removedNames: string[] | undefined,
  name: string | null | undefined,
) =>
  Boolean(name && name.trim()) &&
  (removedNames ?? []).some(
    (removed) => normalizeMemberName(removed) === normalizeMemberName(name as string),
  )

/** True when this device may look but not edit a shared trip's stickers. */
export const isSharedReadOnly = (trip: {
  sharedToken?: string
  sharedRole?: string
  sharedViewOnly?: boolean
  sharedRemoved?: boolean
}): boolean =>
  Boolean(trip.sharedToken) &&
  (Boolean(trip.sharedRemoved) ||
    trip.sharedRole === 'viewer' ||
    (Boolean(trip.sharedViewOnly) && trip.sharedRole !== 'owner'))

const str = (value: unknown, max = 500): string =>
  typeof value === 'string' ? value.slice(0, max) : ''

const num = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const arr = <T,>(value: unknown, max: number): T[] =>
  Array.isArray(value) ? (value.slice(0, max) as T[]) : []

const ACTIVITY_TYPES = ['Food', 'Sightseeing', 'Transport', 'Hotel', 'Shopping']
const WEATHER_KINDS = ['sunny', 'cloudy', 'overcast', 'rainy', 'snowy']
const RESERVATION_TYPES = ['Boarding pass', 'Flight', 'Hotel', 'Car rental', 'Train', 'Restaurant', 'Attraction', 'Other']

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/**
 * Whitelist-copy stickers for cloud storage. Public paths and small
 * inline images stay in the JSON (within a total budget so the payload
 * stays under the size cap); large inline images are stripped and must
 * travel as cloudFileId references instead.
 */
/**
 * Sticker pageKeys are pathnames, with itinerary days as
 * `/trip/<id>#day-<n>`. Legacy bare `/trip/<id>` keys (placed before
 * per-day stickers) normalize to Day 1 so friends see them there and
 * only there. Anything that is not a plain internal path is dropped.
 */
const PAGE_KEY_RE = /^\/[A-Za-z0-9\-._~/%#?=&]*$/
function sanitizePageKey(raw: string): string | undefined {
  if (!raw || raw.startsWith('//') || raw.includes('\\') || !PAGE_KEY_RE.test(raw)) return undefined
  const tripMatch = raw.match(/^\/trip\/([^/#?]+)(?:#day-(\d+))?$/)
  if (tripMatch) {
    const day = Number(tripMatch[2] ?? 1)
    const safeDay = Number.isFinite(day) && day >= 1 ? Math.min(90, Math.round(day)) : 1
    return `/trip/${tripMatch[1]}#day-${safeDay}`
  }
  return raw
}


function sanitizeStickerLayout(input: unknown): { xRatio: number; y: number; width: number; height: number } | undefined {
  if (!input || typeof input !== 'object') return undefined
  const layout = input as Record<string, unknown>
  const xRatio = layout.xRatio
  if (typeof xRatio !== 'number' || !Number.isFinite(xRatio)) return undefined
  return {
    xRatio: clamp(xRatio, -1, 1),
    y: clamp(num(layout.y), -10_000, 200_000),
    width: clamp(num(layout.width, 120), 8, 2000),
    height: clamp(num(layout.height, 120), 8, 2000),
  }
}

function sanitizeStickerPositions(input: unknown) {
  if (!input || typeof input !== 'object') return undefined
  const raw = input as Record<string, unknown>
  const mobile = sanitizeStickerLayout(raw.mobile)
  const desktop = sanitizeStickerLayout(raw.desktop)
  if (!mobile && !desktop) return undefined
  return { ...(mobile ? { mobile } : {}), ...(desktop ? { desktop } : {}) }
}

function sanitizeStickers(input: unknown): Trip['stickers'] {
  let inlineBudget = MAX_INLINE_STICKER_TOTAL
  return arr<Record<string, unknown>>(input, MAX_SHARED_STICKERS)
    .filter((sticker) => str(sticker.id, 120))
    .map((sticker) => {
      const rawSrc = typeof sticker.src === 'string' ? sticker.src : ''
      let src = ''
      if (rawSrc.startsWith('/') && !rawSrc.startsWith('//')) {
        src = rawSrc.slice(0, 500)
      } else if (rawSrc.startsWith('https://')) {
        src = rawSrc.slice(0, 1000)
      } else if (
        rawSrc.startsWith('data:image/') &&
        rawSrc.length <= MAX_INLINE_STICKER_SRC &&
        rawSrc.length <= inlineBudget
      ) {
        src = rawSrc
        inlineBudget -= rawSrc.length
      }
      const pageKey = str(sticker.pageKey, 300)
      return {
        id: str(sticker.id, 120),
        src,
        name: str(sticker.name, 200),
        x: clamp(num(sticker.x), -10_000, 100_000),
        y: clamp(num(sticker.y), -10_000, 200_000),
        width: clamp(num(sticker.width, 120), 8, 2000),
        height: clamp(num(sticker.height, 120), 8, 2000),
        rotation: clamp(num(sticker.rotation), -360, 360),
        zIndex: Math.round(clamp(num(sticker.zIndex), 0, 100_000)),
        coordinateSpace:
          sticker.coordinateSpace === 'viewport' ? ('viewport' as const) : ('document' as const),
        xRatio:
          typeof sticker.xRatio === 'number' && Number.isFinite(sticker.xRatio)
            ? clamp(sticker.xRatio, 0, 1)
            : undefined,
        kind: sticker.kind === 'library' ? ('library' as const) : ('placed' as const),
        pageKey: sanitizePageKey(pageKey),
        locked: Boolean(sticker.locked),
        cloudFileId: isValidFileId(sticker.cloudFileId) ? sticker.cloudFileId : undefined,
        // Per-device layouts sync too, so friends' phones and computers
        // each show their own arrangement. Older clients ignore this.
        positions: sanitizeStickerPositions(sticker.positions),
      }
    })
}

/** Whitelist-copy a trip for cloud storage. Returns null when shape is invalid. */
export function sanitizeTripForShare(input: unknown): Trip | null {
  if (!input || typeof input !== 'object') return null
  const t = input as Record<string, unknown>
  const id = str(t.id, 120)
  const title = str(t.title, 200)
  if (!id || !title || !Array.isArray(t.dailyItinerary)) return null

  const coverImage = str(t.coverImage, 2000)
  const budget = (t.budget && typeof t.budget === 'object' ? t.budget : {}) as Record<string, unknown>
  const countdown =
    t.countdown && typeof t.countdown === 'object'
      ? {
          title: str((t.countdown as Record<string, unknown>).title, 200),
          dateTime: str((t.countdown as Record<string, unknown>).dateTime, 60),
        }
      : null

  return {
    id,
    title,
    startDate: str(t.startDate, 20),
    endDate: str(t.endDate, 20),
    status: ['planning', 'in-progress', 'completed'].includes(t.status as string)
      ? (t.status as Trip['status'])
      : 'planning',
    // Never upload inline image data as a cover; keep remote URLs only.
    coverImage: coverImage.startsWith('data:') ? '' : coverImage,
    dailyItinerary: arr<Record<string, unknown>>(t.dailyItinerary, 90).map((plan, index) => {
      const weather = (plan.weather && typeof plan.weather === 'object' ? plan.weather : {}) as Record<string, unknown>
      return {
        day: num(plan.day, index + 1),
        date: str(plan.date, 20),
        weather: {
          kind: WEATHER_KINDS.includes(weather.kind as string)
            ? (weather.kind as Trip['dailyItinerary'][number]['weather']['kind'])
            : ('cloudy' as const),
          label: str(weather.label, 60) || '多雲',
          low: num(weather.low, 12),
          high: num(weather.high, 19),
          location: str(weather.location, 120),
        },
        activities: arr<Record<string, unknown>>(plan.activities, 120).map((activity) => ({
          id: str(activity.id, 120) || `activity-${Math.random().toString(36).slice(2, 9)}`,
          time: str(activity.time, 10),
          type: ACTIVITY_TYPES.includes(activity.type as string)
            ? (activity.type as Trip['dailyItinerary'][number]['activities'][number]['type'])
            : ('Sightseeing' as const),
          location: str(activity.location, 300),
          note: str(activity.note, 2000),
          cost: num(activity.cost),
        })),
      }
    }),
    budget: { total: num(budget.total, 200000) },
    checklist: arr<Record<string, unknown>>(t.checklist, 500).map((item) => ({
      id: str(item.id, 120),
      item: str(item.item, 300),
      completed: Boolean(item.completed),
    })),
    stickers: sanitizeStickers(t.stickers),
    reservations: arr<Record<string, unknown>>(t.reservations, 300).map((reservation) => ({
      id: str(reservation.id, 120),
      type: RESERVATION_TYPES.includes(reservation.type as string)
        ? (reservation.type as Trip['reservations'][number]['type'])
        : ('Other' as const),
      date: str(reservation.date, 20),
      note: str(reservation.note, 2000),
      // PDF bytes sync via cloud file storage; only the reference syncs
      // here. Inline fileDataUrl copies never leave the device.
      fileName: str(reservation.fileName, 300) || undefined,
      fileId: isValidFileId(reservation.fileId) ? reservation.fileId : undefined,
      fileSize:
        isValidFileId(reservation.fileId) && num(reservation.fileSize) > 0
          ? Math.min(MAX_PDF_BYTES, Math.round(num(reservation.fileSize)))
          : undefined,
      createdAt: str(reservation.createdAt, 60),
    })),
    shopping: arr<Record<string, unknown>>(t.shopping, 500).map((item) => ({
      id: str(item.id, 120),
      name: str(item.name, 300),
      quantity: Math.max(1, Math.round(num(item.quantity, 1))),
      purchased: Boolean(item.purchased),
    })),
    members: arr<Record<string, unknown>>(t.members, 100).map((member) => ({
      id: str(member.id, 120),
      name: str(member.name, 80),
      email: str(member.email, 200),
      role: member.role === 'planner' ? ('planner' as const) : ('companion' as const),
      status: ['owner', 'invited', 'joined'].includes(member.status as string)
        ? (member.status as Trip['members'][number]['status'])
        : ('joined' as const),
      joinedAt: str(member.joinedAt, 60) || undefined,
      lastSeen: str(member.lastSeen, 60) || undefined,
    })),
    shareEnabled: true,
    shareToken: str(t.shareToken, 120),
    countdown,
    // Deliberately no sharedToken/sharedVersion/ownerSecret in the cloud copy.
  }
}

/** Stable JSON used to detect local changes worth pushing. */
export function sharedTripFingerprint(trip: Trip): string {
  return JSON.stringify(sanitizeTripForShare(trip))
}

/**
 * Apply a remote (cloud) trip over the local copy, preserving local-only
 * sharing fields. Stickers come from the cloud (friends' placements and
 * deletions included), but a local inline image copy is kept for fast
 * rendering, and a local image whose cloud upload is still pending is
 * never wiped by a cloud copy that has no image reference yet. A local
 * inline PDF copy is likewise kept only while the cloud copy has no
 * fileId for that reservation yet.
 */
export function mergeRemoteTrip(local: Trip, remote: Trip): Trip {
  const localPdfs = new Map(
    local.reservations.filter((r) => r.fileDataUrl).map((r) => [r.id, r.fileDataUrl]),
  )
  const localStickers = new Map(local.stickers.map((sticker) => [sticker.id, sticker]))
  return {
    ...remote,
    id: local.id,
    stickers: (remote.stickers ?? []).map((sticker) => {
      const localCopy = localStickers.get(sticker.id)
      if (!localCopy) return sticker
      const merged = { ...sticker }
      // Keep the local inline image: instant render, no re-download.
      if (localCopy.src.startsWith('data:')) merged.src = localCopy.src
      // Migration pending on this device: keep the local image reference
      // until the upload lands and is pushed.
      if (!merged.cloudFileId && localCopy.cloudFileId) {
        merged.cloudFileId = localCopy.cloudFileId
      }
      if (!merged.src && !merged.cloudFileId && localCopy.src) {
        merged.src = localCopy.src
      }
      // Per-device layouts: if the cloud copy has none yet (older
      // client pushed, or this device's arrangement is still syncing),
      // keep the local ones instead of wiping the phone/desktop split.
      if (!merged.positions && localCopy.positions) {
        merged.positions = localCopy.positions
      }
      // A local document-coordinate migration wins over stale viewport
      // coordinates from the cloud, so stickers do not jump or loop.
      if (
        localCopy.coordinateSpace === 'document' &&
        typeof localCopy.xRatio === 'number' &&
        sticker.coordinateSpace !== 'document'
      ) {
        merged.coordinateSpace = 'document'
        merged.xRatio = localCopy.xRatio
        merged.x = localCopy.x
        merged.y = localCopy.y
      }
      return merged
    }),
    reservations: remote.reservations.map((reservation) =>
      !reservation.fileId && localPdfs.has(reservation.id)
        ? { ...reservation, fileDataUrl: localPdfs.get(reservation.id) }
        : reservation,
    ),
    shareEnabled: local.shareEnabled,
    shareToken: local.shareToken,
    sharedToken: local.sharedToken,
    sharedVersion: local.sharedVersion,
    sharedRole: local.sharedRole,
    sharedViewOnly: local.sharedViewOnly,
    ownerSecret: local.ownerSecret,
    sharedRemoved: local.sharedRemoved,
    sharedRemovedNames: local.sharedRemovedNames,
  }
}
