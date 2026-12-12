import { parseRouteLocations } from './map-utils'
import type { Activity } from './types'

export type RouteMode = 'driving' | 'walking'
export type RouteModeChoice = 'auto' | RouteMode

export type RoutePlace = {
  query: string
  name: string
  displayName: string
  latitude: number
  longitude: number
  matchedQuery?: string
  approximate?: boolean
}

export type RouteResult = {
  from: RoutePlace
  to: RoutePlace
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
 * Transport cards whose "location" is not a place at all (a pass or
 * ticket the user bought), so no route leg should point at them.
 */
const NON_PLACE_TRANSPORT = /(一日券|通票|車票|周遊券|乘車券|定期券|票券|pass)/i

export function isRouteNode(activity: Activity): boolean {
  if (!activityPlace(activity)) return false
  if (activity.type === 'Transport' && NON_PLACE_TRANSPORT.test(activity.location || '')) return false
  return true
}

/**
 * Work out which automatic route segments to show in one day's timeline.
 * Returns an array aligned with `activities`: entry i is the segment to
 * render *before* activity i, or null.
 *
 * Rules: every consecutive pair of activity cards gets a leg between
 * their places, whatever the types — airport (Transport) -> hotel is
 * exactly the leg users most need a time estimate for, and a Transport
 * card between two sights does not suppress the sight-to-sight leg.
 * The only cards skipped as nodes are transport passes/tickets whose
 * location is not a place (「東京地鐵一日券」); the leg then spans
 * across them from the previous real place to the next. A Transport
 * card written "A -> B" counts as node B, so the leg before it is
 * previous-place -> B and the next leg starts from B. Same place on
 * both sides shows nothing.
 */
export function routeSegmentsForDay(activities: Activity[]): (RouteSegmentInfo | null)[] {
  const segments: (RouteSegmentInfo | null)[] = activities.map(() => null)
  let previousNodePlace: string | null = null
  activities.forEach((activity, index) => {
    if (!isRouteNode(activity)) return
    const place = activityPlace(activity)
    if (previousNodePlace && normalizePlace(previousNodePlace) !== normalizePlace(place)) {
      segments[index] = { from: previousNodePlace, to: place }
    }
    previousNodePlace = place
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
