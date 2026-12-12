import { NextRequest, NextResponse } from 'next/server'
import {
  isRemovedName,
  isValidToken,
  normalizeMemberName,
  ownerMemberName,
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

/**
 * Owner-only: remove a friend from the shared trip. The friend is taken
 * out of members and their display name is blocked (removedNames), so
 * they can no longer push edits, upload/delete PDFs, or rejoin with the
 * same name until the owner restores them.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    /* handled by the name check below */
  }
  const record = await readSharedRecord(params.token)
  if (!record) return notFound()

  const secret =
    request.headers.get('x-owner-secret') ||
    (typeof body.ownerSecret === 'string' ? body.ownerSecret : null)
  if (!secretMatches(secret, record.ownerSecretHash)) {
    return NextResponse.json({ error: '只有旅程主人可以移出朋友。' }, { status: 403 })
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
  if (!name) {
    return NextResponse.json({ error: '請提供要移出嘅朋友名字。' }, { status: 400 })
  }
  if (normalizeMemberName(name) === normalizeMemberName(ownerMemberName(record))) {
    return NextResponse.json({ error: '唔可以移出旅程主人自己。' }, { status: 400 })
  }

  const member = record.trip.members.find(
    (item) =>
      item.status !== 'owner' &&
      normalizeMemberName(item.name) === normalizeMemberName(name),
  )
  if (!member) {
    if (isRemovedName(record, name)) {
      // Already removed: idempotent, return the current record.
      return NextResponse.json(publicRecord(record))
    }
    return NextResponse.json(
      { error: '找不到呢位朋友，可能已被移出。' },
      { status: 404 },
    )
  }

  const removedNames = isRemovedName(record, member.name)
    ? removedNamesOf(record)
    : [...removedNamesOf(record), member.name]
  const updated = {
    ...record,
    version: record.version + 1,
    updatedAt: new Date().toISOString(),
    removedNames,
    trip: {
      ...record.trip,
      members: record.trip.members.filter(
        (item) => normalizeMemberName(item.name) !== normalizeMemberName(member.name),
      ),
    },
  }
  await writeSharedRecord(updated)
  return NextResponse.json(publicRecord(updated))
}
