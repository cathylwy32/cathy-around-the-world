import { NextRequest, NextResponse } from 'next/server'
import { googleMapsDirectionsUrl } from '@/lib/map-utils'
import type { RouteMode, RouteModeChoice } from '@/lib/route-utils'

export const runtime = 'nodejs'

/**
 * Route estimate between two named places, no API key needed.
 * - Place name -> coordinates: Nominatim (OpenStreetMap), with Photon as
 *   a fallback. Requests are serialised with >=1.1s spacing and cached
 *   in-memory, per Nominatim's usage policy; a proper User-Agent is sent.
 * - Users write names like 「一蘭拉麵 淺草店」, 「澀谷 PARCO」 or
 *   "Hotel Forza Nagoya Sakae", which geocoders often cannot resolve
 *   verbatim (branch names too specific, wrong-city matches, hotels not
 *   in OSM at all). So resolution tries a ladder of query variants
 *   (strip branch/category/action suffixes, kanji and romaji area
 *   variants, airport synonyms, English token dropping, city context,
 *   finally area-level approximations) and scores candidates by name
 *   match + distance to the trip city / other end, rejecting
 *   wrong-city results instead of trusting the first hit.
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
/** Candidates further than this from the anchor (trip city / other end)
 *  are treated as wrong-city matches and rejected. Day trips like
 *  Tokyo -> Kawaguchiko (~90 km) still fit. */
const ANCHOR_MAX_KM = 150

type Place = {
  query: string
  name: string
  displayName: string
  latitude: number
  longitude: number
  /** Query variant that actually resolved (may differ from `query`). */
  matchedQuery: string
  /** True when only an area-level position could be found. */
  approximate: boolean
}

type Candidate = { name: string; displayName: string; latitude: number; longitude: number; type: string }

function errorJson(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function straightLineKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

// --- Name normalisation for matching (kanji variants across zh/ja) ---
const KANJI_CANONICAL: Record<string, string> = {
  恵: '惠', 渋: '澀', 浅: '淺', 东: '東', 臺: '台', 栄: '榮', 広: '廣', 浜: '濱',
  桜: '櫻', 竜: '龍', 亀: '龜', 駅: '驛', 沢: '澤', 辺: '邊', 斎: '齋', 斉: '齊',
  圧: '壓', 応: '應', 国: '國', 际: '際', 岛: '島', 桥: '橋', 车: '車',
  门: '門', 场: '場', 厅: '廳', 园: '園', 馆: '館', 饭: '飯', 乐: '樂', 庆: '慶',
}
const JP_KANJI: Record<string, string> = {
  惠: '恵', 澀: '渋', 淺: '浅', 廣: '広', 濱: '浜', 櫻: '桜', 龍: '竜', 龜: '亀',
  驛: '駅', 澤: '沢', 邊: '辺', 壓: '圧', 應: '応', 國際: '国際', 機場: '空港',
}
function canonical(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, '')
    .split('')
    .map((ch) => KANJI_CANONICAL[ch] || ch)
    .join('')
}
function toJapaneseKanji(text: string): string {
  let out = text
  for (const [from, to] of Object.entries(JP_KANJI)) out = out.split(from).join(to)
  return out
}

/** Romaji for common Japanese areas, so 「澀谷 PARCO」 can also be tried
 *  as "Shibuya PARCO" (Nominatim resolves the latter, not the former). */
const AREA_ROMAJI: Record<string, string> = {
  澀谷: 'Shibuya', 新宿: 'Shinjuku', 池袋: 'Ikebukuro', 銀座: 'Ginza', 淺草: 'Asakusa',
  上野: 'Ueno', 秋葉原: 'Akihabara', 原宿: 'Harajuku', 表參道: 'Omotesando', 六本木: 'Roppongi',
  惠比壽: 'Ebisu', 吉祥寺: 'Kichijoji', 中目黑: 'Nakameguro', 代官山: 'Daikanyama',
  榮: 'Sakae', 梅田: 'Umeda', 心齋橋: 'Shinsaibashi', 難波: 'Namba', 天神: 'Tenjin',
  博多: 'Hakata', 河原町: 'Kawaramachi', 祇園: 'Gion', 嵐山: 'Arashiyama',
}
const ROMAJI_AREA: Record<string, string[]> = Object.fromEntries(
  Object.entries(AREA_ROMAJI).map(([kanji, romaji]) => [romaji.toLowerCase(), [kanji, canonical(kanji)]]),
)

// --- Query variant generation ---
type Variant = { q: string; approximate: boolean }

const ACTION_SUFFIX = /(寄放行李|寄存行李|放行李|辦理入住|入住手續|入住|退房|check[-\s]?in|check[-\s]?out)$/i
const BRANCH_SUFFIX = /(旗艦店|分店|總店|本店|店)$/
const CATEGORY_SUFFIX = /(拉麵店|拉麵|餐廳|咖啡廳|咖啡店|咖啡館|咖啡|居酒屋|旅館|酒店|飯店|民宿|商場|百貨公司|百貨|藥妝店|藥妝)$/
const CATEGORY_SUFFIX_LATE = /(市場|公園|神社|寺廟|車站|站)$/

function stripSuffix(text: string, pattern: RegExp): string {
  const stripped = text.replace(pattern, '').trim()
  return stripped.length >= 1 ? stripped : text
}

function queryVariants(rawName: string, city: string): Variant[] {
  const name = rawName.trim().replace(/\s+/g, ' ')
  const tokens = name.split(/[\s・、,，/]+/).filter(Boolean)
  const variants: Variant[] = []
  const seen = new Set<string>()
  const add = (q: string, approximate = false) => {
    const query = q.trim().replace(/\s+/g, ' ')
    if (!query || query.length < 2) return
    const key = `${query}|${approximate ? 'a' : 'e'}`
    if (seen.has(key) || variants.some((v) => v.q === query && !v.approximate)) return
    seen.add(key)
    variants.push({ q: query, approximate })
  }

  const stripToken = (t: string) => stripSuffix(stripSuffix(stripSuffix(t, ACTION_SUFFIX), BRANCH_SUFFIX), CATEGORY_SUFFIX)

  const isLatin = (t: string) => /^[A-Za-z0-9&.'-]+$/.test(t)

  // Tier 0: as written, plus script/romaji spellings of the same name.
  add(name)
  add(toJapaneseKanji(name))
  for (const token of tokens) {
    const romaji = AREA_ROMAJI[token]
    if (romaji) add(name.split(token).join(romaji))
  }
  if (tokens.length > 1 && !tokens.every(isLatin)) add(tokens.join(''))

  // Tier 1: combined stripping — 「一蘭拉麵 淺草店」->「一蘭 淺草」,
  // 「東京晴空塔餐廳」->「東京晴空塔」, 「淺草旅館寄放行李」->「淺草」.
  const combined = tokens.map(stripToken).filter(Boolean).join(' ')
  if (combined !== name) {
    const bareArea = !combined.includes(' ') && combined.length <= 3 && !isLatin(combined)
    add(combined, bareArea)
  }
  add(stripSuffix(name, ACTION_SUFFIX))
  if (tokens.length > 1) {
    add(tokens.map((t) => stripSuffix(t, BRANCH_SUFFIX)).join(' '))
    if (!tokens.every(isLatin)) add([...tokens].reverse().join(' '))
  }
  // City prefix dropped: 「名古屋中部機場」->「中部機場」.
  if (city && name.startsWith(city) && name.length > city.length) add(name.slice(city.length).trim())
  // Airport synonyms: 機場 -> 國際機場 / 空港 (「中部國際機場」resolves,
  // 「名古屋中部機場」only finds a freight company near the airport).
  if (name.includes('機場')) {
    const bases = [city && name.startsWith(city) ? name.slice(city.length).trim() : '', name]
    for (const base of bases) {
      if (!base) continue
      add(base.replace(/機場/g, '國際機場'))
      add(base.replace(/機場/g, '国際空港'))
      add(base.replace(/機場/g, '空港'))
    }
  }
  // English names: drop leading Hotel/The, then drop tokens from the
  // front — "Hotel Forza Nagoya Sakae" -> "Forza Nagoya Sakae" ->
  // "Nagoya Sakae" (area-level, approximate: the hotel itself is not
  // in OSM, but Sakae district is, and that is honest for an estimate).
  if (tokens.length > 1 && tokens.every(isLatin)) {
    const withoutHotel = tokens.filter((t, i) => !(i === 0 && /^(hotel|the)$/i.test(t)))
    if (withoutHotel.length !== tokens.length) add(withoutHotel.join(' '))
    for (let drop = 1; drop < withoutHotel.length - 1; drop += 1) {
      add(withoutHotel.slice(drop).join(' '), drop >= withoutHotel.length - 2)
    }
    if (withoutHotel.length >= 2) {
      const lastTwo = withoutHotel.slice(-2)
      add([...lastTwo].reverse().join(' '), true)
    }
  }

  // Tier 2: with trip-city context (helps generic names; scoring still
  // rejects wrong-city hits, so this cannot hijack an exact match).
  if (city && !name.includes(city)) {
    add(`${name} ${city}`)
    if (combined && combined !== name) add(`${combined} ${city}`, combined.length <= 3)
  }

  // Tier 3: area-level fallbacks, clearly marked approximate.
  if (tokens.length > 1) {
    const last = stripToken(tokens[tokens.length - 1])
    if (last.length >= 2) add(city && !last.includes(city) ? `${last} ${city}` : last, true)
    const first = stripToken(tokens[0])
    if (first.length >= 2 && first !== last) add(city && !first.includes(city) ? `${first} ${city}` : first, true)
  }
  const lateStripped = stripSuffix(combined || name, CATEGORY_SUFFIX_LATE)
  if (lateStripped !== (combined || name)) add(lateStripped, lateStripped.length <= 3)

  return variants.slice(0, 16)
}

/** Core tokens a candidate must plausibly match (brand / place words). */
function coreTokens(rawName: string): string[] {
  const tokens = rawName.trim().split(/[\s・、,，/]+/).filter(Boolean)
  const cores: string[] = []
  for (const token of tokens) {
    const stripped = stripSuffix(stripSuffix(stripSuffix(token, ACTION_SUFFIX), BRANCH_SUFFIX), CATEGORY_SUFFIX)
    if (stripped.length >= 2) cores.push(stripped)
    if (token.length >= 2 && token !== stripped) cores.push(token)
  }
  return Array.from(new Set(cores))
}

function candidateMatchesName(candidate: Candidate, cores: string[]): boolean {
  const haystack = canonical(`${candidate.name} ${candidate.displayName}`)
  // A Latin brand token (PARCO, Forza) must appear; CJK cores match
  // after kanji canonicalisation; romaji area tokens also match their
  // kanji form (Sakae <-> 栄).
  const latinCores = cores.filter((c) => /^[A-Za-z0-9&.'-]+$/.test(c) && c.length >= 3 && !/^(hotel|the)$/i.test(c))
  if (latinCores.length) {
    // The brand token (first non-area Latin word: Forza, PARCO) must
    // appear — matching only the city/area words would accept a
    // different hotel in the same district.
    const brand = latinCores.find((c) => !ROMAJI_AREA[c.toLowerCase()]) || latinCores[0]
    if (haystack.includes(canonical(brand))) return true
    const kanjiForms = ROMAJI_AREA[brand.toLowerCase()]
    return Boolean(kanjiForms?.some((form) => haystack.includes(canonical(form))))
  }
  if (!cores.length) return true
  return cores.some((core) => haystack.includes(canonical(core)))
}

const TYPE_BONUS: Record<string, number> = {
  aerodrome: 8, mall: 6, marketplace: 6, restaurant: 5, hotel: 5, attraction: 5,
  museum: 4, park: 4, place_of_worship: 4, station: 3, administrative: 2,
}

function pickCandidate(
  candidates: Candidate[],
  variant: Variant,
  cores: string[],
  anchor: { latitude: number; longitude: number } | null,
): Candidate | null {
  let best: Candidate | null = null
  let bestScore = Number.POSITIVE_INFINITY
  candidates.forEach((candidate, rank) => {
    if (!Number.isFinite(candidate.latitude) || !Number.isFinite(candidate.longitude)) return
    const anchorKm = anchor ? straightLineKm(candidate, anchor) : 0
    if (anchor && anchorKm > ANCHOR_MAX_KM) return
    // Exact variants must name-match (rejects the parks Nominatim
    // returns for 「澀谷 PARCO」); approximate area variants are
    // already constrained by the anchor radius.
    if (!variant.approximate && !candidateMatchesName(candidate, [...cores, ...coreTokens(variant.q)])) return
    const exactName = canonical(candidate.name) === canonical(variant.q) ? 12 : 0
    const score = anchorKm + rank * 3 - exactName - (TYPE_BONUS[candidate.type] || 0)
    if (score < bestScore) {
      bestScore = score
      best = candidate
    }
  })
  return best
}

// --- Nominatim / Photon fetching with cache + polite serialisation ---
const candidateCache = new Map<string, Candidate[]>()
let nominatimChain: Promise<unknown> = Promise.resolve()
let lastNominatimAt = 0

function nominatimCandidates(query: string, anchor: { latitude: number; longitude: number } | null): Promise<Candidate[]> {
  const cacheKey = anchor
    ? `${query}@${anchor.latitude.toFixed(2)},${anchor.longitude.toFixed(2)}`
    : query
  const cached = candidateCache.get(cacheKey)
  if (cached !== undefined) return Promise.resolve(cached)
  const run = async (): Promise<Candidate[]> => {
    const wait = Math.max(0, lastNominatimAt + 1100 - Date.now())
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
    lastNominatimAt = Date.now()
    const viewbox = anchor
      ? `&viewbox=${anchor.longitude - 1.5},${anchor.latitude + 1.5},${anchor.longitude + 1.5},${anchor.latitude - 1.5}&bounded=0`
      : ''
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5${viewbox}&q=${encodeURIComponent(query)}`
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'zh-TW,ja,en', Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    })
    if (!response.ok) throw new Error(`nominatim ${response.status}`)
    const results = (await response.json()) as Array<Record<string, unknown>>
    const candidates: Candidate[] = (results || []).map((r) => ({
      name: String(r.name || query),
      displayName: String(r.display_name || r.name || query),
      latitude: Number(r.lat),
      longitude: Number(r.lon),
      type: String(r.type || ''),
    }))
    candidateCache.set(cacheKey, candidates)
    return candidates
  }
  const result = nominatimChain.then(run, run)
  nominatimChain = result.catch(() => undefined)
  return result
}

async function photonCandidates(query: string, anchor: { latitude: number; longitude: number } | null): Promise<Candidate[]> {
  const bias = anchor ? `&lat=${anchor.latitude}&lon=${anchor.longitude}` : ''
  const url = `https://photon.komoot.io/api/?limit=5${bias}&q=${encodeURIComponent(query)}`
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(12_000),
      })
      if (!response.ok) throw new Error(`photon ${response.status}`)
      const data = (await response.json()) as {
        features?: Array<{
          properties?: Record<string, unknown>
          geometry?: { coordinates?: [number, number] }
        }>
      }
      return (data.features || [])
        .filter((f) => f.geometry?.coordinates)
        .map((f) => {
          const props = f.properties || {}
          const [lon, lat] = f.geometry!.coordinates!
          const name = String(props.name || query)
          const area = [props.district, props.city, props.state, props.country].filter(Boolean).join(', ')
          return {
            name,
            displayName: area ? `${name}, ${area}` : name,
            latitude: Number(lat),
            longitude: Number(lon),
            type: String(props.osm_value || ''),
          }
        })
    } catch {
      // Photon occasionally drops connections; one retry, then give up
      // quietly — it is only a fallback and must not 502 the request.
      if (attempt === 1) return []
      await new Promise((resolve) => setTimeout(resolve, 600))
    }
  }
  return []
}

async function geocodeCity(city: string): Promise<{ latitude: number; longitude: number } | null> {
  if (!city) return null
  const candidates = await nominatimCandidates(city, null)
  const first = candidates.find((c) => Number.isFinite(c.latitude) && Number.isFinite(c.longitude))
  return first ? { latitude: first.latitude, longitude: first.longitude } : null
}

async function geocode(
  placeName: string,
  city: string,
  anchor: { latitude: number; longitude: number } | null,
): Promise<Place | null> {
  const variants = queryVariants(placeName, city)
  const cores = coreTokens(placeName)
  for (const variant of variants) {
    const candidates = await nominatimCandidates(variant.q, anchor)
    const picked = pickCandidate(candidates, variant, cores, anchor)
    if (picked) {
      return {
        query: placeName,
        name: picked.name,
        displayName: picked.displayName,
        latitude: picked.latitude,
        longitude: picked.longitude,
        matchedQuery: variant.q,
        approximate: variant.approximate,
      }
    }
  }
  // Photon fallback for the exact (non-approximate) variants only, with
  // the same name-match + anchor-radius guard rails.
  for (const variant of variants.filter((v) => !v.approximate).slice(0, 4)) {
    const candidates = await photonCandidates(variant.q, anchor)
    const picked = pickCandidate(candidates, variant, cores, anchor)
    if (picked) {
      return {
        query: placeName,
        name: picked.name,
        displayName: picked.displayName,
        latitude: picked.latitude,
        longitude: picked.longitude,
        matchedQuery: variant.q,
        approximate: false,
      }
    }
  }
  return null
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
    const cityAnchor = await geocodeCity(city)
    from = await geocode(fromName, city, cityAnchor)
    to = await geocode(toName, city, cityAnchor || from)
    // No city anchor and the start failed: anchor it on the destination.
    if (!from && to && !cityAnchor) from = await geocode(fromName, city, to)
    if (!from) return errorJson(`找不到地點「${fromName}」，請檢查名稱，或在 Google Maps 連結中查看。`, 404)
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
