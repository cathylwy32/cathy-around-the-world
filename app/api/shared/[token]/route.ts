import { NextRequest, NextResponse } from 'next/server'
import { sanitizeTripForShare } from '@/lib/shared-trip'
import {
  MAX_TRIP_BYTES,
  REMOVED_MEMBER_MESSAGE,
  deleteAllSharedFiles,
  deleteSharedRecord,
  isRemovedName,
  isValidToken,
  memberNameFromHeader,
  normalizeMemberName,
  publicRecord,
  readSharedRecord,
  removedNamesOf,
  secretMatches,
  writeSharedRecord,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const notFound = () =>
  NextResponse.json({ error: '找不到這個分享連結，可能已被停止分享。' }, { status: 404 })

const ownerSecretOf = (request: NextRequest, body?: Record<string, unknown>) =>
  request.headers.get('x-owner-secret') ||
  (typeof body?.ownerSecret === 'string' ? body.ownerSecret : null)

export async function GET(
  _request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
  const record = await readSharedRecord(params.token)
  if (!record) return notFound()
  return NextResponse.json(publicRecord(record), {
    headers: { 'Cache-Control': 'no-store' },
  })
}

/** Push an updated trip. Optimistic concurrency via baseVersion. */
export async function PUT(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
  const raw = await request.text()
  if (raw.length > MAX_TRIP_BYTES) {
    return NextResponse.json({ error: '旅程資料太大，未能同步。' }, { status: 413 })
  }
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: '請求格式不正確。' }, { status: 400 })
  }
  const record = await readSharedRecord(params.token)
  if (!record) return notFound()

  const isOwner = secretMatches(ownerSecretOf(request, body), record.ownerSecretHash)
  if (!isOwner && isRemovedName(record, memberNameFromHeader(request))) {
    return NextResponse.json(
      { error: REMOVED_MEMBER_MESSAGE, code: 'removed', ...publicRecord(record) },
      { status: 403 },
    )
  }
  if (record.viewOnly && !isOwner) {
    return NextResponse.json(
      { error: '這趟旅程目前是唯讀，只有旅程主人可以修改。' },
      { status: 403 },
    )
  }
  if (typeof body.baseVersion !== 'number' || body.baseVersion !== record.version) {
    return NextResponse.json(
      { error: '朋友剛剛更新咗行程，已載入最新版本。', ...publicRecord(record) },
      { status: 409 },
    )
  }
  const trip = sanitizeTripForShare(body.trip)
  if (!trip) {
    return NextResponse.json({ error: '旅程資料不完整，未能同步。' }, { status: 400 })
  }
  // A stale client must not resurrect a friend the owner removed.
  const removed = removedNamesOf(record).map(normalizeMemberName)
  if (removed.length) {
    trip.members = trip.members.filter(
      (member) => member.status === 'owner' || !removed.includes(normalizeMemberName(member.name)),
    )
  }
  const updated = {
    ...record,
    version: record.version + 1,
    updatedAt: new Date().toISOString(),
    trip,
  }
  await writeSharedRecord(updated)
  return NextResponse.json(publicRecord(updated))
}

/** Owner-only settings, e.g. toggling view-only. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    /* empty body is fine */
  }
  const record = await readSharedRecord(params.token)
  if (!record) return notFound()
  if (!secretMatches(ownerSecretOf(request, body), record.ownerSecretHash)) {
    return NextResponse.json({ error: '只有旅程主人可以更改分享設定。' }, { status: 403 })
  }
  const updated = {
    ...record,
    viewOnly: typeof body.viewOnly === 'boolean' ? body.viewOnly : record.viewOnly,
    version: record.version + 1,
    updatedAt: new Date().toISOString(),
  }
  await writeSharedRecord(updated)
  return NextResponse.json(publicRecord(updated))
}

/** Owner-only: stop sharing and delete the cloud copy. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
  const record = await readSharedRecord(params.token)
  if (!record) return notFound()
  if (!secretMatches(ownerSecretOf(request), record.ownerSecretHash)) {
    return NextResponse.json({ error: '只有旅程主人可以停止分享。' }, { status: 403 })
  }
  // Remove the cloud PDFs too. The record goes last; file downloads check
  // the record first, so even a cleanup hiccup cannot leak a PDF.
  try {
    await deleteAllSharedFiles(params.token)
  } catch {
    /* best effort: record deletion below still revokes access */
  }
  await deleteSharedRecord(params.token)
  return NextResponse.json({ ok: true })
}
