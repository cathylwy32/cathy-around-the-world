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
  NextResponse.json({ error: '找不到這個 PDF，可能已被刪除或停止分享。' }, { status: 404 })

/**
 * Download / preview a shared reservation PDF. Anyone holding the invite
 * link (including view-only guests) may read it — that is the point of
 * sharing. The fileId is unguessable and strictly validated.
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
  return new NextResponse(file.body as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(file.meta.fileSize),
      'Content-Disposition': `inline; filename="reservation.pdf"; filename*=UTF-8''${encodedName}`,
      'Cache-Control': 'private, no-store',
    },
  })
}

/** Delete a shared PDF. View-only mode: owner only. */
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
      { error: '這趟旅程目前是唯讀，只有旅程主人可以刪除 PDF。' },
      { status: 403 },
    )
  }
  await deleteSharedFile(params.token, params.fileId)
  return NextResponse.json({ ok: true })
}
