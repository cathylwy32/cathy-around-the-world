import { NextRequest, NextResponse } from 'next/server'
import { MAX_PDF_BYTES } from '@/lib/shared-trip'
import {
  REMOVED_MEMBER_MESSAGE,
  isRemovedName,
  isValidToken,
  memberNameFromHeader,
  newFileId,
  readSharedRecord,
  secretMatches,
  writeSharedFile,
} from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const notFound = () =>
  NextResponse.json({ error: '找不到這個分享連結，可能已被停止分享。' }, { status: 404 })

/** Keep the original filename for display, minus any path tricks. */
function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop()?.trim().slice(0, 200) || 'reservation.pdf'
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`
}

/**
 * Upload a reservation PDF to the shared trip's cloud storage.
 * Anyone with the invite link may upload while sharing is editable;
 * in view-only mode only the owner (x-owner-secret) may.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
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
      { error: '這趟旅程目前是唯讀，只有旅程主人可以上傳 PDF。' },
      { status: 403 },
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: '上傳格式不正確。' }, { status: 400 })
  }
  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '找不到上傳的檔案。' }, { status: 400 })
  }
  if (file.size === 0) {
    return NextResponse.json({ error: '檔案是空的，請重新選擇 PDF。' }, { status: 400 })
  }
  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: 'PDF 太大（上限約 2.5 MB），請壓縮後再上傳。' },
      { status: 413 },
    )
  }

  const data = Buffer.from(await file.arrayBuffer())
  // Trust magic bytes, not the extension or declared MIME type.
  if (data.length < 5 || data.subarray(0, 5).toString('latin1') !== '%PDF-') {
    return NextResponse.json({ error: '只支援 PDF 檔案。' }, { status: 400 })
  }

  const fileId = newFileId()
  const fileName = sanitizeFileName(file.name)
  const meta = await writeSharedFile(params.token, fileId, data, fileName)
  return NextResponse.json(
    { fileId, fileName: meta.fileName, fileSize: meta.fileSize },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  )
}
