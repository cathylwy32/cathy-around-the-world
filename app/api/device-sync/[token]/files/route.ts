import { NextRequest, NextResponse } from 'next/server'
import { MAX_PDF_BYTES, MAX_STICKER_IMAGE_BYTES } from '@/lib/shared-trip'
import { readDeviceRecord } from '@/lib/server/device-store'
import { IMAGE_EXTENSIONS, detectContentType, sanitizeFileName } from '@/lib/server/file-detect'
import { isValidToken, newFileId, secretMatches, writeSharedFile } from '@/lib/server/shared-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const notFound = () =>
  NextResponse.json({ error: '找不到裝置同步，可能已停止同步。' }, { status: 404 })

/**
 * Upload a reservation PDF or sticker image to device-sync storage so
 * the owner's other devices see the same files. Secret required.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!isValidToken(params.token)) return notFound()
  const record = await readDeviceRecord(params.token)
  if (!record) return notFound()
  if (!secretMatches(request.headers.get('x-sync-secret'), record.secretHash)) {
    return NextResponse.json({ error: '同步碼不正確或者已更換。', code: 'bad-secret' }, { status: 403 })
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
