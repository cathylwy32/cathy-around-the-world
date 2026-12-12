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
  /** Display names the owner has removed; they cannot rejoin or edit. */
  removedNames?: string[]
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

// ---- Removed members ---------------------------------------------------
// Identity is name + invite link (no login), so removal blocks a display
// name: joining, pushing edits and PDF upload/delete with that name are
// rejected until the owner allows the name back.

export const REMOVED_MEMBER_MESSAGE =
  '你已被行程主人移出呢趟行程，唔可以再編輯或者用同一個名重新加入。'

export const normalizeMemberName = (name: string) => name.trim().toLowerCase()

export const removedNamesOf = (record: SharedTripRecord): string[] =>
  Array.isArray(record.removedNames) ? record.removedNames : []

export const isRemovedName = (record: SharedTripRecord, name: string | null | undefined) =>
  Boolean(name && name.trim()) &&
  removedNamesOf(record).some(
    (removed) => normalizeMemberName(removed) === normalizeMemberName(name as string),
  )

export const ownerMemberName = (record: SharedTripRecord): string =>
  record.trip.members.find((member) => member.status === 'owner')?.name || ''

/** Decode the x-member-name header (client sends it URI-encoded). */
export function memberNameFromHeader(request: { headers: Headers }): string {
  const raw = request.headers.get('x-member-name')
  if (!raw) return ''
  try {
    return decodeURIComponent(raw).trim().slice(0, 80)
  } catch {
    return raw.trim().slice(0, 80)
  }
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

// ---- Shared files (reservation PDFs + sticker images) -----------------
// Bytes live beside the shared record: shared-files/<token>/<fileId>.pdf
// for PDFs and .img for sticker images, in the same private Blob store
// (local fallback mirrors the layout under .data/shared-files). A small
// JSON sidecar keeps the original filename and content type. fileIds are
// unguessable and validated against a strict pattern, so no path
// traversal is possible. Stopping sharing deletes the whole prefix, so
// PDFs and sticker images are cleaned up together.

export const newFileId = () => randomBytes(18).toString('base64url') // 144-bit

const fileExt = (contentType: string) => (contentType === 'application/pdf' ? 'pdf' : 'img')
const fileBlobPath = (token: string, fileId: string, contentType = 'application/pdf') =>
  `shared-files/${token}/${fileId}.${fileExt(contentType)}`
const fileMetaBlobPath = (token: string, fileId: string) =>
  `shared-files/${token}/${fileId}.json`
const localFileDir = (token: string) =>
  path.join(process.cwd(), '.data', 'shared-files', token)
const localFilePath = (token: string, fileId: string, contentType = 'application/pdf') =>
  path.join(localFileDir(token), `${fileId}.${fileExt(contentType)}`)
const localFileMetaPath = (token: string, fileId: string) =>
  path.join(localFileDir(token), `${fileId}.json`)

export type SharedFileMeta = {
  fileName: string
  fileSize: number
  uploadedAt: string
  contentType: string
}

export async function writeSharedFile(
  token: string,
  fileId: string,
  data: Buffer,
  fileName: string,
  contentType = 'application/pdf',
): Promise<SharedFileMeta> {
  const meta: SharedFileMeta = {
    fileName,
    fileSize: data.length,
    uploadedAt: new Date().toISOString(),
    contentType,
  }
  if (useBlob()) {
    const { put } = await import('@vercel/blob')
    await put(fileBlobPath(token, fileId, contentType), data, {
      access: 'private',
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType,
      cacheControlMaxAge: 60,
    })
    await put(fileMetaBlobPath(token, fileId), JSON.stringify(meta), {
      access: 'private',
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
    })
    return meta
  }
  await fs.mkdir(localFileDir(token), { recursive: true })
  await fs.writeFile(localFilePath(token, fileId, contentType), data)
  await fs.writeFile(localFileMetaPath(token, fileId), JSON.stringify(meta), 'utf8')
  return meta
}

export async function readSharedFile(
  token: string,
  fileId: string,
): Promise<{ body: ReadableStream<Uint8Array> | Buffer; meta: SharedFileMeta } | null> {
  if (useBlob()) {
    const { get } = await import('@vercel/blob')
    // The sidecar says which extension/content type this file has;
    // legacy PDFs predate contentType in the sidecar and default to PDF.
    let meta: SharedFileMeta | null = null
    try {
      const metaResult = await get(fileMetaBlobPath(token, fileId), {
        access: 'private',
        useCache: false,
      })
      if (metaResult && metaResult.statusCode === 200) {
        const parsed = JSON.parse(await new Response(metaResult.stream).text())
        if (parsed && typeof parsed.fileName === 'string') {
          meta = {
            fileName: parsed.fileName,
            fileSize: typeof parsed.fileSize === 'number' ? parsed.fileSize : 0,
            uploadedAt: typeof parsed.uploadedAt === 'string' ? parsed.uploadedAt : '',
            contentType:
              typeof parsed.contentType === 'string' ? parsed.contentType : 'application/pdf',
          }
        }
      }
    } catch {
      /* sidecar is optional; fall back to probing both extensions */
    }
    const candidates = meta
      ? [meta.contentType]
      : ['application/pdf', 'image/png']
    for (const contentType of candidates) {
      const result = await get(fileBlobPath(token, fileId, contentType), {
        access: 'private',
        useCache: false,
      })
      if (result && result.statusCode === 200) {
        return {
          body: result.stream,
          meta: meta ?? {
            fileName: `${fileId}.${fileExt(contentType)}`,
            fileSize: result.blob.size,
            uploadedAt: result.blob.uploadedAt.toISOString(),
            contentType,
          },
        }
      }
    }
    return null
  }
  let meta: SharedFileMeta | null = null
  try {
    const parsed = JSON.parse(await fs.readFile(localFileMetaPath(token, fileId), 'utf8'))
    if (parsed && typeof parsed.fileName === 'string') {
      meta = {
        fileName: parsed.fileName,
        fileSize: typeof parsed.fileSize === 'number' ? parsed.fileSize : 0,
        uploadedAt: typeof parsed.uploadedAt === 'string' ? parsed.uploadedAt : '',
        contentType:
          typeof parsed.contentType === 'string' ? parsed.contentType : 'application/pdf',
      }
    }
  } catch {
    /* sidecar is optional */
  }
  const candidates = meta ? [meta.contentType] : ['application/pdf', 'image/png']
  for (const contentType of candidates) {
    try {
      const data = await fs.readFile(localFilePath(token, fileId, contentType))
      return {
        body: data,
        meta: meta ?? {
          fileName: `${fileId}.${fileExt(contentType)}`,
          fileSize: data.length,
          uploadedAt: new Date().toISOString(),
          contentType,
        },
      }
    } catch {
      /* try the next extension */
    }
  }
  return null
}

export async function deleteSharedFile(token: string, fileId: string): Promise<void> {
  if (useBlob()) {
    const { del } = await import('@vercel/blob')
    await del([
      fileBlobPath(token, fileId, 'application/pdf'),
      fileBlobPath(token, fileId, 'image/png'),
      fileMetaBlobPath(token, fileId),
    ])
    return
  }
  await fs.rm(localFilePath(token, fileId, 'application/pdf'), { force: true })
  await fs.rm(localFilePath(token, fileId, 'image/png'), { force: true })
  await fs.rm(localFileMetaPath(token, fileId), { force: true })
}

/** Remove every file (PDFs + sticker images) of a share token. */
export async function deleteAllSharedFiles(token: string): Promise<void> {
  if (useBlob()) {
    const { list, del } = await import('@vercel/blob')
    let cursor: string | undefined
    do {
      const page = await list({ prefix: `shared-files/${token}/`, cursor, limit: 1000 })
      if (page.blobs.length) await del(page.blobs.map((blob) => blob.pathname))
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
    return
  }
  await fs.rm(localFileDir(token), { recursive: true, force: true })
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
    // Names only, so a removed friend's client can tell it was removed
    // and the owner can see who is blocked. No secrets here.
    removedNames: removedNamesOf(record),
  }
}
