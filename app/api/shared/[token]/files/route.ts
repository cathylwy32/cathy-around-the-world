import { NextRequest, NextResponse } from 'next/server'
import { MAX_PDF_BYTES, MAX_STICKER_IMAGE_BYTES } from '@/lib/shared-trip'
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
function sanitizeFileName(name: string, fallback: string): string {
  const base = name.split(/[\/]/).pop()?.trim().slice(0, 200) || fallback
  return base
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

/**
 * Detect the real file type from magic bytes — never trust the
 * extension or declared MIME. Returns null for anything that is not a
 * reservation PDF or a sticker image.
 */
function detectContentType(data: Buffer): string | null {
  if (data.length >= 5 && data.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf'
  }
  if (
    data.length >= 8 &&
    data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 &&
    data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg'
  }
  const head = data.subarray(0, 16).toString('latin1')
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif'
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString('latin1') === 'RIFF' &&
    data.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp'
  }
  // SVG is text: allow an XML prolog / comments before the <svg> root.
  // Served back with a sandbox CSP so it cannot run script same-origin.
  const textHead = data.subarray(0, 1024).toString('utf8').trimStart()
  if (
    (textHead.startsWith('<svg') || textHead.startsWith('<?xml')) &&
    textHead.includes('<svg')
  ) {
    return 'image/svg+xml'
  }
  return null
}

/**
 * Upload a reservation PDF or sticker image to the shared trip's cloud
 * storage. Anyone with the invite link may upload while sharing is
 * editable; in view-only mode only the owner (x-owner-secret) may.
 * Removed friends are blocked by name.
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
      { error: '這趟旅程目前是唯讀，只有旅程主人可以上傳檔案。' },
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
    return NextResponse.json({ error: '檔案是空的，請重新選擇。' }, { status: 400 })
  }
  const sizeCap = Math.max(MAX_PDF_BYTES, MAX_STICKER_IMAGE_BYTES)
  if (file.size > sizeCap) {
    return NextResponse.json(
      { error: '檔案太大（上限約 2.5 MB），請壓縮後再上傳。' },
      { status: 413 },
    )
  }

  const data = Buffer.from(await file.arrayBuffer())
  const contentType = detectContentType(data)
  if (!contentType) {
    return NextResponse.json({ error: '只支援 PDF 或圖片檔案。' }, { status: 400 })
  }
  const isPdf = contentType === 'application/pdf'
  if (data.length > (isPdf ? MAX_PDF_BYTES : MAX_STICKER_IMAGE_BYTES)) {
    return NextResponse.json(
      { error: '檔案太大（上限約 2.5 MB），請壓縮後再上傳。' },
      { status: 413 },
    )
  }

  const fileId = newFileId()
  const fallbackName = isPdf
    ? 'reservation.pdf'
    : `sticker.${IMAGE_EXTENSIONS[contentType] || 'png'}`
  let fileName = sanitizeFileName(file.name, fallbackName)
  if (isPdf && !fileName.toLowerCase().endsWith('.pdf')) fileName = `${fileName}.pdf`
  const meta = await writeSharedFile(params.token, fileId, data, fileName, contentType)
  return NextResponse.json(
    { fileId, fileName: meta.fileName, fileSize: meta.fileSize, contentType },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  )
}
