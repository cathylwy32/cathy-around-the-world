'use client'

import { CloudSun } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  BACKGROUND_WEATHER_OPTIONS,
  effectForWeather,
  inferTripCity,
  isBackgroundWeatherMode,
  resolveBackgroundEffect,
  type BackgroundEffect,
} from '@/lib/background-weather'
import { useTrips } from '@/lib/store'
import type { BackgroundWeatherMode } from '@/lib/types'

/**
 * Full-site animated weather background (snow / sunshine / rainbow /
 * rain / clouds / aurora — aurora is a manual-only choice). Pure CSS particles: fixed layer behind the content,
 * pointer-events none, modest particle counts, animations pause for
 * prefers-reduced-motion and the layer is hidden when printing.
 *
 * Mode lives in settings (localStorage): 'auto' follows the active
 * trip destination's current weather via /api/weather; any other mode
 * is a manual choice that applies immediately.
 */

const AUTO_REFRESH_MS = 15 * 60_000

/** Deterministic pseudo-random in [0,1) so particles don't jump on re-render. */
function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

function useAutoEffect(enabled: boolean): BackgroundEffect {
  const { trips, settings } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const tripId = trip?.id || ''
  const inferredCity = useMemo(() => inferTripCity(trip), [trip])
  const [effect, setEffect] = useState<BackgroundEffect>('sunny')

  useEffect(() => {
    if (!enabled || !tripId) return
    let cancelled = false
    const load = async () => {
      let city = ''
      try {
        city = window.localStorage.getItem(`cathy-world-weather-city-${tripId}`) || ''
      } catch {
        /* ignore */
      }
      city = city.trim() || inferredCity
      if (!city) {
        if (!cancelled) setEffect('sunny')
        return
      }
      try {
        const response = await fetch(`/api/weather?city=${encodeURIComponent(city)}`)
        const payload = await response.json().catch(() => null)
        if (cancelled) return
        if (response.ok && payload?.current) {
          setEffect(effectForWeather(payload.current.kind, payload.current.weatherCode))
        }
        // On failure keep the last effect quietly — background only.
      } catch {
        /* keep last effect */
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, AUTO_REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, tripId, inferredCity])

  return effect
}

function SnowLayer() {
  const flakes = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        left: seeded(i, 1) * 100,
        size: 3 + seeded(i, 2) * 6,
        duration: 9 + seeded(i, 3) * 10,
        delay: -seeded(i, 4) * 18,
        sway: 14 + seeded(i, 5) * 30,
        opacity: 0.45 + seeded(i, 6) * 0.5,
      })),
    [],
  )
  return (
    <>
      {flakes.map((flake, i) => (
        <span
          key={i}
          className="weather-snowflake"
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--sway': `${flake.sway}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </>
  )
}

function RainLayer() {
  const drops = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: seeded(i, 11) * 104,
        duration: 0.75 + seeded(i, 12) * 0.55,
        delay: -seeded(i, 13) * 1.4,
        opacity: 0.18 + seeded(i, 14) * 0.3,
      })),
    [],
  )
  return (
    <>
      {drops.map((drop, i) => (
        <span
          key={i}
          className="weather-raindrop"
          style={{
            left: `${drop.left}%`,
            opacity: drop.opacity,
            animationDuration: `${drop.duration}s`,
            animationDelay: `${drop.delay}s`,
          }}
        />
      ))}
    </>
  )
}

function SunLayer() {
  const motes = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        left: seeded(i, 21) * 100,
        top: seeded(i, 22) * 100,
        size: 3 + seeded(i, 23) * 5,
        duration: 7 + seeded(i, 24) * 8,
        delay: -seeded(i, 25) * 12,
      })),
    [],
  )
  return (
    <>
      <div className="weather-sun-glow" />
      <div className="weather-sun-rays" />
      {motes.map((mote, i) => (
        <span
          key={i}
          className="weather-sun-mote"
          style={{
            left: `${mote.left}%`,
            top: `${mote.top}%`,
            width: mote.size,
            height: mote.size,
            animationDuration: `${mote.duration}s`,
            animationDelay: `${mote.delay}s`,
          }}
        />
      ))}
    </>
  )
}

function CloudShapes({ count, soft }: { count: number; soft?: boolean }) {
  const clouds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        top: 2 + seeded(i, 31) * 46,
        scale: 0.55 + seeded(i, 32) * 0.9,
        duration: 75 + seeded(i, 33) * 75,
        delay: -seeded(i, 34) * 120,
        opacity: soft ? 0.35 + seeded(i, 35) * 0.25 : 0.5 + seeded(i, 35) * 0.35,
      })),
    [count, soft],
  )
  return (
    <>
      {clouds.map((cloud, i) => (
        <span
          key={i}
          className="weather-cloud"
          style={
            {
              top: `${cloud.top}%`,
              opacity: cloud.opacity,
              animationDuration: `${cloud.duration}s`,
              animationDelay: `${cloud.delay}s`,
              '--cloud-scale': cloud.scale,
            } as React.CSSProperties
          }
        />
      ))}
    </>
  )
}

function RainbowLayer() {
  return (
    <>
      <div className="weather-rainbow" />
      <CloudShapes count={4} soft />
      <SunLayer />
    </>
  )
}

function AuroraLayer() {
  const stars = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: seeded(i, 41) * 100,
        top: seeded(i, 42) * 62,
        size: 1 + seeded(i, 43) * 2.2,
        duration: 2.2 + seeded(i, 44) * 3.4,
        delay: -seeded(i, 45) * 5,
      })),
    [],
  )
  return (
    <>
      <div className="weather-aurora-band band-a" />
      <div className="weather-aurora-band band-b" />
      <div className="weather-aurora-band band-c" />
      {stars.map((star, i) => (
        <span
          key={i}
          className="weather-aurora-star"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            height: star.size,
            animationDuration: `${star.duration}s`,
            animationDelay: `${star.delay}s`,
          }}
        />
      ))}
    </>
  )
}

export function WeatherBackground() {
  const { settings } = useTrips()
  const mode: BackgroundWeatherMode = isBackgroundWeatherMode(settings.backgroundWeather)
    ? settings.backgroundWeather
    : 'auto'
  const autoEffect = useAutoEffect(mode === 'auto')
  const effect = resolveBackgroundEffect(mode, autoEffect)
  if (effect === 'off') return null
  return (
    <div className={`weather-bg weather-bg-${effect}`} aria-hidden="true">
      {effect === 'snowy' && <SnowLayer />}
      {effect === 'rainy' && <RainLayer />}
      {effect === 'sunny' && <SunLayer />}
      {effect === 'cloudy' && <CloudShapes count={7} />}
      {effect === 'rainbow' && <RainbowLayer />}
      {effect === 'aurora' && <AuroraLayer />}
    </div>
  )
}

/** Mode picker — used in the sidebar (compact) and the toolbox card. */
export function BackgroundWeatherPicker({ compact = false }: { compact?: boolean }) {
  const { settings, updateSettings } = useTrips()
  const mode: BackgroundWeatherMode = isBackgroundWeatherMode(settings.backgroundWeather)
    ? settings.backgroundWeather
    : 'auto'
  return (
    <label className={`background-weather-picker ${compact ? 'compact' : ''}`}>
      <span>
        <CloudSun size={14} /> 背景天氣
      </span>
      <select
        value={mode}
        onChange={(event) => {
          const next = event.target.value
          if (isBackgroundWeatherMode(next)) updateSettings({ backgroundWeather: next })
        }}
        aria-label="背景天氣動畫"
      >
        {BACKGROUND_WEATHER_OPTIONS.map((option) => (
          <option key={option.mode} value={option.mode}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
