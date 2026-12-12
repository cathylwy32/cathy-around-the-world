import { NextRequest, NextResponse } from 'next/server'
import { BEST_MATCH_MODEL, geocodingQuery, modelForCountry, weatherCodeInfo } from '@/lib/weather-utils'

export const runtime = 'nodejs'

/**
 * Weather sync proxy.
 * - City -> coordinates via Open-Meteo geocoding API.
 * - Forecast via Open-Meteo forecast API, selecting the destination
 *   country's national weather-service model where one exists
 *   (e.g. JP -> JMA jma_seamless, KR -> KMA kma_seamless).
 * - If that model currently returns no data (verified for KMA/BOM at
 *   time of writing) or the country has no dedicated model, fall back
 *   to best_match and say so in the response — never claim "official".
 */
const CACHE_SECONDS = 900

type Place = {
  name: string
  country: string | null
  countryCode: string | null
  admin1: string | null
  latitude: number
  longitude: number
  timezone: string | null
}

type ForecastResponse = {
  timezone?: string
  current?: {
    time?: string
    temperature_2m?: number | null
    relative_humidity_2m?: number | null
    weather_code?: number | null
    wind_speed_10m?: number | null
    precipitation?: number | null
  }
  daily?: {
    time?: string[]
    weather_code?: (number | null)[]
    temperature_2m_max?: (number | null)[]
    temperature_2m_min?: (number | null)[]
    precipitation_probability_max?: (number | null)[]
    precipitation_sum?: (number | null)[]
  }
}

function errorJson(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function fetchJson<T>(url: string, refresh: boolean): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    ...(refresh ? { cache: 'no-store' as const } : { next: { revalidate: CACHE_SECONDS } }),
    signal: AbortSignal.timeout(12_000),
  })
  if (!response.ok) throw new Error(`upstream ${response.status}`)
  return (await response.json()) as T
}

async function geocode(city: string, refresh: boolean): Promise<Place | null> {
  const queries = Array.from(new Set([geocodingQuery(city), city.trim()]))
  for (const query of queries) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=zh&format=json`
    const data = await fetchJson<{ results?: Array<Record<string, unknown>> }>(url, refresh)
    const results = data.results || []
    if (!results.length) continue
    // Prefer the largest matching place (e.g. Toronto, CA over Toronto, Kansas).
    const best = [...results].sort(
      (a, b) => Number(b.population || 0) - Number(a.population || 0),
    )[0]
    return {
      name: String(best.name || city),
      country: best.country ? String(best.country) : null,
      countryCode: best.country_code ? String(best.country_code) : null,
      admin1: best.admin1 ? String(best.admin1) : null,
      latitude: Number(best.latitude),
      longitude: Number(best.longitude),
      timezone: best.timezone ? String(best.timezone) : null,
    }
  }
  return null
}

async function forecast(place: Place, modelId: string, refresh: boolean): Promise<ForecastResponse> {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum',
    forecast_days: '7',
    timezone: 'auto',
    models: modelId,
  })
  return fetchJson<ForecastResponse>(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, refresh)
}

function hasData(data: ForecastResponse): boolean {
  if (typeof data.current?.temperature_2m === 'number') return true
  return (data.daily?.temperature_2m_max || []).some((value) => typeof value === 'number')
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const city = (params.get('city') || '').trim()
  const latParam = params.get('lat')
  const lonParam = params.get('lon')
  const refresh = params.get('refresh') === '1'

  if (city.length > 80) return errorJson('城市名稱太長，請重新輸入。', 400)

  let place: Place
  try {
    if (city) {
      const found = await geocode(city, refresh)
      if (!found) return errorJson(`找不到「${city}」，請檢查拼寫，或試試英文城市名（例如 Seoul、Taipei）。`, 404)
      place = found
    } else if (latParam !== null || lonParam !== null) {
      const latitude = Number(latParam)
      const longitude = Number(lonParam)
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        return errorJson('座標參數不正確。', 400)
      }
      const countryCode = (params.get('countryCode') || '').toUpperCase()
      if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) return errorJson('countryCode 參數不正確。', 400)
      place = {
        name: (params.get('name') || '自訂位置').slice(0, 80),
        country: params.get('country')?.slice(0, 80) || null,
        countryCode: countryCode || null,
        admin1: null,
        latitude,
        longitude,
        timezone: null,
      }
    } else {
      return errorJson('請提供 city，或 lat 與 lon 參數。', 400)
    }
  } catch {
    return errorJson('暫時無法查詢城市位置，請稍後再試。', 502)
  }

  const preferred = modelForCountry(place.countryCode)
  let model = preferred
  let fallbackFrom: string | null = null
  let data: ForecastResponse
  try {
    data = await forecast(place, preferred.id, refresh)
    if (!hasData(data) && preferred.id !== BEST_MATCH_MODEL.id) {
      fallbackFrom = preferred.label
      model = BEST_MATCH_MODEL
      data = await forecast(place, BEST_MATCH_MODEL.id, refresh)
    }
  } catch {
    return errorJson('暫時無法取得天氣資料，請稍後再試。', 502)
  }

  if (!hasData(data)) return errorJson('此地點暫時沒有可用天氣資料，請稍後再試。', 502)

  const currentInfo = weatherCodeInfo(data.current?.weather_code)
  const daily = (data.daily?.time || []).map((date, index) => {
    const code = data.daily?.weather_code?.[index] ?? null
    const info = weatherCodeInfo(code)
    return {
      date,
      weatherCode: code,
      label: info.label,
      kind: info.kind,
      high: data.daily?.temperature_2m_max?.[index] ?? null,
      low: data.daily?.temperature_2m_min?.[index] ?? null,
      precipitationProbability: data.daily?.precipitation_probability_max?.[index] ?? null,
      precipitationSum: data.daily?.precipitation_sum?.[index] ?? null,
    }
  })

  return NextResponse.json(
    {
      place: { ...place, timezone: data.timezone || place.timezone },
      model: { id: model.id, label: model.label, official: model.official, fallbackFrom },
      source: 'Open-Meteo',
      sourceUrl: 'https://open-meteo.com/',
      current: {
        time: data.current?.time || null,
        temperature: data.current?.temperature_2m ?? null,
        humidity: data.current?.relative_humidity_2m ?? null,
        weatherCode: data.current?.weather_code ?? null,
        label: currentInfo.label,
        kind: currentInfo.kind,
        windSpeed: data.current?.wind_speed_10m ?? null,
        precipitation: data.current?.precipitation ?? null,
      },
      daily,
      fetchedAt: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': refresh
          ? 'no-store'
          : `public, max-age=0, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=1800`,
      },
    },
  )
}
