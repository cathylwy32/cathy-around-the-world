import type { DeviceSyncPayload } from './device-sync'

/** Client helpers + credential storage for personal device sync. */

export type DeviceRecordResponse = {
  token: string
  version: number
  createdAt: string
  updatedAt: string
  payload: DeviceSyncPayload
  secret?: string
  error?: string
  code?: string
}

export class DeviceSyncError extends Error {
  status: number
  record?: DeviceRecordResponse
  code?: string
  constructor(status: number, message: string, record?: DeviceRecordResponse, code?: string) {
    super(message)
    this.status = status
    this.record = record
    this.code = code
  }
}

export type DeviceCredentials = { token: string; secret: string }

const META_KEY = 'cathy-world-device-sync-v1'

export type DeviceSyncMeta = {
  token?: string
  secret?: string
  version: number
  lastSyncedAt?: string
  stamps: Record<string, string>
  tombstones: { id: string; deletedAt: string }[]
  knownIds: string[]
  fingerprints: Record<string, string>
  baseline: string
  initialized: boolean
}

export const emptyDeviceMeta = (): DeviceSyncMeta => ({
  version: 0,
  stamps: {},
  tombstones: [],
  knownIds: [],
  fingerprints: {},
  baseline: '',
  initialized: false,
})

export function loadDeviceMeta(): DeviceSyncMeta {
  if (typeof window === 'undefined') return emptyDeviceMeta()
  try {
    const parsed = JSON.parse(window.localStorage.getItem(META_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return emptyDeviceMeta()
    return { ...emptyDeviceMeta(), ...parsed }
  } catch {
    return emptyDeviceMeta()
  }
}

export function saveDeviceMeta(meta: DeviceSyncMeta) {
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    /* storage full: sync still works this session */
  }
}

/** Token only (for building file URLs); never exposes the secret. */
export const getDeviceSyncToken = (): string =>
  typeof window === 'undefined' ? '' : loadDeviceMeta().token || ''

export const deviceFileUrl = (fileId: string): string => {
  const token = getDeviceSyncToken()
  return token ? `/api/device-sync/${token}/files/${fileId}` : ''
}

export const deviceSyncLink = (token: string, secret: string) =>
  typeof window === 'undefined'
    ? `/sync/${token}#${secret}`
    : `${window.location.origin}/sync/${token}#${secret}`

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => ({}))) as DeviceRecordResponse
  if (!response.ok) {
    throw new DeviceSyncError(
      response.status,
      data.error || '裝置同步失敗，請稍後再試。',
      data.payload ? data : undefined,
      data.code,
    )
  }
  return data as T
}

const authHeaders = (creds: DeviceCredentials) => ({ 'x-sync-secret': creds.secret })

export function createDeviceSync(payload: DeviceSyncPayload) {
  return request<DeviceRecordResponse>('/api/device-sync', {
    method: 'POST',
    body: JSON.stringify({ payload }),
  })
}

export function fetchDeviceSync(creds: DeviceCredentials) {
  return request<DeviceRecordResponse>(`/api/device-sync/${creds.token}`, {
    headers: authHeaders(creds),
  })
}

export function pushDeviceSync(
  creds: DeviceCredentials,
  baseVersion: number,
  payload: DeviceSyncPayload,
) {
  return request<DeviceRecordResponse>(`/api/device-sync/${creds.token}`, {
    method: 'PUT',
    headers: authHeaders(creds),
    body: JSON.stringify({ baseVersion, payload }),
  })
}

export function rotateDeviceSyncSecret(creds: DeviceCredentials) {
  return request<DeviceRecordResponse>(`/api/device-sync/${creds.token}`, {
    method: 'PATCH',
    headers: authHeaders(creds),
  })
}

export function stopDeviceSync(creds: DeviceCredentials) {
  return request<{ ok: boolean }>(`/api/device-sync/${creds.token}`, {
    method: 'DELETE',
    headers: authHeaders(creds),
  })
}

export type DeviceFileUpload = {
  fileId: string
  fileName: string
  fileSize: number
  contentType: string
}

export async function uploadDeviceFile(
  creds: DeviceCredentials,
  file: Blob,
  fileName: string,
): Promise<DeviceFileUpload> {
  const form = new FormData()
  form.append('file', file, fileName)
  const response = await fetch(`/api/device-sync/${creds.token}/files`, {
    method: 'POST',
    headers: authHeaders(creds),
    body: form,
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => ({}))) as DeviceFileUpload & {
    error?: string
    code?: string
  }
  if (!response.ok) {
    throw new DeviceSyncError(response.status, data.error || '檔案上傳失敗，請稍後再試。', undefined, data.code)
  }
  return data
}

/** Best-effort cloud cleanup; never blocks the local action. */
export async function deleteDeviceFile(creds: DeviceCredentials, fileId: string): Promise<void> {
  await fetch(`/api/device-sync/${creds.token}/files/${fileId}`, {
    method: 'DELETE',
    headers: authHeaders(creds),
    cache: 'no-store',
  }).catch(() => undefined)
}
