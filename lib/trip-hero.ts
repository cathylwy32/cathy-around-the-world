import type { Trip } from './types'

/**
 * Pure helpers for the animated travel-journal hero card: departure
 * countdown, date-range label and tag chips, all derived from the
 * trip's real data (never hard-coded copy that could be wrong).
 */

export type DepartureCountdown = {
  /** Whole days from today until the start date (negative once started). */
  days: number
  state: 'upcoming' | 'today' | 'travelling' | 'finished'
  /** Big number shown on the yellow card. */
  headline: string
  /** Caption under / beside the headline. */
  caption: string
}

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

const DAY_MS = 86_400_000

export function departureCountdown(
  trip: Pick<Trip, 'startDate' | 'endDate'>,
  now: Date = new Date(),
): DepartureCountdown {
  const start = parseLocalDate(trip.startDate)
  const end = parseLocalDate(trip.endDate)
  if (!start) {
    return { days: 0, state: 'upcoming', headline: '—', caption: '日期待定' }
  }
  const today = startOfDay(now)
  const days = Math.round((startOfDay(start).getTime() - today.getTime()) / DAY_MS)
  if (days > 0) {
    return { days, state: 'upcoming', headline: String(days), caption: '天後出發' }
  }
  if (days === 0) {
    return { days, state: 'today', headline: '今日', caption: '出發啦，一路順風' }
  }
  if (end && today.getTime() <= startOfDay(end).getTime()) {
    const dayNumber = Math.abs(days) + 1
    return { days, state: 'travelling', headline: `Day ${dayNumber}`, caption: '旅途中，玩得開心啲' }
  }
  return { days, state: 'finished', headline: '回憶', caption: '旅程完成，滿載而歸' }
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

export function formatTripDateRange(trip: Pick<Trip, 'startDate' | 'endDate' | 'dailyItinerary'>): string {
  const start = parseLocalDate(trip.startDate)
  const end = parseLocalDate(trip.endDate)
  const dayCount = Math.max(1, trip.dailyItinerary.length)
  const length = dayCount > 1 ? `${dayCount} 天 ${dayCount - 1} 夜` : '1 天遊'
  if (!start || !end) return length
  const fmt = (date: Date) =>
    `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}（${WEEKDAYS[date.getDay()]}）`
  return `${fmt(start)} - ${fmt(end)} · ${length}`
}

/**
 * Tag chips from real trip data: a light-up / landmark mentioned in the
 * itinerary, whether friends are co-planning, trip length, and how much
 * is already planned. Capped so the card never overflows on a phone.
 */
export function tripHeroChips(trip: Trip): string[] {
  const chips: string[] = []
  const haystack = [
    trip.title,
    ...trip.dailyItinerary.flatMap((day) => day.activities.flatMap((a) => [a.location, a.note])),
    ...trip.reservations.map((r) => r.note),
  ].join(' ')

  if (/白川鄉|白川郷|合掌|點燈|点灯/.test(haystack)) chips.push('白川鄉點燈')
  else if (/名古屋|Nagoya/i.test(haystack)) chips.push('名古屋之旅')

  const friendCount = trip.members.filter((member) => member.status === 'joined').length
  if (trip.sharedToken || friendCount > 0) chips.push('朋友一齊 plan')

  const dayCount = Math.max(1, trip.dailyItinerary.length)
  chips.push(dayCount > 1 ? `${dayCount} 天 ${dayCount - 1} 夜` : '一日遊')

  const activityCount = trip.dailyItinerary.reduce((sum, day) => sum + day.activities.length, 0)
  if (activityCount > 0) chips.push(`已 plan ${activityCount} 個行程`)

  return chips.slice(0, 4)
}
