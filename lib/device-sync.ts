import { isValidFileId, sanitizeTripForShare } from './shared-trip'
import type { Trip } from './types'

/**
 * Pure helpers for personal device sync (phone <-> computer), shared by
 * the client engine and the server API. The cloud payload holds every
 * personal trip (sanitized with the same whitelist as friend sharing,
 * plus device-file references), a per-trip updated-at stamp used for
 * merging, and deletion tombstones so a deleted trip stays deleted on
 * every device instead of bouncing back.
 */

export type DeviceTombstone = { id: string; deletedAt: string }

export type DeviceSyncPayload = {
  trips: Trip[]
  /** trip id -> ISO timestamp of the last local edit on some device. */
  stamps: Record<string, string>
  tombstones: DeviceTombstone[]
  /** Applied only when a new device links, so it lands on the same trip. */
  activeTripId: string
}

export const MAX_DEVICE_TRIPS = 50
export const MAX_DEVICE_TOMBSTONES = 200
/** Whole-payload cap (several trips); files travel separately. */
export const MAX_DEVICE_PAYLOAD_BYTES = 2 * 1024 * 1024

const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/
const SECRET_RE = /^[A-Za-z0-9_-]{16,128}$/

const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value))

/**
 * Whitelist-copy one trip for the device-sync cloud. Same base as friend
 * sharing, plus: device file references (PDFs / sticker images uploaded
 * to device storage) and the friend-share token so the owner's other
 * device joins the same shared trip as an editor. The owner secret
 * NEVER syncs; owner-only actions stay on the device that started
 * sharing.
 */
export function sanitizeTripForDevice(input: unknown): Trip | null {
  const base = sanitizeTripForShare(input)
  if (!base || !input || typeof input !== 'object') return base
  const raw = input as Record<string, unknown>

  const rawReservations = Array.isArray(raw.reservations) ? raw.reservations : []
  const deviceFileById = new Map<string, string>()
  for (const entry of rawReservations) {
    if (entry && typeof entry === 'object') {
      const r = entry as Record<string, unknown>
      if (typeof r.id === 'string' && isValidFileId(r.deviceFileId)) {
        deviceFileById.set(r.id, r.deviceFileId)
      }
    }
  }
  const rawStickers = Array.isArray(raw.stickers) ? raw.stickers : []
  const deviceStickerFileById = new Map<string, string>()
  for (const entry of rawStickers) {
    if (entry && typeof entry === 'object') {
      const s = entry as Record<string, unknown>
      if (typeof s.id === 'string' && isValidFileId(s.deviceCloudFileId)) {
        deviceStickerFileById.set(s.id, s.deviceCloudFileId)
      }
    }
  }

  const sharedToken =
    typeof raw.sharedToken === 'string' && TOKEN_RE.test(raw.sharedToken)
      ? raw.sharedToken
      : undefined
  return {
    ...base,
    reservations: base.reservations.map((reservation) => ({
      ...reservation,
      deviceFileId: deviceFileById.get(reservation.id),
    })),
    stickers: base.stickers.map((sticker) => ({
      ...sticker,
      deviceCloudFileId: deviceStickerFileById.get(sticker.id),
    })),
    sharedToken,
    // Owner becomes editor on the other device (no owner secret syncs).
    sharedRole: sharedToken
      ? raw.sharedRole === 'viewer'
        ? ('viewer' as const)
        : ('editor' as const)
      : undefined,
    sharedViewOnly: sharedToken ? Boolean(raw.sharedViewOnly) : undefined,
  }
}

/** Whitelist-copy a whole device-sync payload. Null when shape is invalid. */
export function sanitizeDevicePayload(input: unknown): DeviceSyncPayload | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Record<string, unknown>
  if (!Array.isArray(raw.trips)) return null

  const trips: Trip[] = []
  const seen = new Set<string>()
  for (const entry of raw.trips.slice(0, MAX_DEVICE_TRIPS)) {
    const trip = sanitizeTripForDevice(entry)
    if (!trip || seen.has(trip.id)) continue
    seen.add(trip.id)
    trips.push(trip)
  }

  const stamps: Record<string, string> = {}
  if (raw.stamps && typeof raw.stamps === 'object') {
    for (const [id, value] of Object.entries(raw.stamps as Record<string, unknown>)) {
      if (seen.has(id) && isIsoDate(value)) stamps[id] = value
    }
  }

  const tombstoneById = new Map<string, string>()
  if (Array.isArray(raw.tombstones)) {
    for (const entry of raw.tombstones) {
      if (!entry || typeof entry !== 'object') continue
      const t = entry as Record<string, unknown>
      if (typeof t.id !== 'string' || !t.id || t.id.length > 120) continue
      if (!isIsoDate(t.deletedAt)) continue
      const existing = tombstoneById.get(t.id)
      if (!existing || Date.parse(t.deletedAt) > Date.parse(existing)) {
        tombstoneById.set(t.id, t.deletedAt)
      }
    }
  }
  const tombstones = Array.from(tombstoneById.entries())
    .map(([id, deletedAt]) => ({ id, deletedAt }))
    .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt))
    .slice(0, MAX_DEVICE_TOMBSTONES)

  return {
    trips,
    stamps,
    tombstones,
    activeTripId:
      typeof raw.activeTripId === 'string' ? raw.activeTripId.slice(0, 120) : '',
  }
}

const stampTime = (payload: DeviceSyncPayload, id: string) =>
  Date.parse(payload.stamps[id] ?? '') || 0

/**
 * Merge two device payloads without losing trips from either side:
 * union by trip id, the copy with the newer stamp wins, and a tombstone
 * newer than a trip's stamp deletes it (an older tombstone loses to a
 * trip edited after the deletion). Ties go to `remote` when
 * preferRemoteOnTie (linking a new device: the cloud copy is the one
 * that enabled sync first), otherwise to `local`.
 */
export function mergeDevicePayloads(
  local: DeviceSyncPayload,
  remote: DeviceSyncPayload,
  preferRemoteOnTie = false,
): DeviceSyncPayload {
  const tombstoneById = new Map<string, string>()
  for (const t of [...local.tombstones, ...remote.tombstones]) {
    const existing = tombstoneById.get(t.id)
    if (!existing || Date.parse(t.deletedAt) > Date.parse(existing)) {
      tombstoneById.set(t.id, t.deletedAt)
    }
  }

  const localById = new Map(local.trips.map((trip) => [trip.id, trip]))
  const remoteById = new Map(remote.trips.map((trip) => [trip.id, trip]))
  const ids = Array.from(
    new Set([...Array.from(localById.keys()), ...Array.from(remoteById.keys())]),
  )

  const trips: Trip[] = []
  const stamps: Record<string, string> = {}
  // Keep remote order first (the established device), then local-only trips.
  const orderedIds = [
    ...remote.trips.map((trip) => trip.id),
    ...local.trips.map((trip) => trip.id).filter((id) => !remoteById.has(id)),
  ].filter((id, index, all) => ids.includes(id) && all.indexOf(id) === index)

  for (const id of orderedIds) {
    const localTrip = localById.get(id)
    const remoteTrip = remoteById.get(id)
    const localTime = stampTime(local, id)
    const remoteTime = stampTime(remote, id)
    let winner: Trip | undefined
    let winnerTime = 0
    let winnerStamp: string | undefined
    if (localTrip && remoteTrip) {
      const remoteWins = remoteTime > localTime || (remoteTime === localTime && preferRemoteOnTie)
      winner = remoteWins ? remoteTrip : localTrip
      winnerTime = remoteWins ? remoteTime : localTime
      winnerStamp = remoteWins ? remote.stamps[id] : local.stamps[id]
    } else if (localTrip) {
      winner = localTrip
      winnerTime = localTime
      winnerStamp = local.stamps[id]
    } else if (remoteTrip) {
      winner = remoteTrip
      winnerTime = remoteTime
      winnerStamp = remote.stamps[id]
    }
    if (!winner) continue
    const deletedAt = tombstoneById.get(id)
    if (deletedAt && Date.parse(deletedAt) > winnerTime) continue
    if (deletedAt) tombstoneById.delete(id) // edited after deletion: trip lives
    trips.push(winner)
    if (winnerStamp) stamps[id] = winnerStamp
  }

  const tombstones = Array.from(tombstoneById.entries())
    .map(([id, deletedAt]) => ({ id, deletedAt }))
    .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt))
    .slice(0, MAX_DEVICE_TOMBSTONES)

  const activeTripId = trips.some((trip) => trip.id === remote.activeTripId)
    ? remote.activeTripId
    : trips.some((trip) => trip.id === local.activeTripId)
      ? local.activeTripId
      : trips[0]?.id ?? ''

  return { trips, stamps, tombstones, activeTripId }
}

/**
 * Stable JSON for change detection. activeTripId is excluded on purpose:
 * switching trips on the phone must not flip the computer's selection.
 */
export function devicePayloadFingerprint(payload: DeviceSyncPayload): string {
  return JSON.stringify({
    trips: payload.trips,
    stamps: payload.stamps,
    tombstones: payload.tombstones,
  })
}

export function deviceTripFingerprint(trip: Trip): string {
  return JSON.stringify(sanitizeTripForDevice(trip))
}

/** Sync code shown for manual entry: `<token>.<secret>`. */
export const formatSyncCode = (token: string, secret: string) => `${token}.${secret}`

/** Accept a pasted sync code or a full /sync/<token>#<secret> link. */
export function parseSyncCode(input: string): { token: string; secret: string } | null {
  const text = input.trim()
  if (!text) return null
  const linkMatch = text.match(/\/sync\/([A-Za-z0-9_-]{16,64})#([A-Za-z0-9_-]{16,128})/)
  if (linkMatch) return { token: linkMatch[1], secret: linkMatch[2] }
  const codeMatch = text.match(/^([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{16,128})$/)
  if (codeMatch) return { token: codeMatch[1], secret: codeMatch[2] }
  if (TOKEN_RE.test(text)) return null // token alone is not enough
  if (SECRET_RE.test(text)) return null
  return null
}
