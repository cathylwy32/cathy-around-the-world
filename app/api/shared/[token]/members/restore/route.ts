import { NextRequest, NextResponse } from 'next/server'
import {
  isValidToken,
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

/**
 * Owner-only: allow a previously removed friend back. Their name leaves
 * removedNames; opening the invite link again rejoins them as a member.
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
    return NextResponse.json(
      { error: '只有旅程主人可以允許朋友重新加入。' },
      { status: 403 },
    )
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
  if (!name) {
    return NextResponse.json({ error: '請提供朋友名字。' }, { status: 400 })
  }

  const removedNames = removedNamesOf(record).filter(
    (removed) => normalizeMemberName(removed) !== normalizeMemberName(name),
  )
  if (removedNames.length === removedNamesOf(record).length) {
    // Not blocked in the first place: nothing to do.
    return NextResponse.json(publicRecord(record))
  }

  const updated = {
    ...record,
    version: record.version + 1,
    updatedAt: new Date().toISOString(),
    removedNames,
  }
  await writeSharedRecord(updated)
  return NextResponse.json(publicRecord(updated))
}
