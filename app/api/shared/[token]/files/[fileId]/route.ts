import { NextRequest, NextResponse } from 'next/server'
import { isValidFileId } from '@/lib/shared-trip'
import {
  REMOVED_MEMBER_MESSAGE,
  deleteSharedFile,
  isRemovedName,
  isValidToken,
  memberNameFromHeader,
  readSharedFile,
  readSharedRecord,
  secretMatches,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const notFound = () =>
  NextResponse.json({ error: '找不到這個檔案，可能已被刪除或停止分享。' }, { status: 404 })

/**
 * Download / preview a shared file (reservation PDF or sticker image).
 * Anyone holding the invite link (including view-only guests) may read
 * it — that is the point of sharing. The fileId is unguessable and
 * strictly validated.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: { token: string; fileId: string } },
) {
  if (!isValidToken(params.token) || !isValidFileId(params.fileId)) return notFound()
  const record = await readSharedRecord(params.token)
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
      // Sticker images are immutable per fileId, so private caching is
      // fine and keeps friends' pages fast; PDFs stay no-store.
      'Cache-Control': isPdf ? 'private, no-store' : 'private, max-age=86400',
      // Uploaded SVGs must never run script in our origin.
      'Content-Security-Policy': 'sandbox',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** Delete a shared file. View-only mode: owner only; removed friends blocked. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { token: string; fileId: string } },
) {
  if (!isValidToken(params.token) || !isValidFileId(params.fileId)) return notFound()
  const record = await readSharedRecord(params.token)
  if (!record) return notFound()

  const isOwner = secretMatches(request.headers.get('x-owner-secret'), record.ownerSecretHash)
  if (!isOwner && isRemovedName(record, memberNameFromHeader(request))) {
    return NextResponse.json(
      { error: REMOVED_MEMBER_MESSAGE, code: 'removed' },
      { status: 403 },
    )
  }
  if (record.viewOnly && !isOwner) {
    return NextResponse.json(
      { error: '這趟旅程目前是唯讀，只有旅程主人可以刪除檔案。' },
      { status: 403 },
    )
  }
  await deleteSharedFile(params.token, params.fileId)
  return NextResponse.json({ ok: true })
}
