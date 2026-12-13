'use client'

import { useMemo } from 'react'
import { BANNER_IMAGE, BANNER_SPRITE } from '@/lib/banner-image'

/**
 * Animated travel-journal banner using the exact illustration Cathy
 * approved (sun, clouds, plane, snow mountain, red train, Doudou the
 * flat-faced brown tabby chasing it — no houses), shown complete and
 * uncropped, with living overlays on top: falling snow, drifting soft
 * clouds and twinkling sparkles. Transform/opacity only, never blocks
 * clicks, prefers-reduced-motion pauses the overlays.
 */

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

export function AnimatedTripScene({ compact = false }: { compact?: boolean }) {
  const snow = useMemo(
    () =>
      Array.from({ length: compact ? 26 : 40 }, (_, i) => ({
        left: seeded(i, 61) * 100,
        size: 3 + seeded(i, 62) * 6,
        duration: 6 + seeded(i, 63) * 7,
        delay: -seeded(i, 64) * 12,
        sway: 10 + seeded(i, 65) * 26,
        opacity: 0.55 + seeded(i, 66) * 0.45,
      })),
    [compact],
  )
  const sparkles = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: seeded(i, 71) * 100,
        top: seeded(i, 72) * 55,
        size: 4 + seeded(i, 73) * 7,
        duration: 2 + seeded(i, 74) * 2.6,
        delay: -seeded(i, 75) * 4,
      })),
    [],
  )
  return (
    <div className="trip-scene-art" aria-hidden="true">
      <img src={BANNER_IMAGE} alt="" draggable={false} />
      <span className="trip-scene-train"><img src={BANNER_SPRITE} alt="" draggable={false} /></span>
      <span className="trip-scene-cloud cloud-a" />
      <span className="trip-scene-cloud cloud-b" />
      <span className="trip-scene-cloud cloud-c" />
      {snow.map((flake, i) => (
        <span
          key={`snow-${i}`}
          className="trip-scene-snow"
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
      {sparkles.map((sparkle, i) => (
        <span
          key={`sparkle-${i}`}
          className="trip-scene-sparkle"
          style={{
            left: `${sparkle.left}%`,
            top: `${sparkle.top}%`,
            width: sparkle.size,
            height: sparkle.size,
            animationDuration: `${sparkle.duration}s`,
            animationDelay: `${sparkle.delay}s`,
          }}
        />
      ))}
    </div>
  )
}
