'use client'

import { ArrowRight } from 'lucide-react'
import { AnimatedTripScene } from './AnimatedTripScene'
import { departureCountdown, formatTripDateRange, tripHeroChips } from '@/lib/trip-hero'
import type { Trip } from '@/lib/types'

/**
 * Travel-journal hero card for the home page: the animated scene on
 * top, then the active trip's name, real date range, a yellow
 * departure-countdown card and tag chips from the trip data.
 * The whole card is the "continue your trip" shortcut.
 */
export function TripHeroCard({
  trip,
  day,
  detail,
  onOpen,
}: {
  trip: Trip
  day: number
  detail: string
  onOpen: () => void
}) {
  const countdown = departureCountdown(trip)
  const chips = tripHeroChips(trip)
  return (
    <button
      type="button"
      className="trip-hero-card"
      onClick={onOpen}
      aria-label={`繼續你嘅行程：${trip.title} Day ${day}`}
    >
      <span className="trip-hero-scene">
        <AnimatedTripScene />
      </span>
      <span className="trip-hero-body">
        <span className="trip-hero-main">
          <small>繼續你嘅行程 · DAY {day}</small>
          <strong>{trip.title}</strong>
          <span className="trip-hero-dates">{formatTripDateRange(trip)}</span>
          <span className="trip-hero-detail">{detail}</span>
          <span className="trip-hero-chips">
            {chips.map((chip) => (
              <span key={chip} className="trip-hero-chip">{chip}</span>
            ))}
          </span>
        </span>
        <span className="trip-hero-countdown">
          <strong>{countdown.headline}</strong>
          <span>{countdown.caption}</span>
          <span className="trip-hero-cta">繼續 plan <ArrowRight size={15} /></span>
        </span>
      </span>
    </button>
  )
}

/**
 * Animated banner for the top of the trip page, with the trip name,
 * date range and yellow departure-countdown card in an info bar
 * BELOW the illustration (never covering the artwork).
 */
export function TripSceneBanner({ trip }: { trip: Trip }) {
  const countdown = departureCountdown(trip)
  return (
    <section className="trip-scene-banner" aria-label={`${trip.title} 旅行手帖橫額`}>
      <AnimatedTripScene compact />
      <div className="trip-scene-banner-info">
        <div className="trip-scene-banner-copy">
          <strong>{trip.title}</strong>
          <span>{formatTripDateRange(trip)}</span>
        </div>
        <div className="trip-scene-banner-countdown">
          <strong>{countdown.headline}</strong>
          <span>{countdown.caption}</span>
        </div>
      </div>
    </section>
  )
}
