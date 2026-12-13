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

/**
 * Phones get a lighter background: fewer particles (the dense desktop
 * snow is 120-150 animated nodes, each with shadow/filter, which
 * janks mobile GPUs). Desktop counts are unchanged.
 */
function useCompactBackground(): boolean {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px), (pointer: coarse) and (max-width: 1024px)')
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return compact
}

function SnowflakeGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17" />
      <path d="M12 2l-2.4 2.6M12 2l2.4 2.6M12 22l-2.4-2.6M12 22l2.4-2.6" />
      <path d="M3.3 7l3.5.4M3.3 7l.6 3.4M20.7 17l-3.5-.4M20.7 17l-.6-3.4" />
      <path d="M20.7 7l-3.5.4M20.7 7l-.6 3.4M3.3 17l3.5-.4M3.3 17l.6-3.4" />
    </svg>
  )
}

function SnowLayer({ dense = false, compact = false }: { dense?: boolean; compact?: boolean }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: compact ? (dense ? 56 : 44) : dense ? 150 : 120 }, (_, i) => {
        const glyph = i % 3 === 0
        return {
          left: seeded(i, 1) * 100,
          glyph,
          size: glyph ? 11 + seeded(i, 2) * 13 : 3 + seeded(i, 2) * 5.5,
          duration: 8 + seeded(i, 3) * 9,
          delay: -seeded(i, 4) * 18,
          sway: 16 + seeded(i, 5) * 36,
          opacity: glyph ? 0.75 + seeded(i, 6) * 0.25 : 0.65 + seeded(i, 6) * 0.35,
          spin: seeded(i, 7) * 360,
        }
      }),
    [dense, compact],
  )
  return (
    <>
      {flakes.map((flake, i) => (
        <span
          key={i}
          className={`weather-snowflake ${flake.glyph ? 'glyph' : ''}`}
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--sway': `${flake.sway}px`,
              '--spin': `${flake.spin}deg`,
            } as React.CSSProperties
          }
        >
          {flake.glyph && <SnowflakeGlyph size={flake.size} />}
        </span>
      ))}
    </>
  )
}

/** Shirakawa-go light-up: gassho houses with warm windows under dense snow. */
function ShirakawaLayer({ compact = false }: { compact?: boolean }) {
  const bokeh = useMemo(
    () =>
      Array.from({ length: compact ? 10 : 26 }, (_, i) => ({
        left: seeded(i, 51) * 100,
        bottom: seeded(i, 52) * 34,
        size: 5 + seeded(i, 53) * 15,
        duration: 3 + seeded(i, 54) * 4,
        delay: -seeded(i, 55) * 6,
      })),
    [compact],
  )
  const houses = [
    { x: 30, w: 150, h: 118 },
    { x: 205, w: 110, h: 92 },
    { x: 345, w: 175, h: 138 },
    { x: 555, w: 120, h: 98 },
    { x: 705, w: 190, h: 148 },
    { x: 925, w: 125, h: 102 },
    { x: 1075, w: 160, h: 126 },
  ]
  return (
    <>
      <SnowLayer dense compact={compact} />
      {bokeh.map((dot, i) => (
        <span
          key={i}
          className="weather-shirakawa-bokeh"
          style={{
            left: `${dot.left}%`,
            bottom: `${dot.bottom}%`,
            width: dot.size,
            height: dot.size,
            animationDuration: `${dot.duration}s`,
            animationDelay: `${dot.delay}s`,
          }}
        />
      ))}
      <svg className="weather-shirakawa-village" viewBox="0 0 1280 210" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 210 L0 168 Q180 138 360 158 T760 150 T1280 162 L1280 210 Z" fill="rgba(226,238,250,0.92)" />
        {houses.map((house, i) => {
          const base = 206
          const roofTop = base - house.h
          const mid = house.x + house.w / 2
          return (
            <g key={i}>
              <rect x={house.x + house.w * 0.18} y={base - house.h * 0.42} width={house.w * 0.64} height={house.h * 0.42} fill="#4a3a34" />
              <path d={`M${house.x} ${base - house.h * 0.36} L${mid} ${roofTop} L${house.x + house.w} ${base - house.h * 0.36} L${house.x + house.w * 0.86} ${base - house.h * 0.36} L${mid} ${roofTop + house.h * 0.16} L${house.x + house.w * 0.14} ${base - house.h * 0.36} Z`} fill="#5d4a3d" />
              <path d={`M${house.x} ${base - house.h * 0.36} L${mid} ${roofTop} L${house.x + house.w} ${base - house.h * 0.36} L${house.x + house.w * 0.93} ${base - house.h * 0.40} L${mid} ${roofTop + house.h * 0.10} L${house.x + house.w * 0.07} ${base - house.h * 0.40} Z`} fill="#ffffff" opacity="0.95" />
              {[0.30, 0.52].map((fx, wi) => (
                <rect
                  key={wi}
                  className="weather-shirakawa-window"
                  x={house.x + house.w * fx}
                  y={base - house.h * 0.30}
                  width={house.w * 0.11}
                  height={house.h * 0.16}
                  rx="2"
                  fill="#ffd98a"
                  style={{ animationDelay: `${(i * 0.7 + wi * 1.3).toFixed(1)}s` }}
                />
              ))}
              <circle cx={mid} cy={base - house.h * 0.52} r={house.w * 0.045} fill="#ffe9b0" className="weather-shirakawa-window" style={{ animationDelay: `${(i * 0.9).toFixed(1)}s` }} />
            </g>
          )
        })}
      </svg>
    </>
  )
}

function RainLayer({ compact = false }: { compact?: boolean }) {
  const drops = useMemo(
    () =>
      Array.from({ length: compact ? 24 : 46 }, (_, i) => ({
        left: seeded(i, 11) * 104,
        duration: 0.75 + seeded(i, 12) * 0.55,
        delay: -seeded(i, 13) * 1.4,
        opacity: 0.18 + seeded(i, 14) * 0.3,
      })),
    [compact],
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

function SunLayer({ compact = false }: { compact?: boolean }) {
  const motes = useMemo(
    () =>
      Array.from({ length: compact ? 8 : 18 }, (_, i) => ({
        left: seeded(i, 21) * 100,
        top: seeded(i, 22) * 100,
        size: 3 + seeded(i, 23) * 5,
        duration: 7 + seeded(i, 24) * 8,
        delay: -seeded(i, 25) * 12,
      })),
    [compact],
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

function RainbowLayer({ compact = false }: { compact?: boolean }) {
  return (
    <>
      <div className="weather-rainbow" />
      <CloudShapes count={compact ? 2 : 4} soft />
      <SunLayer compact={compact} />
    </>
  )
}

function AuroraLayer({ compact = false }: { compact?: boolean }) {
  const stars = useMemo(
    () =>
      Array.from({ length: compact ? 28 : 70 }, (_, i) => ({
        left: seeded(i, 41) * 100,
        top: seeded(i, 42) * 62,
        size: 1 + seeded(i, 43) * 2.2,
        duration: 2.2 + seeded(i, 44) * 3.4,
        delay: -seeded(i, 45) * 5,
      })),
    [compact],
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
  const compact = useCompactBackground()
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    const update = () => setPaused(document.visibilityState !== 'visible')
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  const effect = resolveBackgroundEffect(mode, autoEffect)
  if (effect === 'off') return null
  return (
    <div className={`weather-bg weather-bg-${effect} ${compact ? 'weather-bg-compact' : ''} ${paused ? 'weather-bg-paused' : ''}`} aria-hidden="true">
      {effect === 'snowy' && <SnowLayer compact={compact} />}
      {effect === 'rainy' && <RainLayer compact={compact} />}
      {effect === 'sunny' && <SunLayer compact={compact} />}
      {effect === 'cloudy' && <CloudShapes count={compact ? 4 : 7} />}
      {effect === 'rainbow' && <RainbowLayer compact={compact} />}
      {effect === 'aurora' && <AuroraLayer compact={compact} />}
      {effect === 'shirakawa' && <ShirakawaLayer compact={compact} />}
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
