import type { BackgroundWeatherMode, Trip, WeatherKind } from './types'

/** Animated background effects (manual choices + what auto resolves to). */
export type BackgroundEffect = 'sunny' | 'snowy' | 'rainbow' | 'rainy' | 'cloudy' | 'aurora' | 'shirakawa'

export const BACKGROUND_WEATHER_OPTIONS: Array<{ mode: BackgroundWeatherMode; label: string }> = [
  { mode: 'auto', label: '自動（跟目的地天氣）' },
  { mode: 'sunny', label: '陽光' },
  { mode: 'snowy', label: '落雪' },
  { mode: 'rainbow', label: '彩虹' },
  { mode: 'rainy', label: '落雨' },
  { mode: 'cloudy', label: '多雲' },
  { mode: 'aurora', label: '北極光' },
  { mode: 'shirakawa', label: '白川鄉點燈' },
  { mode: 'off', label: '關閉' },
]

export function isBackgroundWeatherMode(value: unknown): value is BackgroundWeatherMode {
  return BACKGROUND_WEATHER_OPTIONS.some((option) => option.mode === value)
}

/**
 * Auto rule: follow the destination's current weather kind.
 * Rainbow appears for light/moderate rain showers (WMO 80/81 — sun
 * showers, the classic rainbow weather) instead of plain rain.
 * Anything unknown falls back to gentle sunshine, never an error.
 * Aurora is manual-only: auto weather never resolves to it.
 */
export function effectForWeather(
  kind: WeatherKind | string | null | undefined,
  weatherCode?: number | null,
): BackgroundEffect {
  if (weatherCode === 80 || weatherCode === 81) return 'rainbow'
  switch (kind) {
    case 'sunny':
      return 'sunny'
    case 'snowy':
      return 'snowy'
    case 'rainy':
      return 'rainy'
    case 'cloudy':
    case 'overcast':
      return 'cloudy'
    default:
      return 'sunny'
  }
}

export function resolveBackgroundEffect(
  mode: BackgroundWeatherMode | undefined,
  autoEffect: BackgroundEffect,
): BackgroundEffect | 'off' {
  if (mode === 'off') return 'off'
  if (!mode || mode === 'auto') return autoEffect
  return mode
}

/** City names we can spot inside a trip title (Chinese + English). */
const TITLE_CITIES = [
  '東京', '大阪', '京都', '名古屋', '福岡', '札幌', '沖繩', '那霸', '神戶', '奈良', '橫濱', '箱根', '輕井澤',
  '首爾', '釜山', '濟州', '台北', '臺北', '台中', '台南', '高雄', '香港', '澳門', '北京', '上海', '廣州', '深圳', '成都', '西安',
  '曼谷', '清邁', '布吉', '新加坡', '吉隆坡', '檳城', '馬尼拉', '宿霧', '雅加達', '峇里', '胡志明', '河內', '峴港',
  '倫敦', '巴黎', '柏林', '慕尼黑', '阿姆斯特丹', '哥本哈根', '悉尼', '雪梨', '墨爾本', '布里斯班', '多倫多', '溫哥華', '紐約', '洛杉磯', '三藩市', '西雅圖', '夏威夷',
  'Tokyo', 'Osaka', 'Kyoto', 'Nagoya', 'Fukuoka', 'Sapporo', 'Okinawa', 'Seoul', 'Busan', 'Jeju', 'Taipei', 'Hong Kong', 'Macau',
  'Bangkok', 'Singapore', 'Kuala Lumpur', 'Manila', 'Bali', 'London', 'Paris', 'Berlin', 'Amsterdam', 'Sydney', 'Melbourne',
  'Toronto', 'Vancouver', 'New York', 'Los Angeles', 'San Francisco', 'Seattle', 'Hawaii', 'Honolulu',
]

/**
 * Which city auto mode should follow for a trip: the weather location
 * recorded on the itinerary first, then a known city name in the title.
 * Returns '' when nothing can be inferred (caller falls back quietly).
 */
export function inferTripCity(trip: Pick<Trip, 'title' | 'dailyItinerary'> | null | undefined): string {
  if (!trip) return ''
  const recorded = trip.dailyItinerary?.find((day) => day.weather?.location?.trim())?.weather.location.trim()
  if (recorded) return recorded
  const title = trip.title || ''
  const lower = title.toLowerCase()
  for (const city of TITLE_CITIES) {
    if (lower.includes(city.toLowerCase())) return city
  }
  return ''
}
