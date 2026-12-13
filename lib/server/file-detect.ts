/**
 * Shared upload validation for cloud files (friend sharing + device
 * sync): filename cleanup and magic-byte type detection. Never trust
 * the extension or declared MIME.
 */

/** Keep the original filename for display, minus any path tricks. */
export function sanitizeFileName(name: string, fallback: string): string {
  const base = name.split(/[\/]/).pop()?.trim().slice(0, 200) || fallback
  return base
}

export const IMAGE_EXTENSIONS: Record<string, string> = {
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
export function detectContentType(data: Buffer): string | null {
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

