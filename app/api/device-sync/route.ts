import { NextRequest, NextResponse } from 'next/server'
import { MAX_DEVICE_PAYLOAD_BYTES, sanitizeDevicePayload } from '@/lib/device-sync'
import { publicDeviceRecord, writeDeviceRecord, type DeviceSyncRecord } from '@/lib/server/device-store'
import { hashSecret, newOwnerSecret, newToken } from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Turn on personal device sync: creates a cloud record holding all of
 * the owner's trips. Returns the token + one-time secret; together they
 * form the sync code/link for the owner's other devices. Treat them
 * like a password — anyone holding them can read and edit every trip.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text()
  if (raw.length > MAX_DEVICE_PAYLOAD_BYTES) {
    return NextResponse.json({ error: '行程資料太大，未能開啟裝置同步。' }, { status: 413 })
  }
  let body: { payload?: unknown }
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: '請求格式不正確。' }, { status: 400 })
  }
  const payload = sanitizeDevicePayload(body.payload)
  if (!payload) {
    return NextResponse.json({ error: '行程資料不完整，未能開啟裝置同步。' }, { status: 400 })
  }
  const secret = newOwnerSecret()
  const now = new Date().toISOString()
  const record: DeviceSyncRecord = {
    token: newToken(),
    version: 1,
    createdAt: now,
    updatedAt: now,
    secretHash: hashSecret(secret),
    payload,
  }
  await writeDeviceRecord(record)
  return NextResponse.json({ ...publicDeviceRecord(record), secret }, { status: 201 })
}
