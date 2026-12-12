export const CURRENCIES = [
  { code: 'HKD', label: '港幣', symbol: 'HK$' },
  { code: 'USD', label: '美元', symbol: 'US$' },
  { code: 'CNY', label: '人民幣', symbol: '¥' },
  { code: 'JPY', label: '日圓', symbol: '¥' },
  { code: 'KRW', label: '韓圓', symbol: '₩' },
  { code: 'TWD', label: '新台幣', symbol: 'NT$' },
  { code: 'THB', label: '泰銖', symbol: '฿' },
  { code: 'SGD', label: '新加坡元', symbol: 'S$' },
  { code: 'MYR', label: '馬來西亞令吉', symbol: 'RM' },
  { code: 'VND', label: '越南盾', symbol: '₫' },
  { code: 'PHP', label: '菲律賓披索', symbol: '₱' },
  { code: 'EUR', label: '歐元', symbol: '€' },
  { code: 'GBP', label: '英鎊', symbol: '£' },
  { code: 'AUD', label: '澳元', symbol: 'A$' },
  { code: 'CAD', label: '加拿大元', symbol: 'C$' },
] as const

export type CurrencyCode = (typeof CURRENCIES)[number]['code']

export const CURRENCY_CODES = CURRENCIES.map((item) => item.code) as CurrencyCode[]

export function isCurrencyCode(value: string | null | undefined): value is CurrencyCode {
  return Boolean(value && (CURRENCY_CODES as string[]).includes(value))
}

export function currencyLabel(code: CurrencyCode): string {
  return CURRENCIES.find((item) => item.code === code)?.label || code
}

/** Format a rate/amount without hiding small rates (e.g. JPY -> HKD ≈ 0.0485). */
export function formatFxNumber(value: number, maximumFractionDigits = 6): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const digits = abs !== 0 && abs < 0.01 ? 8 : abs < 1 ? 6 : abs < 100 ? 4 : 2
  return value.toLocaleString('zh-Hant-HK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.min(digits, maximumFractionDigits === 6 ? digits : maximumFractionDigits),
  })
}

export function formatFxAmount(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const digits = abs !== 0 && abs < 1 ? 4 : 2
  return value.toLocaleString('zh-Hant-HK', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
