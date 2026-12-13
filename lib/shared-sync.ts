import { sanitizeTripForShare } from './shared-trip'
import { deviceFileUrl } from './device-sync-client'
import type { Sticker, Trip } from './types'

/** Client helpers for cloud-shared trips (invite link, no login). */

export type SharedRecordResponse = {
  token: string
  version: number
  createdAt: string
  updatedAt: string
  viewOnly: boolean
  trip: Trip
  members: Trip['members']
  /** Display names the owner has removed from this trip. */
  removedNames: string[]
  ownerSecret?: string
  error?: string
  code?: string
}

export class SharedSyncError extends Error {
  status: number
  record?: SharedRecordResponse
  /** Machine-readable reason, e.g. 'removed' when the owner removed you. */
  code?: string
  constructor(status: number, message: string, record?: SharedRecordResponse, code?: string) {
    super(message)
    this.status = status
    this.record = record
    this.code = code
  }
}

const NAME_KEY = 'cathy-world-display-name'
export const getDisplayName = () =>
  typeof window === 'undefined' ? '' : window.localStorage.getItem(NAME_KEY) || ''
export const setDisplayName = (name: string) => {
  try {
    window.localStorage.setItem(NAME_KEY, name.trim().slice(0, 40))
  } catch {
    /* ignore */
  }
}

/** Identity header so the server can block removed friends (URI-encoded). */
export const memberNameHeaders = (): Record<string, string> => {
  const name = getDisplayName().trim()
  return name ? { 'x-member-name': encodeURIComponent(name) } : {}
}

export const inviteUrl = (token: string) =>
  typeof window === 'undefined' ? `/join/${token}` : `${window.location.origin}/join/${token}`

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => ({}))) as SharedRecordResponse
  if (!response.ok) {
    throw new SharedSyncError(
      response.status,
      data.error || '同步失敗，請稍後再試。',
      data.trip ? data : undefined,
      data.code,
    )
  }
  return data as T
}

export function createSharedTrip(trip: Trip, ownerName: string) {
  return request<SharedRecordResponse>('/api/shared', {
    method: 'POST',
    body: JSON.stringify({ trip: sanitizeTripForShare(trip), ownerName }),
  })
}

export function fetchSharedTrip(token: string) {
  return request<SharedRecordResponse>(`/api/shared/${token}`)
}

export function joinSharedTrip(token: string, name: string) {
  return request<SharedRecordResponse>(`/api/shared/${token}/join`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function pushSharedTrip(trip: Trip) {
  return request<SharedRecordResponse>(`/api/shared/${trip.sharedToken}`, {
    method: 'PUT',
    headers: {
      ...memberNameHeaders(),
      ...(trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : {}),
    },
    body: JSON.stringify({
      baseVersion: trip.sharedVersion ?? 0,
      trip: sanitizeTripForShare(trip),
    }),
  })
}

export function setSharedViewOnly(trip: Trip, viewOnly: boolean) {
  return request<SharedRecordResponse>(`/api/shared/${trip.sharedToken}`, {
    method: 'PATCH',
    headers: trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : undefined,
    body: JSON.stringify({ viewOnly }),
  })
}

export function stopSharedTrip(trip: Trip) {
  return request<{ ok: boolean }>(`/api/shared/${trip.sharedToken}`, {
    method: 'DELETE',
    headers: trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : undefined,
  })
}

/** Owner-only: remove a friend; their name is blocked until restored. */
export function removeSharedMember(trip: Trip, name: string) {
  return request<SharedRecordResponse>(`/api/shared/${trip.sharedToken}/members/remove`, {
    method: 'POST',
    headers: trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : undefined,
    body: JSON.stringify({ name }),
  })
}

/** Owner-only: allow a removed friend to rejoin via the invite link. */
export function restoreSharedMember(trip: Trip, name: string) {
  return request<SharedRecordResponse>(`/api/shared/${trip.sharedToken}/members/restore`, {
    method: 'POST',
    headers: trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : undefined,
    body: JSON.stringify({ name }),
  })
}

// ---- Shared cloud files (reservation PDFs + sticker images) -----------

export type SharedPdfUpload = { fileId: string; fileName: string; fileSize: number }
export type SharedFileUpload = SharedPdfUpload & { contentType: string }

/** URL friends' browsers use to preview/download a shared file. */
export const sharedFileUrl = (token: string, fileId: string) =>
  `/api/shared/${token}/files/${fileId}`
export const sharedPdfUrl = sharedFileUrl

/**
 * Render source for a sticker: the local copy when we have one (instant,
 * works offline), otherwise the cloud image friends uploaded.
 */
export function stickerImageSrc(
  trip: Pick<Trip, 'sharedToken'>,
  sticker: Pick<Sticker, 'src' | 'cloudFileId' | 'deviceCloudFileId'>,
): string {
  if (sticker.src) return sticker.src
  if (sticker.cloudFileId && trip.sharedToken) {
    return sharedFileUrl(trip.sharedToken, sticker.cloudFileId)
  }
  // Image uploaded by the owner's other device via device sync.
  if (sticker.deviceCloudFileId) return deviceFileUrl(sticker.deviceCloudFileId)
  return ''
}

async function uploadSharedFile(
  trip: Pick<Trip, 'sharedToken' | 'ownerSecret'>,
  file: Blob,
  fileName: string,
  failureMessage: string,
): Promise<SharedFileUpload> {
  const form = new FormData()
  form.append('file', file, fileName)
  const response = await fetch(`/api/shared/${trip.sharedToken}/files`, {
    method: 'POST',
    headers: {
      ...memberNameHeaders(),
      ...(trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : {}),
    },
    body: form,
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => ({}))) as SharedFileUpload & { error?: string; code?: string }
  if (!response.ok) {
    throw new SharedSyncError(response.status, data.error || failureMessage, undefined, data.code)
  }
  return data
}

export function uploadSharedPdf(
  trip: Pick<Trip, 'sharedToken' | 'ownerSecret'>,
  file: Blob,
  fileName: string,
): Promise<SharedPdfUpload> {
  return uploadSharedFile(trip, file, fileName, 'PDF 上傳失敗，請稍後再試。')
}

/** Upload a sticker image so friends see the same sticker. */
export function uploadSharedStickerImage(
  trip: Pick<Trip, 'sharedToken' | 'ownerSecret'>,
  file: Blob,
  fileName: string,
): Promise<SharedFileUpload> {
  return uploadSharedFile(trip, file, fileName, '貼紙圖片上傳失敗，請稍後再試。')
}

/** Best-effort cloud cleanup; never blocks the local action. */
export async function deleteSharedFile(
  trip: Pick<Trip, 'sharedToken' | 'ownerSecret'>,
  fileId: string,
): Promise<void> {
  if (!trip.sharedToken) return
  await fetch(sharedFileUrl(trip.sharedToken, fileId), {
    method: 'DELETE',
    headers: {
      ...memberNameHeaders(),
      ...(trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : {}),
    },
    cache: 'no-store',
  }).catch(() => undefined)
}

export const deleteSharedPdf = deleteSharedFile

/** Convert a legacy inline PDF data URL back into a Blob for migration. */
export function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = dataUrl.match(/^data:([^;,]*)(;base64)?,([\s\S]*)$/)
  if (!match) return null
  try {
    const [, mime, isBase64, payload] = match
    if (isBase64) {
      const binary = atob(payload)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
      return new Blob([bytes], { type: mime || 'application/pdf' })
    }
    return new Blob([decodeURIComponent(payload)], { type: mime || 'application/pdf' })
  } catch {
    return null
  }
}
