import { NextRequest, NextResponse } from 'next/server'
import { CURRENCY_CODES, isCurrencyCode } from '@/lib/fx'

export const runtime = 'nodejs'

/**
 * Live FX proxy. Source: ExchangeRate-API open endpoint (open.er-api.com),
 * no API key required and it covers all 15 supported currencies
 * (Frankfurter was tested and is missing TWD/VND, so it is not used).
 * Upstream refreshes roughly daily; we cache for 5 minutes.
 */
const UPSTREAM = 'https://open.er-api.com/v6/latest'
const CACHE_SECONDS = 300

type UpstreamResponse = {
  result?: string
  base_code?: string
  rates?: Record<string, number>
  time_last_update_utc?: string
  time_next_update_utc?: string
  'error-type'?: string
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const from = (params.get('from') || 'JPY').toUpperCase()
  const to = (params.get('to') || 'HKD').toUpperCase()

  if (!isCurrencyCode(from) || !isCurrencyCode(to)) {
    return NextResponse.json(
      { error: `不支援的幣別。支援：${CURRENCY_CODES.join(', ')}` },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  let upstream: UpstreamResponse
  try {
    const response = await fetch(`${UPSTREAM}/${from}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`upstream ${response.status}`)
    upstream = (await response.json()) as UpstreamResponse
  } catch {
    return NextResponse.json(
      { error: '暫時無法取得實時匯率，請稍後再試。' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  if (upstream.result !== 'success' || !upstream.rates) {
    return NextResponse.json(
      { error: '匯率來源回傳異常，請稍後再試。' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const rates: Record<string, number> = {}
  for (const code of CURRENCY_CODES) {
    const value = code === from ? 1 : upstream.rates[code]
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      return NextResponse.json(
        { error: `匯率來源缺少 ${code} 的匯率，請稍後再試。` },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    rates[code] = value
  }

  return NextResponse.json(
    {
      from,
      to,
      rate: rates[to],
      rates,
      source: 'ExchangeRate-API (open.er-api.com)',
      sourceUrl: 'https://www.exchangerate-api.com/docs/free',
      updatedAt: upstream.time_last_update_utc || null,
      nextUpdateAt: upstream.time_next_update_utc || null,
      fetchedAt: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=600`,
      },
    },
  )
}
