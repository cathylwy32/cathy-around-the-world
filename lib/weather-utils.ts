import type { WeatherKind } from './types'

export type WeatherModelInfo = {
  id: string
  label: string
  /** True only when the model is run by that country's national weather service. */
  official: boolean
}

const BEST_MATCH: WeatherModelInfo = {
  id: 'best_match',
  label: 'Open-Meteo 綜合最佳匹配模型（best_match）',
  official: false,
}

/**
 * National weather-service models exposed through Open-Meteo's `models`
 * parameter, keyed by ISO country code of the destination.
 * Countries without a dedicated model fall back to best_match and are
 * labelled as such in the UI — never presented as an official model.
 */
const NATIONAL_MODELS: Record<string, WeatherModelInfo> = {
  JP: { id: 'jma_seamless', label: '日本氣象廳 JMA 模型（jma_seamless，經 Open-Meteo）', official: true },
  KR: { id: 'kma_seamless', label: '韓國氣象廳 KMA 模型（kma_seamless，經 Open-Meteo）', official: true },
  CN: { id: 'cma_grapes_global', label: '中國氣象局 CMA GRAPES 模型（cma_grapes_global，經 Open-Meteo）', official: true },
  GB: { id: 'ukmo_seamless', label: '英國氣象局 Met Office 模型（ukmo_seamless，經 Open-Meteo）', official: true },
  FR: { id: 'meteofrance_seamless', label: '法國氣象局 Météo-France 模型（meteofrance_seamless，經 Open-Meteo）', official: true },
  DE: { id: 'icon_seamless', label: '德國氣象局 DWD ICON 模型（icon_seamless，經 Open-Meteo）', official: true },
  CA: { id: 'gem_seamless', label: '加拿大環境及氣候變化部 GEM 模型（gem_seamless，經 Open-Meteo）', official: true },
  AU: { id: 'bom_access_global', label: '澳洲氣象局 BOM ACCESS 模型（bom_access_global，經 Open-Meteo）', official: true },
  US: { id: 'gfs_seamless', label: '美國 NOAA GFS 模型（gfs_seamless，經 Open-Meteo）', official: true },
  NL: { id: 'knmi_seamless', label: '荷蘭皇家氣象研究所 KNMI 模型（knmi_seamless，經 Open-Meteo）', official: true },
  DK: { id: 'dmi_seamless', label: '丹麥氣象研究所 DMI 模型（dmi_seamless，經 Open-Meteo）', official: true },
}

export function modelForCountry(countryCode: string | null | undefined): WeatherModelInfo {
  if (!countryCode) return BEST_MATCH
  return NATIONAL_MODELS[countryCode.toUpperCase()] || BEST_MATCH
}

export const BEST_MATCH_MODEL = BEST_MATCH

/**
 * Open-Meteo geocoding does not match several common Traditional Chinese
 * city names (e.g. 首爾, 台北, 大阪 return no results), so map them to a
 * query that does match. The matched place name/country is always shown
 * back to the user so a wrong match is visible.
 */
const CITY_ALIASES: Record<string, string> = {
  首爾: 'Seoul',
  漢城: 'Seoul',
  釜山: 'Busan',
  濟州: 'Jeju City',
  台北: 'Taipei',
  臺北: 'Taipei',
  台中: 'Taichung',
  臺中: 'Taichung',
  台南: 'Tainan',
  臺南: 'Tainan',
  高雄: 'Kaohsiung',
  大阪: 'Osaka',
  東京: 'Tokyo',
  京都: 'Kyoto',
  名古屋: 'Nagoya',
  福岡: 'Fukuoka',
  札幌: 'Sapporo',
  沖繩: 'Naha',
  那霸: 'Naha',
  胡志明市: 'Ho Chi Minh City',
  西貢: 'Ho Chi Minh City',
  河內: 'Hanoi',
  峴港: 'Da Nang',
  曼谷: 'Bangkok',
  清邁: 'Chiang Mai',
  布吉: 'Phuket',
  普吉: 'Phuket',
  新加坡: 'Singapore',
  吉隆坡: 'Kuala Lumpur',
  檳城: 'George Town',
  馬尼拉: 'Manila',
  宿霧: 'Cebu City',
  雅加達: 'Jakarta',
  峇里: 'Denpasar',
  巴里島: 'Denpasar',
  香港: 'Hong Kong',
  澳門: 'Macau',
  北京: 'Beijing',
  上海: 'Shanghai',
  廣州: 'Guangzhou',
  深圳: 'Shenzhen',
  成都: 'Chengdu',
  西安: 'Xi’an',
  倫敦: 'London',
  巴黎: 'Paris',
  柏林: 'Berlin',
  慕尼黑: 'Munich',
  阿姆斯特丹: 'Amsterdam',
  哥本哈根: 'Copenhagen',
  悉尼: 'Sydney',
  雪梨: 'Sydney',
  墨爾本: 'Melbourne',
  布里斯班: 'Brisbane',
  多倫多: 'Toronto',
  溫哥華: 'Vancouver',
  紐約: 'New York',
  洛杉磯: 'Los Angeles',
  三藩市: 'San Francisco',
  舊金山: 'San Francisco',
  西雅圖: 'Seattle',
  夏威夷: 'Honolulu',
  檀香山: 'Honolulu',
}

export function geocodingQuery(city: string): string {
  const trimmed = city.trim()
  return CITY_ALIASES[trimmed] || trimmed
}

/** WMO weather interpretation codes used by Open-Meteo. */
export function weatherCodeInfo(code: number | null | undefined): { label: string; kind: WeatherKind } {
  if (code === null || code === undefined || Number.isNaN(code)) return { label: '—', kind: 'cloudy' }
  if (code === 0) return { label: '晴朗', kind: 'sunny' }
  if (code === 1) return { label: '大致晴朗', kind: 'sunny' }
  if (code === 2) return { label: '部分多雲', kind: 'cloudy' }
  if (code === 3) return { label: '陰天', kind: 'overcast' }
  if (code === 45 || code === 48) return { label: '有霧', kind: 'overcast' }
  if ([51, 53, 55, 56, 57].includes(code)) return { label: '毛毛雨', kind: 'rainy' }
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: '有雨', kind: 'rainy' }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: '有雪', kind: 'snowy' }
  if ([95, 96, 99].includes(code)) return { label: '雷暴', kind: 'rainy' }
  return { label: '多雲', kind: 'cloudy' }
}
