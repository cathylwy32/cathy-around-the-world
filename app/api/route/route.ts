import { NextRequest, NextResponse } from 'next/server'
import { googleMapsDirectionsUrl } from '@/lib/map-utils'
import type { RouteMode, RouteModeChoice } from '@/lib/route-utils'

export const runtime = 'nodejs'

/**
 * Route estimate between two named places, no API key needed.
 * - Place name -> coordinates: Nominatim (OpenStreetMap). Requests are
 *   serialised with >=1.1s spacing and cached in-memory, per its usage
 *   policy; a proper User-Agent is sent.
 * - Road route time/distance: FOSSGIS OSRM (routing.openstreetmap.de),
 *   which serves real car AND foot profiles. (The public OSRM demo at
 *   router.project-osrm.org only has car data — its "foot" profile
 *   returns driving times, verified 2026-12-12 — so it is only used as
 *   a driving fallback.) There is no transit routing here; the Google
 *   Maps link lets the user pick public transport themselves.
 * - mode=auto: walking when the two places are <=1.5 km apart
 *   (straight line), driving otherwise.
 */
const CACHE_SECONDS = 86_400
const USER_AGENT = 'CathyAroundTheWorld/1.0 (personal travel planner; https://github.com/cathylwy32/cathy-around-the-world)'
const WALKING_AUTO_MAX_KM = 1.5

type Place = { query: string; name: string; displayName: string; latitude: number; longitude: number }

function errorJson(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

// --- Nominatim geocoding with cache + polite serialisation ---
const geocodeCache = new Map<string, Place | null>()
let nominatimChain: Promise<unknown> = Promise.resolve()
let lastNominatimAt = 0

function nominatimSearch(query: string): Promise<Place | null> {
  const cached = geocodeCache.get(query)
  if (cached !== undefined) return Promise.resolve(cached)
  const run = async (): Promise<Place | null> => {
    const wait = Math.max(0, lastNominatimAt + 1100 - Date.now())
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
    lastNominatimAt = Date.now()
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'zh-TW,ja,en', Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    })
    if (!response.ok) throw new Error(`nominatim ${response.status}`)
    const results = (await response.json()) as Array<Record<string, unknown>>
    const first = results?.[0]
    const place: Place | null = first
      ? {
          query,
          name: String(first.name || query),
          displayName: String(first.display_name || first.name || query),
          latitude: Number(first.lat),
          longitude: Number(first.lon),
        }
      : null
    if (place && (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude))) {
      geocodeCache.set(query, null)
      return null
    }
    geocodeCache.set(query, place)
    return place
  }
  const result = nominatimChain.then(run, run)
  nominatimChain = result.catch(() => undefined)
  return result
}

async function geocode(placeName: string, city: string): Promise<Place | null> {
  // Plain name first: "台北101, 台北" mis-resolves in Nominatim while
  // "台北101" is exact. The city is only a disambiguation check: if the
  // plain result lands far from the trip city (generic names like
  // 中央公園), retry with the city appended and keep the closer match.
  const plain = await nominatimSearch(placeName)
  if (!city || placeName.includes(city)) return plain ? { ...plain, query: placeName } : null
  const cityPlace = await nominatimSearch(city)
  if (plain && (!cityPlace || straightLineKm(plain, cityPlace) <= 150)) {
    return { ...plain, query: placeName }
  }
  const withCity = await nominatimSearch(`${placeName}, ${city}`)
  const best = withCity && (!plain || !cityPlace || straightLineKm(withCity, cityPlace) < straightLineKm(plain, cityPlace))
    ? withCity
    : plain
  return best ? { ...best, query: placeName } : null
}

// --- OSRM routing ---
type OsrmResponse = { code?: string; routes?: Array<{ duration?: number; distance?: number }> }

async function osrmRoute(from: Place, to: Place, mode: RouteMode): Promise<{ durationSeconds: number; distanceMeters: number; source: string; sourceUrl: string }> {
  const coords = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`
  const service = mode === 'walking' ? 'routed-foot' : 'routed-car'
  const endpoints = [
    {
      url: `https://routing.openstreetmap.de/${service}/route/v1/driving/${coords}?overview=false`,
      source: 'OpenStreetMap 路線（FOSSGIS OSRM）',
      sourceUrl: 'https://routing.openstreetmap.de/',
    },
    ...(mode === 'driving'
      ? [{
          url: `https://router.project-osrm.org/route/v1/driving/${coords}?overview=false`,
          source: 'OpenStreetMap 路線（OSRM）',
          sourceUrl: 'https://project-osrm.org/',
        }]
      : []),
  ]
  let lastError: Error | null = null
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint.url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        next: { revalidate: CACHE_SECONDS },
        signal: AbortSignal.timeout(12_000),
      })
      if (!response.ok) throw new Error(`osrm ${response.status}`)
      const data = (await response.json()) as OsrmResponse
      const route = data.routes?.[0]
      if (data.code !== 'Ok' || !route || typeof route.duration !== 'number' || typeof route.distance !== 'number') {
        throw new Error(`osrm code ${data.code || 'unknown'}`)
      }
      return { durationSeconds: route.duration, distanceMeters: route.distance, source: endpoint.source, sourceUrl: endpoint.sourceUrl }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('osrm failed')
    }
  }
  throw lastError || new Error('osrm failed')
}

function straightLineKm(a: Place, b: Place): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const fromName = (params.get('from') || '').trim()
  const toName = (params.get('to') || '').trim()
  const city = (params.get('city') || '').trim()
  const modeParam = (params.get('mode') || 'auto').trim().toLowerCase()

  if (!fromName || !toName) return errorJson('請提供 from 與 to 兩個地點。', 400)
  if (fromName.length > 120 || toName.length > 120 || city.length > 60) return errorJson('地點名稱太長，請重新輸入。', 400)
  if (!['auto', 'driving', 'walking'].includes(modeParam)) return errorJson('mode 只支援 auto、driving 或 walking。', 400)
  if (fromName === toName) return errorJson('起點與終點相同，不需要路線。', 400)
  const requestedMode = modeParam as RouteModeChoice

  let from: Place | null
  let to: Place | null
  try {
    from = await geocode(fromName, city)
    if (!from) return errorJson(`找不到地點「${fromName}」，請檢查名稱，或在 Google Maps 連結中查看。`, 404)
    to = await geocode(toName, city)
    if (!to) return errorJson(`找不到地點「${toName}」，請檢查名稱，或在 Google Maps 連結中查看。`, 404)
  } catch {
    return errorJson('暫時無法查詢地點位置，請稍後再試。', 502)
  }

  const mode: RouteMode = requestedMode === 'auto'
    ? (straightLineKm(from, to) <= WALKING_AUTO_MAX_KM ? 'walking' : 'driving')
    : requestedMode

  let route: Awaited<ReturnType<typeof osrmRoute>>
  try {
    route = await osrmRoute(from, to, mode)
  } catch {
    return errorJson('暫時無法計算路線，請稍後再試，或開啟 Google Maps 查看。', 502)
  }

  const withCity = (name: string) => (city && !name.includes(city) ? `${name} ${city}` : name)
  const googleMapsUrl = googleMapsDirectionsUrl({
    origin: withCity(fromName),
    destination: withCity(toName),
    travelMode: mode,
  })

  return NextResponse.json(
    {
      from,
      to,
      mode,
      requestedMode,
      durationMinutes: Math.max(1, Math.round(route.durationSeconds / 60)),
      distanceKm: Math.round((route.distanceMeters / 1000) * 100) / 100,
      googleMapsUrl,
      source: route.source,
      sourceUrl: route.sourceUrl,
      fetchedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400` } },
  )
}
