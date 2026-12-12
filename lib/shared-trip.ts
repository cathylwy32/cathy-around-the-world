import type { Trip } from './types'

/**
 * Pure helpers shared by the client sync engine and the server API.
 * The cloud copy of a trip never contains stickers or any local-only
 * sharing secrets. Reservation PDFs sync as cloud file references
 * (fileId/fileName/fileSize); the PDF bytes live in blob storage and
 * inline fileDataUrl copies never leave the device.
 */

export const MAX_PDF_BYTES = 2_500_000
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

const str = (value: unknown, max = 500): string =>
  typeof value === 'string' ? value.slice(0, max) : ''

const num = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const arr = <T,>(value: unknown, max: number): T[] =>
  Array.isArray(value) ? (value.slice(0, max) as T[]) : []

const ACTIVITY_TYPES = ['Food', 'Sightseeing', 'Transport', 'Hotel', 'Shopping']
const WEATHER_KINDS = ['sunny', 'cloudy', 'overcast', 'rainy', 'snowy']
const RESERVATION_TYPES = ['Boarding pass', 'Flight', 'Hotel', 'Car rental', 'Train', 'Restaurant', 'Attraction', 'Other']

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
    // Stickers (often large photo data URLs) stay on each device.
    stickers: [],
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
 * data: stickers and the local sharing fields. A local inline PDF copy is
 * kept only while the cloud copy has no fileId for that reservation yet
 * (migration pending); once a fileId exists the cloud file wins.
 */
export function mergeRemoteTrip(local: Trip, remote: Trip): Trip {
  const localPdfs = new Map(
    local.reservations.filter((r) => r.fileDataUrl).map((r) => [r.id, r.fileDataUrl]),
  )
  return {
    ...remote,
    id: local.id,
    stickers: local.stickers,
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
