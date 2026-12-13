import { NextRequest, NextResponse } from 'next/server'
import { MAX_DEVICE_PAYLOAD_BYTES, sanitizeDevicePayload } from '@/lib/device-sync'
import {
  deleteDeviceRecord,
  publicDeviceRecord,
  readDeviceRecord,
  writeDeviceRecord,
  type DeviceSyncRecord,
} from '@/lib/server/device-store'
import {
  deleteAllSharedFiles,
  hashSecret,
  isValidToken,
  newOwnerSecret,
  secretMatches,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const notFound = () =>
  NextResponse.json({ error: '找不到裝置同步，可能已停止同步。' }, { status: 404 })
const forbidden = () =>
  NextResponse.json(
    { error: '同步碼不正確或者已更換，請喺已連結嘅裝置拎新同步碼重新連結。', code: 'bad-secret' },
    { status: 403 },
  )

/** Every operation needs the sync secret in the x-sync-secret header. */
async function authorize(
  request: NextRequest,
  token: string,
): Promise<{ record: DeviceSyncRecord } | { error: NextResponse }> {
  if (!isValidToken(token)) return { error: notFound() }
  const record = await readDeviceRecord(token)
  if (!record) return { error: notFound() }
  if (!secretMatches(request.headers.get('x-sync-secret'), record.secretHash)) {
    return { error: forbidden() }
  }
  return { record }
}

export async function GET(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  const auth = await authorize(request, params.token)
  if ('error' in auth) return auth.error
  return NextResponse.json(publicDeviceRecord(auth.record), {
    headers: { 'Cache-Control': 'no-store' },
  })
}

/** Push updated trips. Optimistic concurrency via baseVersion (409 on race). */
export async function PUT(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  const raw = await request.text()
  if (raw.length > MAX_DEVICE_PAYLOAD_BYTES) {
    return NextResponse.json({ error: '行程資料太大，未能同步。' }, { status: 413 })
  }
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: '請求格式不正確。' }, { status: 400 })
  }
  const auth = await authorize(request, params.token)
  if ('error' in auth) return auth.error
  const { record } = auth
  if (typeof body.baseVersion !== 'number' || body.baseVersion !== record.version) {
    return NextResponse.json(
      { error: '另一部裝置剛剛更新咗，已載入最新版本。', ...publicDeviceRecord(record) },
      { status: 409 },
    )
  }
  const payload = sanitizeDevicePayload(body.payload)
  if (!payload) {
    return NextResponse.json({ error: '行程資料不完整，未能同步。' }, { status: 400 })
  }
  const updated: DeviceSyncRecord = {
    ...record,
    version: record.version + 1,
    updatedAt: new Date().toISOString(),
    payload,
  }
  await writeDeviceRecord(updated)
  return NextResponse.json(publicDeviceRecord(updated))
}

/** Rotate the sync secret: old code/link stops working immediately. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  const auth = await authorize(request, params.token)
  if ('error' in auth) return auth.error
  const secret = newOwnerSecret()
  const updated: DeviceSyncRecord = {
    ...auth.record,
    secretHash: hashSecret(secret),
    version: auth.record.version + 1,
    updatedAt: new Date().toISOString(),
  }
  await writeDeviceRecord(updated)
  return NextResponse.json({ ...publicDeviceRecord(updated), secret })
}

/** Stop device sync: delete the cloud copy and its files. Local trips stay. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  const auth = await authorize(request, params.token)
  if ('error' in auth) return auth.error
  try {
    await deleteAllSharedFiles(params.token)
  } catch {
    /* best effort: record deletion below still revokes access */
  }
  await deleteDeviceRecord(params.token)
  return NextResponse.json({ ok: true })
}
