import { PWA_ICONS } from '@/lib/pwa-icons'

export const runtime = 'nodejs'

/** Serves the PWA icons (embedded base64 PNGs) at /icons/<file>.png */
export function GET(_request: Request, { params }: { params: { file: string } }) {
  const data = PWA_ICONS[params.file]
  if (!data) return new Response('Not found', { status: 404 })
  return new Response(Buffer.from(data, 'base64'), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
