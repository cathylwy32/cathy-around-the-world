import { parseRouteLocations } from './map-utils'
import type { Activity } from './types'

export type RouteMode = 'driving' | 'walking'
export type RouteModeChoice = 'auto' | RouteMode

export type RouteResult = {
  from: { query: string; name: string; displayName: string; latitude: number; longitude: number }
  to: { query: string; name: string; displayName: string; latitude: number; longitude: number }
  mode: RouteMode
  requestedMode: RouteModeChoice
  durationMinutes: number
  distanceKm: number
  googleMapsUrl: string
  source: string
  sourceUrl: string
  fetchedAt: string
}

export type RouteSegmentInfo = { from: string; to: string }

/** Place name used as a route node for an activity ("A → B" counts as B). */
export function activityPlace(activity: Pick<Activity, 'location'>): string {
  const route = parseRouteLocations(activity.location)
  return (route ? route.destination : activity.location || '').trim()
}

const normalizePlace = (place: string) => place.trim().toLowerCase().replace(/\s+/g, '')

/**
 * Work out which automatic route segments to show in one day's timeline.
 * Returns an array aligned with `activities`: entry i is the segment to
 * render *before* activity i, or null.
 *
 * Rules: nodes are non-Transport activities with a location. A segment is
 * shown between two consecutive nodes only when there is no Transport
 * activity between them (the user already arranged that leg themselves)
 * and the two places differ.
 */
export function routeSegmentsForDay(activities: Activity[]): (RouteSegmentInfo | null)[] {
  const segments: (RouteSegmentInfo | null)[] = activities.map(() => null)
  let previousNodePlace: string | null = null
  let transportBetween = false
  activities.forEach((activity, index) => {
    if (activity.type === 'Transport') {
      if (previousNodePlace) transportBetween = true
      return
    }
    const place = activityPlace(activity)
    if (!place) return
    if (
      previousNodePlace &&
      !transportBetween &&
      normalizePlace(previousNodePlace) !== normalizePlace(place)
    ) {
      segments[index] = { from: previousNodePlace, to: place }
    }
    previousNodePlace = place
    transportBetween = false
  })
  return segments
}

export function formatDuration(minutes: number): string {
  const total = Math.max(1, Math.round(minutes))
  if (total < 60) return `約 ${total} 分鐘`
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return rest ? `約 ${hours} 小時 ${rest} 分鐘` : `約 ${hours} 小時`
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round(km * 1000))} 米`
  return `${km.toFixed(1)} 公里`
}

export function routeModeLabel(mode: RouteMode): string {
  return mode === 'walking' ? '步行' : '駕車'
}
