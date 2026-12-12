'use client'

import { Car, Footprints, LoaderCircle, MapPinned } from 'lucide-react'
import { useEffect, useState } from 'react'
import { googleMapsDirectionsUrl } from '@/lib/map-utils'
import { formatDistance, formatDuration, routeModeLabel, type RouteMode, type RouteModeChoice, type RouteResult } from '@/lib/route-utils'

/**
 * Automatic route leg shown between two sights in a day's timeline:
 * estimated driving/walking time + distance, with a Google Maps link.
 * Results are cached in memory and localStorage (7 days) so the same
 * pair of places is not fetched again. On any failure it still shows
 * the Google Maps link (transit mode, no invented time).
 */

const CACHE_KEY = 'cathy-world-route-v2'
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const memoryCache = new Map<string, RouteResult>()

function cacheId(from: string, to: string, city: string, mode: RouteModeChoice) {
  return `${from}|${to}|${city}|${mode}`
}

function readStoredCache(id: string): RouteResult | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, { at: number; result: RouteResult }>
    const entry = parsed?.[id]
    if (entry && Date.now() - entry.at < CACHE_TTL_MS && entry.result) return entry.result
  } catch {
    /* ignore broken cache */
  }
  return null
}

function writeStoredCache(id: string, result: RouteResult) {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    const parsed = (raw ? JSON.parse(raw) : {}) as Record<string, { at: number; result: RouteResult }>
    parsed[id] = { at: Date.now(), result }
    // Keep the cache small: drop the oldest entries beyond 120.
    const entries = Object.entries(parsed).sort((a, b) => b[1].at - a[1].at).slice(0, 120)
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    /* storage full/unavailable: memory cache still applies */
  }
}

export function RouteSegment({ from, to, city = '' }: { from: string; to: string; city?: string }) {
  const [choice, setChoice] = useState<RouteModeChoice>('auto')
  const [result, setResult] = useState<RouteResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const id = cacheId(from, to, city, choice)
    const cached = memoryCache.get(id) || readStoredCache(id)
    if (cached) {
      memoryCache.set(id, cached)
      setResult(cached)
      setFailed(false)
      setLoading(false)
      return
    }
    setLoading(true)
    setFailed(false)
    const params = new URLSearchParams({ from, to, mode: choice })
    if (city) params.set('city', city)
    fetch(`/api/route?${params.toString()}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`route ${response.status}`)
        return (await response.json()) as RouteResult
      })
      .then((data) => {
        memoryCache.set(id, data)
        writeStoredCache(id, data)
        if (!cancelled) {
          setResult(data)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResult(null)
          setFailed(true)
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [from, to, city, choice])

  const activeMode: RouteMode | null = result?.mode || (choice === 'auto' ? null : choice)
  const fallbackMapsUrl = googleMapsDirectionsUrl({
    origin: city && !from.includes(city) ? `${from} ${city}` : from,
    destination: city && !to.includes(city) ? `${to} ${city}` : to,
    travelMode: 'transit',
  })
  const mapsUrl = result?.googleMapsUrl || fallbackMapsUrl

  return (
    <div className="timeline-item route-segment-row" aria-label={`由${from}到${to}的路線`}>
      <div className="timeline-time" aria-hidden="true" />
      <div className="route-segment-node" aria-hidden="true" />
      <div className="route-segment">
        <span className="route-segment-line" aria-hidden="true" />
        {loading ? (
          <span className="route-segment-status">
            <LoaderCircle size={14} className="route-segment-spinner" />
            計算去「{to}」的路線中…
          </span>
        ) : result ? (
          <span className="route-segment-main">
            {result.mode === 'walking' ? <Footprints size={15} /> : <Car size={15} />}
            <strong>
              {routeModeLabel(result.mode)}
              {formatDuration(result.durationMinutes)}
            </strong>
            <span className="route-segment-distance">{formatDistance(result.distanceKm)}</span>
          </span>
        ) : (
          <span className="route-segment-status">暫時計不到預計時間，可開啟 Google Maps 查看點去。</span>
        )}
        <span className="route-segment-actions">
          <span className="route-mode-toggle" role="group" aria-label="交通方式">
            {(['driving', 'walking'] as RouteMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={activeMode === mode ? 'active' : ''}
                aria-pressed={activeMode === mode}
                onClick={() => setChoice(mode)}
              >
                {mode === 'driving' ? <Car size={12} /> : <Footprints size={12} />}
                {routeModeLabel(mode)}
              </button>
            ))}
          </span>
          {mapsUrl && (
            <a className="map-route-link" href={mapsUrl} target="_blank" rel="noopener noreferrer">
              <MapPinned size={14} />
              Google Maps 路線
            </a>
          )}
        </span>
        {result && !loading && (
          <span className="route-segment-note">
            {[result.from, result.to]
              .filter((place) => place.approximate)
              .map((place) => `「${place.query}」以${place.name}附近位置估算；`)
              .join('')}
            {result.mode === 'driving' ? '駕車時間不含塞車；' : ''}坐公共交通請開 Google Maps 查看班次。
          </span>
        )}
        {failed && !loading && <span className="route-segment-note">地點名稱可能找不到對應位置，試試寫完整一點。</span>}
      </div>
    </div>
  )
}
