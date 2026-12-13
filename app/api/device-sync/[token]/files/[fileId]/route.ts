import { NextRequest, NextResponse } from 'next/server'
import { isValidFileId } from '@/lib/shared-trip'
import { readDeviceRecord } from '@/lib/server/device-store'
import {
  deleteSharedFile,
  isValidToken,
  readSharedFile,
  secretMatches,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const notFound = () =>
  NextResponse.json({ error: '找不到這個檔案，可能已被刪除或停止同步。' }, { status: 404 })

/**
 * Download / preview a device-sync file. Like friend-shared files, the
 * 144-bit fileId is unguessable and the record must still exist, so an
 * <img>/preview link works without exposing the sync secret in a URL.
 * Stopping sync deletes the record and files, revoking access.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: { token: string; fileId: string } },
) {
  if (!isValidToken(params.token) || !isValidFileId(params.fileId)) return notFound()
  const record = await readDeviceRecord(params.token)
  if (!record) return notFound()
  const file = await readSharedFile(params.token, params.fileId)
  if (!file) return notFound()

  const encodedName = encodeURIComponent(file.meta.fileName)
  const isPdf = file.meta.contentType === 'application/pdf'
  return new NextResponse(file.body as BodyInit, {
    headers: {
      'Content-Type': file.meta.contentType,
      'Content-Length': String(file.meta.fileSize),
      'Content-Disposition': `inline; filename="${isPdf ? 'reservation.pdf' : 'sticker'}"; filename*=UTF-8''${encodedName}`,
      'Cache-Control': isPdf ? 'private, no-store' : 'private, max-age=86400',
      'Content-Security-Policy': 'sandbox',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** Delete a device-sync file. Secret required. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { token: string; fileId: string } },
) {
  if (!isValidToken(params.token) || !isValidFileId(params.fileId)) return notFound()
  const record = await readDeviceRecord(params.token)
  if (!record) return notFound()
  if (!secretMatches(request.headers.get('x-sync-secret'), record.secretHash)) {
    return NextResponse.json({ error: '同步碼不正確或者已更換。', code: 'bad-secret' }, { status: 403 })
  }
  await deleteSharedFile(params.token, params.fileId)
  return NextResponse.json({ ok: true })
}
