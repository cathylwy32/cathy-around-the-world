'use client'

import { useMemo } from 'react'

/**
 * Original animated travel-journal illustration (SVG + CSS only), composed
 * after the wide preview Cathy approved: sun and clouds, a plane trailing a
 * dotted loop, a big snow-capped mountain in the middle (no houses), pine
 * trees, snowy green ground, a coral-red train crossing the bottom and
 * Doudou — the flat-faced brown tabby exotic shorthair — chasing after it.
 * The viewBox is a wide 1200x520 banner and every container keeps that
 * exact aspect ratio with preserveAspectRatio="meet", so the whole scene
 * (weather, plane, mountain, train, cat) is always fully visible and
 * never cropped on phone or desktop. Animations are transform/opacity
 * only, the layer never blocks clicks, and prefers-reduced-motion pauses
 * it into a complete static composition (see new-features.css).
 */

const INK = '#26303a'

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

function Cloud({ x, y, scale, className }: { x: number; y: number; scale: number; className: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        className={className}
        d="M-58 16 a24 19 0 0 1 8-37 a32 24 0 0 1 58-7 a22 18 0 0 1 29 17 a19 15 0 0 1-10 27 Z"
        fill="#ffffff"
        stroke={INK}
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
    </g>
  )
}

function PineTree({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} stroke={INK} strokeWidth="4" strokeLinejoin="round">
      <path d="M0 -78 L26 -34 L12 -34 L32 8 L-32 8 L-12 -34 L-26 -34 Z" fill="#3f9e57" />
      <path d="M0 -78 L13 -54 L-13 -54 Z" fill="#ffffff" stroke="none" />
      <path d="M-20 -16 Q 0 -26 20 -16 L14 -6 Q 0 -14 -14 -6 Z" fill="#ffffff" stroke="none" opacity="0.9" />
      <rect x="-5" y="8" width="10" height="18" fill="#7a5a44" />
    </g>
  )
}

function SnowGlyph({ x, y, scale, className }: { x: number; y: number; scale: number; className: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        className={className}
        d="M0 -14 V14 M-12 -7 L12 7 M12 -7 L-12 7 M0 -14 L-5 -8 M0 -14 L5 -8 M0 14 L-5 8 M0 14 L5 8"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </g>
  )
}

/**
 * Doudou chasing the train: flat round face, brown tabby stripes, cream
 * muzzle, amber grumpy eyes, chubby body, striped tail held high, legs in
 * a running stretch and dust puffs behind. Drawn facing right, in the
 * same bold-outline flat style as the preview.
 */
function Doudou() {
  return (
    <g className="scene-doudou-bob">
      {/* dust + speed lines behind */}
      <g fill="#ffffff" opacity="0.85">
        <ellipse cx="-128" cy="58" rx="34" ry="13" />
        <ellipse cx="-96" cy="70" rx="26" ry="10" />
        <ellipse cx="-152" cy="72" rx="20" ry="8" />
      </g>
      <g stroke={INK} strokeWidth="4" strokeLinecap="round" opacity="0.55">
        <path d="M-168 18 H-128" />
        <path d="M-176 38 H-140" />
      </g>

      {/* striped tail held high */}
      <path
        d="M-84 6 C -118 -34, -116 -92, -88 -122 C -72 -138, -48 -128, -52 -104 C -56 -76, -48 -40, -34 -12 Z"
        fill="#b07a45"
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <g stroke="#6e4525" strokeWidth="9" strokeLinecap="round">
        <path d="M-102 -52 L-66 -44" />
        <path d="M-100 -84 L-62 -78" />
        <path d="M-88 -112 L-58 -104" />
      </g>

      {/* back legs stretched behind */}
      <path d="M-58 44 L-108 78 Q-120 88 -106 96 L-44 74 Z" fill="#a06a3a" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M-30 58 L-66 96 Q-74 108 -58 110 L-6 80 Z" fill="#b07a45" stroke={INK} strokeWidth="5" strokeLinejoin="round" />

      {/* chubby body */}
      <ellipse cx="0" cy="18" rx="96" ry="58" fill="#bd8550" stroke={INK} strokeWidth="5.5" />
      <g stroke="#6e4525" strokeWidth="10" strokeLinecap="round" fill="none">
        <path d="M-64 -26 Q-52 8 -62 44" />
        <path d="M-30 -36 Q-20 0 -30 50" />
        <path d="M6 -38 Q14 -2 6 46" />
      </g>

      {/* front legs reaching forward */}
      <path d="M52 52 L112 82 Q126 90 114 100 L44 78 Z" fill="#a06a3a" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M70 38 L134 54 Q150 58 140 72 L64 66 Z" fill="#bd8550" stroke={INK} strokeWidth="5" strokeLinejoin="round" />

      {/* flat round head */}
      <g transform="translate(92 -26)">
        <path d="M-44 -34 L-52 -74 Q-30 -78 -16 -52 Z" fill="#a06a3a" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        <path d="M44 -34 L52 -74 Q30 -78 16 -52 Z" fill="#a06a3a" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        <path d="M-40 -48 L-44 -66 Q-32 -66 -26 -52 Z" fill="#f4b8c1" />
        <path d="M40 -48 L44 -66 Q32 -66 26 -52 Z" fill="#f4b8c1" />
        <ellipse cx="0" cy="0" rx="66" ry="54" fill="#c08a54" stroke={INK} strokeWidth="5.5" />
        {/* forehead tabby stripes */}
        <g stroke="#6e4525" strokeWidth="7" strokeLinecap="round">
          <path d="M-26 -48 L-22 -30" />
          <path d="M0 -52 L0 -32" />
          <path d="M26 -48 L22 -30" />
        </g>
        {/* cream muzzle */}
        <ellipse cx="6" cy="28" rx="40" ry="26" fill="#f3e2c8" />
        {/* grumpy amber eyes */}
        <g>
          <ellipse cx="-24" cy="-4" rx="13" ry="11" fill="#f2a81d" stroke={INK} strokeWidth="4" />
          <ellipse cx="30" cy="-4" rx="13" ry="11" fill="#f2a81d" stroke={INK} strokeWidth="4" />
          <circle cx="-22" cy="-3" r="4.6" fill={INK} />
          <circle cx="32" cy="-3" r="4.6" fill={INK} />
          <path d="M-40 -20 L-10 -12" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d="M46 -20 L16 -12" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        </g>
        {/* tiny flat nose + unimpressed mouth */}
        <path d="M-2 16 Q6 12 14 16 Q10 24 6 24 Q2 24 -2 16 Z" fill="#c96f6f" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M6 24 V32 M6 32 Q-4 38 -12 32 M6 32 Q16 38 24 32" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        {/* whiskers */}
        <g stroke={INK} strokeWidth="3" strokeLinecap="round" opacity="0.7">
          <path d="M48 18 L74 12" />
          <path d="M48 28 L72 30" />
          <path d="M-38 18 L-60 12" />
        </g>
      </g>
    </g>
  )
}

function Train() {
  return (
    <>
      {/* smoke puffs */}
      <g fill="#ffffff" stroke={INK} strokeWidth="4">
        <circle className="scene-smoke" cx="392" cy="-58" r="17" />
        <circle className="scene-smoke scene-smoke-b" cx="362" cy="-78" r="22" />
        <circle className="scene-smoke scene-smoke-c" cx="324" cy="-92" r="15" />
      </g>
      {/* two passenger cars */}
      {[0, 150].map((offset, car) => (
        <g key={car} transform={`translate(${offset} 0)`} stroke={INK} strokeLinejoin="round">
          <rect x="0" y="-64" width="138" height="62" rx="12" fill="#e4574d" strokeWidth="5" />
          <rect x="0" y="-64" width="138" height="14" rx="7" fill="#c93f38" strokeWidth="4" />
          {[16, 52, 88].map((wx) => (
            <rect key={wx} x={wx} y="-40" width="26" height="28" rx="4" fill="#bfe4f7" strokeWidth="4" />
          ))}
          <circle cx="34" cy="4" r="13" fill="#ffffff" strokeWidth="4.5" />
          <circle cx="104" cy="4" r="13" fill="#ffffff" strokeWidth="4.5" />
          <circle cx="34" cy="4" r="4.5" fill={INK} stroke="none" />
          <circle cx="104" cy="4" r="4.5" fill={INK} stroke="none" />
        </g>
      ))}
      {/* locomotive */}
      <g transform="translate(300 0)" stroke={INK} strokeLinejoin="round">
        <rect x="0" y="-78" width="74" height="76" rx="10" fill="#e4574d" strokeWidth="5" />
        <rect x="10" y="-66" width="34" height="32" rx="5" fill="#bfe4f7" strokeWidth="4" />
        <path d="M74 -52 H128 Q146 -52 146 -30 V-2 H74 Z" fill="#d94a41" strokeWidth="5" />
        <rect x="104" y="-84" width="24" height="36" rx="5" fill="#3a4652" strokeWidth="4.5" />
        <circle cx="140" cy="-26" r="10" fill="#ffd34d" strokeWidth="4" />
        <path d="M128 -2 L152 14 H118 Z" fill="#c93f38" strokeWidth="4" />
        <circle cx="30" cy="4" r="15" fill="#ffffff" strokeWidth="4.5" />
        <circle cx="92" cy="4" r="15" fill="#ffffff" strokeWidth="4.5" />
        <circle cx="30" cy="4" r="5" fill={INK} stroke="none" />
        <circle cx="92" cy="4" r="5" fill={INK} stroke="none" />
      </g>
    </>
  )
}

export function AnimatedTripScene({ compact = false }: { compact?: boolean }) {
  const snow = useMemo(
    () =>
      Array.from({ length: compact ? 14 : 22 }, (_, i) => ({
        x: seeded(i, 61) * 1200,
        r: 2.6 + seeded(i, 62) * 3.6,
        duration: 7 + seeded(i, 63) * 7,
        delay: -seeded(i, 64) * 14,
        sway: 12 + seeded(i, 65) * 26,
        opacity: 0.55 + seeded(i, 66) * 0.45,
      })),
    [compact],
  )

  return (
    <svg
      className={`trip-scene ${compact ? 'compact' : ''}`}
      viewBox="0 0 1200 520"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {/* Sky */}
      <rect x="0" y="0" width="1200" height="520" fill="#8fd0f2" />
      <rect x="0" y="0" width="1200" height="210" fill="#a9dcf6" opacity="0.65" />

      {/* Sun with slowly rotating rays (top-left, fully in frame) */}
      <g transform="translate(138 112)">
        <g className="scene-sun-rays" stroke={INK} strokeWidth="6" strokeLinecap="round">
          {Array.from({ length: 8 }, (_, i) => {
            const angle = (i * Math.PI) / 4
            return (
              <line
                key={i}
                x1={Math.cos(angle) * 56}
                y1={Math.sin(angle) * 56}
                x2={Math.cos(angle) * 76}
                y2={Math.sin(angle) * 76}
              />
            )
          })}
        </g>
        <circle r="44" fill="#ffd34d" stroke={INK} strokeWidth="5" />
      </g>

      <Cloud x={330} y={92} scale={1} className="scene-cloud scene-cloud-a" />
      <Cloud x={452} y={158} scale={0.62} className="scene-cloud scene-cloud-b" />
      <Cloud x={1046} y={196} scale={0.8} className="scene-cloud scene-cloud-c" />
      <Cloud x={1136} y={282} scale={0.55} className="scene-cloud scene-cloud-b" />

      {/* Dotted loop route + plane flying across the top */}
      <path
        className="scene-route"
        d="M690 168 C 760 120, 800 196, 852 150 C 900 108, 872 62, 928 78 C 990 96, 1010 60, 1090 66"
        fill="none"
        stroke={INK}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray="1 15"
        opacity="0.75"
      />
      <g className="scene-plane">
        <g className="scene-plane-bob">
          <path
            d="M0 0 L66 -12 L98 2 L66 10 L58 30 L44 32 L38 14 L12 18 L2 34 L-10 34 L-4 14 L-26 10 L-24 -2 L-2 -5 Z"
            fill="#ffffff"
            stroke={INK}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <path d="M58 30 L44 32 L38 14 L52 12 Z" fill="#f28b82" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          <circle cx="66" cy="1" r="3.8" fill="#4a90c4" />
          <circle cx="50" cy="3" r="3.8" fill="#4a90c4" />
          <circle cx="34" cy="5" r="3.8" fill="#4a90c4" />
        </g>
      </g>

      {/* Distant blue hills */}
      <path d="M0 520 L0 330 Q 160 262 330 318 T 760 306 T 1200 322 L1200 520 Z" fill="#7fb6d9" opacity="0.75" />

      {/* Big snow-capped mountain in the middle */}
      <g stroke={INK} strokeLinejoin="round">
        <path d="M300 428 L618 74 L936 428 Z" fill="#4a9fd8" strokeWidth="5" />
        <path d="M618 74 L936 428 L700 428 L618 240 Z" fill="#3b8cc4" stroke="none" opacity="0.8" />
        <path d="M618 74 L700 428 L540 428 Z" fill="#63b1e0" stroke="none" opacity="0.65" />
        {/* snow cap with jagged edge */}
        <path
          d="M618 74 L706 172 L664 158 L640 196 L612 152 L584 192 L556 150 L524 176 Z"
          fill="#ffffff"
          strokeWidth="4.5"
        />
        <path d="M470 300 L540 262 L600 316 L520 344 Z" fill="#ffffff" stroke="none" opacity="0.85" />
        <path d="M700 330 L776 292 L830 344 L742 364 Z" fill="#ffffff" stroke="none" opacity="0.8" />
      </g>

      {/* Green side hills with snow patches */}
      <path d="M0 520 L0 286 Q 150 240 300 330 Q 380 378 420 430 L420 520 Z" fill="#57b368" stroke={INK} strokeWidth="4.5" />
      <path d="M1200 520 L1200 300 Q 1060 252 950 336 Q 880 390 850 440 L850 520 Z" fill="#57b368" stroke={INK} strokeWidth="4.5" />
      <path d="M0 330 Q 90 300 190 338 Q 90 356 0 356 Z" fill="#ffffff" opacity="0.9" />
      <path d="M1200 344 Q 1110 316 1020 350 Q 1110 366 1200 368 Z" fill="#ffffff" opacity="0.9" />

      {/* Snowy green ground */}
      <path d="M0 520 L0 438 Q 300 402 620 428 T 1200 424 L1200 520 Z" fill="#6fce62" stroke={INK} strokeWidth="4.5" />
      <ellipse cx="150" cy="500" rx="150" ry="20" fill="#ffffff" opacity="0.95" />
      <ellipse cx="620" cy="506" rx="120" ry="16" fill="#ffffff" opacity="0.9" />
      <ellipse cx="1060" cy="498" rx="140" ry="19" fill="#ffffff" opacity="0.95" />

      <PineTree x={128} y={392} scale={1.25} />
      <PineTree x={238} y={420} scale={0.85} />
      <PineTree x={986} y={398} scale={1.1} />
      <PineTree x={1082} y={428} scale={0.8} />
      <PineTree x={892} y={432} scale={0.62} />

      {/* Track across the bottom */}
      <g stroke={INK} strokeLinecap="round">
        <line x1="0" y1="482" x2="1200" y2="482" strokeWidth="5" />
        <line x1="0" y1="494" x2="1200" y2="494" strokeWidth="4" opacity="0.65" />
      </g>
      <line x1="0" y1="488" x2="1200" y2="488" stroke="#8a6a4a" strokeWidth="9" strokeDasharray="26 34" />

      {/* Train crossing, Doudou chasing right behind it (same loop) */}
      <g className="scene-train">
        <g transform="translate(0 470)">
          <Train />
        </g>
      </g>
      <g className="scene-doudou">
        <g transform="translate(0 398)">
          <Doudou />
        </g>
      </g>

      {/* Falling snow + a few snowflake glyphs */}
      <SnowGlyph x={250} y={210} scale={1} className="scene-snow-glyph" />
      <SnowGlyph x={880} y={250} scale={0.85} className="scene-snow-glyph scene-snow-glyph-b" />
      <SnowGlyph x={560} y={120} scale={0.7} className="scene-snow-glyph scene-snow-glyph-c" />
      {snow.map((flake, i) => (
        <circle
          key={i}
          className="scene-snow"
          cx={flake.x}
          cy={-14}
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
