import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { promises as fs } from 'fs'
import path from 'path'
import type { Trip } from '../types'

/**
 * Storage for cloud-shared trips.
 * Production: private Vercel Blob (BLOB_READ_WRITE_TOKEN is injected by the
 * connected store). Local dev without a token: JSON files under .data/shared
 * so the whole flow can be tested offline.
 */

export type SharedTripRecord = {
  token: string
  version: number
  createdAt: string
  updatedAt: string
  viewOnly: boolean
  ownerSecretHash: string
  trip: Trip
}

export const MAX_TRIP_BYTES = 512 * 1024
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/

export const isValidToken = (token: string) => TOKEN_RE.test(token)
export const newToken = () => randomBytes(24).toString('base64url') // 192-bit
export const newOwnerSecret = () => randomBytes(32).toString('base64url')
export const hashSecret = (secret: string) =>
  createHash('sha256').update(secret).digest('hex')

export function secretMatches(secret: string | null, expectedHash: string): boolean {
  if (!secret) return false
  const actual = Buffer.from(hashSecret(secret))
  const expected = Buffer.from(expectedHash)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN)
const blobPath = (token: string) => `shared/${token}.json`
const localPath = (token: string) =>
  path.join(process.cwd(), '.data', 'shared', `${token}.json`)

export async function readSharedRecord(token: string): Promise<SharedTripRecord | null> {
  if (!isValidToken(token)) return null
  if (useBlob()) {
    const { get } = await import('@vercel/blob')
    const result = await get(blobPath(token), { access: 'private', useCache: false })
    if (!result) return null
    const text = await new Response(result.stream).text()
    return JSON.parse(text) as SharedTripRecord
  }
  try {
    const text = await fs.readFile(localPath(token), 'utf8')
    return JSON.parse(text) as SharedTripRecord
  } catch {
    return null
  }
}

export async function writeSharedRecord(record: SharedTripRecord): Promise<void> {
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

export async function deleteSharedRecord(token: string): Promise<void> {
  if (useBlob()) {
    const { del } = await import('@vercel/blob')
    await del(blobPath(token))
    return
  }
  await fs.rm(localPath(token), { force: true })
}

/** Public view of a record: never leak the owner secret hash. */
export function publicRecord(record: SharedTripRecord) {
  return {
    token: record.token,
    version: record.version,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    viewOnly: record.viewOnly,
    trip: record.trip,
    members: record.trip.members,
  }
}
