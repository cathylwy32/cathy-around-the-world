import type { Activity } from './types'

export type TravelMode = 'transit' | 'walking' | 'driving' | 'bicycling'

const WALKING_KEYWORDS = ['步行', '走路', '徒步', '散步', 'walking', 'walk', 'on foot']
const DRIVING_KEYWORDS = ['駕車', '開車', '自駕', '租車', '的士', '計程車', 'taxi', 'driving', 'drive', 'car rental', 'uber']
const BICYCLING_KEYWORDS = ['單車', '自行車', '騎車', 'bicycl', 'cycling', 'bike']

/**
 * Split a location written as a route, e.g. "淺草寺 → 晴空塔",
 * "東京站 至 河口湖", "A -> B", "A — B". Returns null when it is a
 * single place. A plain hyphen is intentionally not a separator so
 * place names containing "-" are not mangled.
 */
export function parseRouteLocations(location: string): { origin: string; destination: string } | null {
  const text = (location || '').trim()
  if (!text) return null
  const parts = text
    .split(/\s*(?:→|->|=>|➜|⟶)\s*|\s+(?:至|到|往)\s+|\s+[—–]\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length >= 2) {
    return { origin: parts[0], destination: parts[parts.length - 1] }
  }
  return null
}

/** Infer a Google Maps travel mode from the activity text; default transit. */
export function inferTravelMode(activity: Pick<Activity, 'location' | 'note'>): TravelMode {
  const text = `${activity.location || ''} ${activity.note || ''}`.toLowerCase()
  if (WALKING_KEYWORDS.some((keyword) => text.includes(keyword))) return 'walking'
  if (BICYCLING_KEYWORDS.some((keyword) => text.includes(keyword))) return 'bicycling'
  if (DRIVING_KEYWORDS.some((keyword) => text.includes(keyword))) return 'driving'
  return 'transit'
}

export function googleMapsDirectionsUrl(options: {
  origin?: string | null
  destination: string
  travelMode?: TravelMode
}): string | null {
  const destination = (options.destination || '').trim()
  if (!destination) return null
  const origin = (options.origin || '').trim()
  const query = [
    'api=1',
    origin && origin !== destination ? `origin=${encodeURIComponent(origin)}` : '',
    `destination=${encodeURIComponent(destination)}`,
    `travelmode=${encodeURIComponent(options.travelMode || 'transit')}`,
  ]
    .filter(Boolean)
    .join('&')
  return `https://www.google.com/maps/dir/?${query}`
}

/**
 * Build the route link for a transport activity.
 * - "A → B" in the location: A is the origin, B the destination.
 * - Single place: previous activity that day (if any) is the origin.
 * - Otherwise: destination only, Google Maps asks for / uses current location.
 */
export function activityMapsUrl(
  activity: Pick<Activity, 'location' | 'note'>,
  previousLocation?: string | null,
): string | null {
  const route = parseRouteLocations(activity.location)
  const travelMode = inferTravelMode(activity)
  if (route) return googleMapsDirectionsUrl({ ...route, travelMode })
  const destination = (activity.location || '').trim()
  if (!destination) return null
  const previousRoute = previousLocation ? parseRouteLocations(previousLocation) : null
  const origin = previousRoute ? previousRoute.destination : (previousLocation || '').trim()
  return googleMapsDirectionsUrl({ origin: origin || null, destination, travelMode })
}

export function travelModeLabel(mode: TravelMode): string {
  return mode === 'walking' ? '步行' : mode === 'driving' ? '駕車' : mode === 'bicycling' ? '單車' : '公共交通'
}
