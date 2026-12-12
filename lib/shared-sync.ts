import { sanitizeTripForShare } from './shared-trip'
import type { Trip } from './types'

/** Client helpers for cloud-shared trips (invite link, no login). */

export type SharedRecordResponse = {
  token: string
  version: number
  createdAt: string
  updatedAt: string
  viewOnly: boolean
  trip: Trip
  members: Trip['members']
  ownerSecret?: string
  error?: string
}

export class SharedSyncError extends Error {
  status: number
  record?: SharedRecordResponse
  constructor(status: number, message: string, record?: SharedRecordResponse) {
    super(message)
    this.status = status
    this.record = record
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
    headers: trip.ownerSecret ? { 'x-owner-secret': trip.ownerSecret } : undefined,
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
