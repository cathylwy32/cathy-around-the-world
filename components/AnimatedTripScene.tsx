'use client'

import { useMemo } from 'react'

/**
 * Original animated travel-journal illustration (SVG + CSS only):
 * a plane trailing a dotted route, rotating sun rays, drifting clouds,
 * a snow-capped gassho house with flickering warm windows, hills, a
 * coral train crossing the bottom and falling snow. Every animation is
 * transform/opacity, the layer never blocks clicks, and
 * prefers-reduced-motion pauses it (see new-features.css).
 */

const INK = '#26303a'

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

function Cloud({ x, y, scale, className }: { x: number; y: number; scale: number; className: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path className={className}
        d="M-46 14 a20 16 0 0 1 6-31 a26 20 0 0 1 48-6 a18 15 0 0 1 24 14 a16 13 0 0 1-8 23 Z"
        fill="#ffffff"
        stroke={INK}
        strokeWidth="4"
        strokeLinejoin="round"
      />
    </g>
  )
}

function PineTree({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} stroke={INK} strokeWidth="4" strokeLinejoin="round">
      <path d="M0 -52 L20 -18 L9 -18 L24 12 L-24 12 L-9 -18 L-20 -18 Z" fill="#4e9a63" />
      <path d="M0 -52 L10 -34 L-10 -34 Z" fill="#ffffff" stroke="none" />
      <rect x="-4" y="12" width="8" height="14" fill="#7a5a44" />
    </g>
  )
}

export function AnimatedTripScene({ compact = false }: { compact?: boolean }) {
  const snow = useMemo(
    () =>
      Array.from({ length: compact ? 12 : 20 }, (_, i) => ({
        x: seeded(i, 61) * 800,
        r: 2.4 + seeded(i, 62) * 3.4,
        duration: 7 + seeded(i, 63) * 7,
        delay: -seeded(i, 64) * 14,
        sway: 10 + seeded(i, 65) * 22,
        opacity: 0.55 + seeded(i, 66) * 0.45,
      })),
    [compact],
  )

  return (
    <svg
      className={`trip-scene ${compact ? 'compact' : ''}`}
      viewBox="0 0 800 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="0" y="0" width="800" height="360" fill="#a8d8f0" />
      <rect x="0" y="0" width="800" height="150" fill="#bfe4f7" opacity="0.55" />

      {/* Sun with slowly rotating rays */}
      <g transform="translate(688 74)">
        <g className="scene-sun-rays" stroke={INK} strokeWidth="5" strokeLinecap="round">
          {Array.from({ length: 8 }, (_, i) => {
            const angle = (i * Math.PI) / 4
            const x1 = Math.cos(angle) * 46
            const y1 = Math.sin(angle) * 46
            const x2 = Math.cos(angle) * 62
            const y2 = Math.sin(angle) * 62
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
          })}
        </g>
        <circle r="36" fill="#ffd34d" stroke={INK} strokeWidth="4.5" />
      </g>

      <Cloud x={150} y={66} scale={0.9} className="scene-cloud scene-cloud-a" />
      <Cloud x={470} y={48} scale={0.65} className="scene-cloud scene-cloud-b" />
      <Cloud x={610} y={128} scale={0.55} className="scene-cloud scene-cloud-c" />

      {/* Dotted route + plane flying across on a loop */}
      <path
        className="scene-route"
        d="M-30 128 C 150 40, 330 150, 520 84 S 760 60, 850 96"
        fill="none"
        stroke="#ffffff"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="1 16"
      />
      <g className="scene-plane">
        <g className="scene-plane-bob">
          <path
            d="M0 0 L58 -10 L86 2 L58 8 L52 26 L40 28 L34 12 L10 16 L2 30 L-8 30 L-4 12 L-22 8 L-20 -2 L-2 -4 Z"
            fill="#ffffff"
            stroke={INK}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path d="M52 26 L40 28 L34 12 L46 10 Z" fill="#f28b82" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="58" cy="1" r="3.4" fill={INK} />
          <circle cx="44" cy="3" r="3.4" fill={INK} />
        </g>
      </g>

      {/* Hills: green back hill, snowy front ground */}
      <path d="M0 360 L0 262 Q 200 196 420 240 T 800 228 L800 360 Z" fill="#8fd07a" stroke={INK} strokeWidth="4" />
      <path d="M0 360 L0 312 Q 240 272 480 300 T 800 296 L800 360 Z" fill="#eef6fd" stroke={INK} strokeWidth="4" />

      <PineTree x={96} y={262} scale={1} />
      <PineTree x={150} y={282} scale={0.75} />
      <PineTree x={668} y={268} scale={0.9} />
      <PineTree x={722} y={290} scale={0.65} />

      {/* Gassho house: steep thatched roof, snow cap, warm windows */}
      <g transform="translate(400 118)">
        <rect x="-72" y="96" width="144" height="104" fill="#a9744f" stroke={INK} strokeWidth="4.5" />
        <path d="M-118 112 L0 -34 L118 112 L88 112 L0 8 L-88 112 Z" fill="#6d5138" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
        <path d="M-118 112 L0 -34 L118 112 L102 112 L0 -12 L-102 112 Z" fill="#ffffff" opacity="0.95" />
        <path d="M-30 -12 Q 0 -34 30 -12 Q 0 2 -30 -12 Z" fill="#ffffff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <rect className="scene-window" x="-16" y="52" width="32" height="32" rx="4" fill="#ffd98a" stroke={INK} strokeWidth="4" />
        <rect className="scene-window scene-window-b" x="-56" y="116" width="34" height="34" rx="4" fill="#ffd98a" stroke={INK} strokeWidth="4" />
        <rect className="scene-window scene-window-c" x="22" y="116" width="34" height="34" rx="4" fill="#ffd98a" stroke={INK} strokeWidth="4" />
        <rect x="-15" y="158" width="30" height="42" rx="4" fill="#5d4433" stroke={INK} strokeWidth="4" />
        <circle className="scene-window" cx="0" cy="138" r="7" fill="#ffe9b0" stroke={INK} strokeWidth="3.5" />
      </g>

      {/* Track + coral train crossing the bottom */}
      <line x1="0" y1="338" x2="800" y2="338" stroke={INK} strokeWidth="4" />
      <line x1="0" y1="338" x2="800" y2="338" stroke="#ffffff" strokeWidth="4" strokeDasharray="22 18" />
      <g className="scene-train">
        {[0, 118, 236].map((offset, car) => (
          <g key={car} transform={`translate(${offset} 0)`}>
            <rect x="0" y="292" width="106" height="40" rx="12" fill="#f28b82" stroke={INK} strokeWidth="4.5" />
            <rect className="scene-window" x="14" y="303" width="34" height="18" rx="4" fill="#ffe9b0" stroke={INK} strokeWidth="3.5" />
            <rect className="scene-window scene-window-b" x="58" y="303" width="34" height="18" rx="4" fill="#ffe9b0" stroke={INK} strokeWidth="3.5" />
            <circle cx="26" cy="336" r="9" fill="#ffffff" stroke={INK} strokeWidth="4" />
            <circle cx="80" cy="336" r="9" fill="#ffffff" stroke={INK} strokeWidth="4" />
          </g>
        ))}
      </g>

      {/* Falling snow */}
      {snow.map((flake, i) => (
        <circle
          key={i}
          className="scene-snow"
          cx={flake.x}
          cy={-12}
          r={flake.r}
          fill="#ffffff"
          opacity={flake.opacity}
          style={
            {
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--scene-sway': `${flake.sway}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </svg>
  )
}
