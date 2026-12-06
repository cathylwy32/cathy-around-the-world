'use client'

import { useMemo } from 'react'
import { EffectKind, UserSettings } from '@/lib/types'

const glyphs: Record<EffectKind, string> = { snow: '❄', leaf: '❧', star: '✦', heart: '♥' }
export function Snowfall({ settings }: { settings: UserSettings }) {
  const flakes = useMemo(() => Array.from({ length: settings.effectCount }, (_, index) => ({ id: index, left: `${(index * 37) % 100}%`, delay: `${(index * 0.73) % 8}s`, size: 10 + ((index * 3) % 9) })), [settings.effectCount])
  if (!settings.effectEnabled) return null
  return <div className={`falling-layer speed-${settings.effectSpeed}`} aria-hidden="true">{flakes.map((flake) => <span key={flake.id} style={{ left: flake.left, animationDelay: flake.delay, fontSize: flake.size }}>{glyphs[settings.effectKind]}</span>)}</div>
}
