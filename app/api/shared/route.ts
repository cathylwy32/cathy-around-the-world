import { NextRequest, NextResponse } from 'next/server'
import { sanitizeTripForShare } from '@/lib/shared-trip'
import {
  MAX_TRIP_BYTES,
  hashSecret,
  newOwnerSecret,
  newToken,
  publicRecord,
  writeSharedRecord,
  type SharedTripRecord,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Create a cloud-shared trip. Returns the invite token + one-time owner secret. */
export async function POST(request: NextRequest) {
  const raw = await request.text()
  if (raw.length > MAX_TRIP_BYTES) {
    return NextResponse.json({ error: '旅程資料太大，未能分享。' }, { status: 413 })
  }
  let body: { trip?: unknown; ownerName?: unknown }
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: '請求格式不正確。' }, { status: 400 })
  }
  const trip = sanitizeTripForShare(body.trip)
  if (!trip) {
    return NextResponse.json({ error: '旅程資料不完整，未能分享。' }, { status: 400 })
  }
  const ownerName =
    typeof body.ownerName === 'string' && body.ownerName.trim()
      ? body.ownerName.trim().slice(0, 80)
      : '旅程主人'
  if (!trip.members.some((member) => member.status === 'owner')) {
    trip.members = [
      { id: 'owner', name: ownerName, email: '', role: 'planner', status: 'owner', joinedAt: new Date().toISOString() },
      ...trip.members,
    ]
  } else {
    trip.members = trip.members.map((member) =>
      member.status === 'owner' ? { ...member, name: ownerName } : member,
    )
  }

  const ownerSecret = newOwnerSecret()
  const now = new Date().toISOString()
  const record: SharedTripRecord = {
    token: newToken(),
    version: 1,
    createdAt: now,
    updatedAt: now,
    viewOnly: false,
    ownerSecretHash: hashSecret(ownerSecret),
    trip,
    removedNames: [],
  }
  await writeSharedRecord(record)
  return NextResponse.json({ ...publicRecord(record), ownerSecret }, { status: 201 })
}
