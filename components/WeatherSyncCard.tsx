'use client'

import { CloudSun, Droplets, MapPin, RefreshCw, Search, Wind } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { WeatherKind } from '@/lib/types'
import { WeatherIcon, formatDate } from './WeatherIcon'

type WeatherResponse = {
  place: { name: string; country: string | null; countryCode: string | null; admin1: string | null; timezone: string | null }
  model: { id: string; label: string; official: boolean; fallbackFrom: string | null }
  source: string
  sourceUrl: string
  current: {
    time: string | null
    temperature: number | null
    humidity: number | null
    label: string
    kind: WeatherKind
    windSpeed: number | null
    precipitation: number | null
  }
  daily: Array<{
    date: string
    label: string
    kind: WeatherKind
    high: number | null
    low: number | null
    precipitationProbability: number | null
    precipitationSum: number | null
  }>
  fetchedAt: string
}

const storageKeyFor = (tripId: string) => `cathy-world-weather-city-${tripId}`

function round(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value)}°` : '—'
}

export function WeatherSyncCard({ tripId, defaultCity }: { tripId: string; defaultCity: string }) {
  const [cityInput, setCityInput] = useState('')
  const [activeCity, setActiveCity] = useState('')
  const [data, setData] = useState<WeatherResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [syncedAt, setSyncedAt] = useState<string | null>(null)
  const requestId = useRef(0)

  const sync = useCallback(
    async (city: string, refresh = false) => {
      const query = city.trim()
      if (!query) return
      const id = ++requestId.current
      setLoading(true)
      setError(null)
      try {
        const response = await fetch(`/api/weather?city=${encodeURIComponent(query)}${refresh ? '&refresh=1' : ''}`)
        const payload = await response.json().catch(() => null)
        if (id !== requestId.current) return
        if (!response.ok) throw new Error(payload?.error || '暫時無法取得天氣資料，請稍後再試。')
        setData(payload as WeatherResponse)
        setActiveCity(query)
        setSyncedAt(new Date().toLocaleTimeString('zh-Hant-HK', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
        try {
          window.localStorage.setItem(storageKeyFor(tripId), query)
        } catch {
          /* storage full/unavailable: weather still works for this session */
        }
      } catch (err) {
        if (id !== requestId.current) return
        setError(err instanceof Error ? err.message : '暫時無法取得天氣資料，請稍後再試。')
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [tripId],
  )

  useEffect(() => {
    let saved = ''
    try {
      saved = window.localStorage.getItem(storageKeyFor(tripId)) || ''
    } catch {
      saved = ''
    }
    const initial = saved || defaultCity
    setCityInput(initial)
    if (initial) void sync(initial)
    // Only re-run when switching trips; defaultCity is derived from the trip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (cityInput.trim()) void sync(cityInput)
  }

  return (
    <section className="panel weather-sync" aria-label="目的地天氣同步">
      <div className="panel-heading">
        <div>
          <h2>
            <CloudSun size={16} /> 目的地天氣同步
          </h2>
          <p>
            {data
              ? `${data.place.name}${data.place.country ? ` · ${data.place.country}` : ''}${data.place.admin1 ? ` · ${data.place.admin1}` : ''}`
              : '輸入城市，同步當地天氣與未來預報。'}
          </p>
        </div>
        <button
          type="button"
          className="button ghost weather-refresh"
          onClick={() => activeCity && void sync(activeCity, true)}
          disabled={loading || !activeCity}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          {loading ? '同步中…' : '重新同步'}
        </button>
      </div>

      <form className="weather-city-form" onSubmit={submit}>
        <label>
          <span>自訂城市</span>
          <input
            value={cityInput}
            onChange={(event) => setCityInput(event.target.value)}
            placeholder="例如：東京、首爾、台北、Paris"
            aria-label="自訂城市"
          />
        </label>
        <button type="submit" className="button primary" disabled={loading || !cityInput.trim()}>
          <Search size={14} /> 同步此城市
        </button>
      </form>

      {error && (
        <div className="form-error" role="alert">
          {error}
          {data ? '（以下仍顯示上次成功同步的資料）' : ''}
        </div>
      )}
      {!data && !error && <p className="muted-small">{loading ? '正在同步天氣…' : '尚未同步天氣。'}</p>}

      {data && (
        <>
          <div className="weather-current">
            <span className="weather-icon">
              <WeatherIcon kind={data.current.kind} size={26} />
            </span>
            <div className="weather-current-main">
              <strong>{round(data.current.temperature)}C</strong>
              <span>{data.current.label}</span>
            </div>
            <div className="weather-current-meta">
              {typeof data.current.humidity === 'number' && (
                <span>
                  <Droplets size={13} /> 濕度 {Math.round(data.current.humidity)}%
                </span>
              )}
              {typeof data.current.windSpeed === 'number' && (
                <span>
                  <Wind size={13} /> 風速 {Math.round(data.current.windSpeed)} km/h
                </span>
              )}
              {data.place.timezone && (
                <span>
                  <MapPin size={13} /> {data.place.timezone}
                </span>
              )}
            </div>
          </div>

          <div className="weather-daily">
            {data.daily.slice(0, 7).map((day) => (
              <div className="weather-day" key={day.date}>
                <span className="weather-day-date">{formatDate(day.date)}</span>
                <WeatherIcon kind={day.kind} size={19} />
                <span className="weather-day-label">{day.label}</span>
                <strong>
                  {round(day.high)} / {round(day.low)}
                </strong>
                <small>
                  {typeof day.precipitationProbability === 'number'
                    ? `降雨機會 ${Math.round(day.precipitationProbability)}%`
                    : typeof day.precipitationSum === 'number'
                      ? `預計降雨 ${day.precipitationSum.toFixed(1)} mm`
                      : '降雨 —'}
                </small>
              </div>
            ))}
          </div>

          <p className="weather-source">
            來源模型：{data.model.label}
            {data.model.official ? '（當地官方氣象模型）' : '（非單一國家官方模型）'}
            {data.model.fallbackFrom ? `；${data.model.fallbackFrom}暫時沒有數據，已自動改用綜合模型。` : ''}
            {' · 資料經 '}
            <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer">
              {data.source}
            </a>
            {syncedAt ? ` · 最後同步 ${syncedAt}` : ''}
            {data.current.time ? ` · 觀測時間 ${data.current.time.replace('T', ' ')}（當地）` : ''}
          </p>
        </>
      )}
    </section>
  )
}
