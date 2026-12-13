import { promises as fs } from 'fs'
import path from 'path'
import type { DeviceSyncPayload } from '../device-sync'

/**
 * Storage for personal device-sync records. Same private Vercel Blob
 * store as friend sharing (local .data/device-sync fallback for dev),
 * separate prefix so the two systems never collide. Files (PDFs /
 * sticker images) reuse the shared-files layout keyed by this record's
 * token, which is distinct from any friend-share token.
 */

export type DeviceSyncRecord = {
  token: string
  version: number
  createdAt: string
  updatedAt: string
  /** SHA-256 hash of the sync secret; the secret itself never stored. */
  secretHash: string
  payload: DeviceSyncPayload
}

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN)
const blobPath = (token: string) => `device-sync/${token}.json`
const localPath = (token: string) =>
  path.join(process.cwd(), '.data', 'device-sync', `${token}.json`)

export async function readDeviceRecord(token: string): Promise<DeviceSyncRecord | null> {
  if (useBlob()) {
    const { get } = await import('@vercel/blob')
    const result = await get(blobPath(token), { access: 'private', useCache: false })
    if (!result) return null
    const text = await new Response(result.stream).text()
    return JSON.parse(text) as DeviceSyncRecord
  }
  try {
    const text = await fs.readFile(localPath(token), 'utf8')
    return JSON.parse(text) as DeviceSyncRecord
  } catch {
    return null
  }
}

export async function writeDeviceRecord(record: DeviceSyncRecord): Promise<void> {
  const body = JSON.stringify(record)
  if (useBlob()) {
    const { put } = await import('@vercel/blob')
    await put(blobPath(record.token), body, {
      access: 'private',
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
    })
    return
  }
  const file = localPath(record.token)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, body, 'utf8')
}

export async function deleteDeviceRecord(token: string): Promise<void> {
  if (useBlob()) {
    const { del } = await import('@vercel/blob')
    await del(blobPath(token))
    return
  }
  await fs.rm(localPath(token), { force: true })
}

/** Public view: never leak the secret hash. */
export function publicDeviceRecord(record: DeviceSyncRecord) {
  return {
    token: record.token,
    version: record.version,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    payload: record.payload,
  }
}
