import { Cloud, CloudDrizzle, CloudRain, CloudSnow, CloudSun, Sun } from 'lucide-react'
import { WeatherKind } from '@/lib/types'

export function WeatherIcon({ kind, size = 22 }: { kind: WeatherKind; size?: number }) {
  const Icon = kind === 'sunny' ? Sun : kind === 'cloudy' ? CloudSun : kind === 'overcast' ? Cloud : kind === 'rainy' ? CloudRain : CloudSnow
  return <Icon size={size} strokeWidth={1.8} />
}

export function formatDate(date: string, withYear = false) {
  return new Intl.DateTimeFormat('zh-TW', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) }).format(new Date(`${date}T12:00:00`))
}

export function formatRange(start: string, end: string) {
  return `${formatDate(start, true)} — ${formatDate(end, true)}`
}

export const typeMeta = {
  Food: { label: '餐廳', color: 'orange', emoji: '🍽️' },
  Sightseeing: { label: '景點', color: 'blue', emoji: '◉' },
  Transport: { label: '交通', color: 'green', emoji: '↗' },
  Hotel: { label: '住宿', color: 'purple', emoji: '⌂' },
  Shopping: { label: '購物', color: 'pink', emoji: '◇' },
} as const
