import { NextRequest, NextResponse } from 'next/server'
import {
  REMOVED_MEMBER_MESSAGE,
  isRemovedName,
  isValidToken,
  publicRecord,
  readSharedRecord,
  writeSharedRecord,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** A friend joins via the invite link: record their name in members. */
export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) {
    return NextResponse.json({ error: '找不到這個分享連結。' }, { status: 404 })
  }
  let body: { name?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    /* name is optional */
  }
  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 40)
      : '朋友'
  const record = await readSharedRecord(params.token)
  if (!record) {
    return NextResponse.json(
      { error: '找不到這個分享連結，可能已被停止分享。' },
      { status: 404 },
    )
  }
  if (isRemovedName(record, name)) {
    return NextResponse.json(
      { error: REMOVED_MEMBER_MESSAGE, code: 'removed', ...publicRecord(record) },
      { status: 403 },
    )
  }
  const now = new Date().toISOString()
  const existing = record.trip.members.find(
    (member) => member.name.toLowerCase() === name.toLowerCase(),
  )
  const members = existing
    ? record.trip.members.map((member) =>
        member === existing ? { ...member, lastSeen: now } : member,
      )
    : [
        ...record.trip.members,
        {
          id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name,
          email: '',
          role: 'companion' as const,
          status: 'joined' as const,
          joinedAt: now,
          lastSeen: now,
        },
      ]
  const updated = {
    ...record,
    version: record.version + 1,
    updatedAt: now,
    trip: { ...record.trip, members },
  }
  await writeSharedRecord(updated)
  return NextResponse.json(publicRecord(updated))
}
