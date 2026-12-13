'use client'

import { ArrowUpDown, Check, Info, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TripPicker } from '@/components/TripPicker'
import { DeviceSyncPanel } from '@/components/DeviceSyncPanel'
import { BackgroundWeatherPicker } from '@/components/WeatherBackground'
import { CURRENCIES, currencyLabel, formatFxAmount, formatFxNumber, isCurrencyCode, type CurrencyCode } from '@/lib/fx'
import { useTrips } from '@/lib/store'

type FxResponse = {
  from: CurrencyCode
  to: CurrencyCode
  rate: number
  rates: Record<string, number>
  source: string
  sourceUrl: string
  updatedAt: string | null
  nextUpdateAt: string | null
  fetchedAt: string
}

const FX_STORAGE_KEY = 'cathy-world-fx-selection-v1'
const AUTO_REFRESH_MS = 60_000

export default function ToolboxPage() {
  const { trips, settings, toggleChecklist, addChecklist, deleteChecklist } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const [newItem, setNewItem] = useState('')

  const [from, setFrom] = useState<CurrencyCode>('JPY')
  const [to, setTo] = useState<CurrencyCode>('HKD')
  const [amount, setAmount] = useState('10000')
  const [convertedInput, setConvertedInput] = useState<string | null>(null)
  const [fx, setFx] = useState<FxResponse | null>(null)
  const [fxLoading, setFxLoading] = useState(false)
  const [fxError, setFxError] = useState<string | null>(null)
  const [lastSync, setLastSync] = useState<string | null>(null)
  const fxRequestId = useRef(0)
  const pairRef = useRef({ from, to })
  pairRef.current = { from, to }

  const fetchFx = useCallback(async (nextFrom: CurrencyCode, nextTo: CurrencyCode) => {
    const id = ++fxRequestId.current
    setFxLoading(true)
    try {
      const response = await fetch(`/api/fx?from=${nextFrom}&to=${nextTo}`)
      const payload = await response.json().catch(() => null)
      if (id !== fxRequestId.current) return
      if (!response.ok) throw new Error(payload?.error || '暫時無法取得實時匯率，請稍後再試。')
      setFx(payload as FxResponse)
      setFxError(null)
      setLastSync(new Date().toLocaleTimeString('zh-Hant-HK', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    } catch (err) {
      if (id !== fxRequestId.current) return
      // Keep the last successful rates on screen; only flag the failure.
      setFxError(err instanceof Error ? err.message : '暫時無法取得實時匯率，請稍後再試。')
    } finally {
      if (id === fxRequestId.current) setFxLoading(false)
    }
  }, [])

  // Restore last currency pair, then fetch immediately on page load.
  useEffect(() => {
    let initialFrom: CurrencyCode = 'JPY'
    let initialTo: CurrencyCode = 'HKD'
    try {
      const saved = JSON.parse(window.localStorage.getItem(FX_STORAGE_KEY) || 'null')
      if (isCurrencyCode(saved?.from)) initialFrom = saved.from
      if (isCurrencyCode(saved?.to)) initialTo = saved.to
    } catch {
      /* use defaults */
    }
    setFrom(initialFrom)
    setTo(initialTo)
    void fetchFx(initialFrom, initialTo)
  }, [fetchFx])

  // Auto-refresh every 60 seconds (and when returning to the tab).
  useEffect(() => {
    const timer = window.setInterval(() => {
      const pair = pairRef.current
      void fetchFx(pair.from, pair.to)
    }, AUTO_REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const pair = pairRef.current
        void fetchFx(pair.from, pair.to)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [fetchFx])

  const changePair = (nextFrom: CurrencyCode, nextTo: CurrencyCode) => {
    setFrom(nextFrom)
    setTo(nextTo)
    setConvertedInput(null)
    try {
      window.localStorage.setItem(FX_STORAGE_KEY, JSON.stringify({ from: nextFrom, to: nextTo }))
    } catch {
      /* ignore */
    }
    void fetchFx(nextFrom, nextTo)
  }

  const swap = () => changePair(to, from)

  const rate = fx && fx.from === from && fx.to === to ? fx.rate : null
  const amountNumber = Number(amount)
  const converted = rate !== null && Number.isFinite(amountNumber) ? amountNumber * rate : null
  const convertedValue = convertedInput ?? (converted !== null ? formatFxAmount(converted).replace(/,/g, '') : '')

  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立一趟旅程</h3><p>建立旅程後，就可以整理出發前清單同換算匯率。</p></div></div>
  const completed = trip.checklist.filter((item) => item.completed).length
  const progress = Math.round((completed / Math.max(trip.checklist.length, 1)) * 100)
  const submitItem = (event: React.FormEvent) => { event.preventDefault(); if (!newItem.trim()) return; addChecklist(trip.id, newItem.trim()); setNewItem('') }

  const currencyOptions = CURRENCIES.map((currency) => (
    <option key={currency.code} value={currency.code}>
      {currency.code} · {currency.label}
    </option>
  ))

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div>
          <span className="eyebrow">SMALL THINGS, BIG PEACE OF MIND</span>
          <h1>旅行工具</h1>
          <p>出發前整理好，路上就可以只看風景。</p>
        </div>
        <div className="header-actions"><TripPicker label="旅程" /></div>
      </header>
      <div className="toolbox-grid">
        <DeviceSyncPanel />
        <section className="panel">
          <div className="panel-heading">
            <div><h2>出發前檢查清單</h2><p>{trip.title} · 給未來的自己一個安心的提醒</p></div>
            <span className="muted-small">{completed}/{trip.checklist.length} 完成</span>
          </div>
          <div className="checklist-progress"><div className="progress-track"><span style={{ width: `${progress}%` }} /></div><strong>{progress}%</strong></div>
          <div className="checklist">
            {trip.checklist.length ? trip.checklist.map((item) => (
              <div key={item.id} className={`check-item ${item.completed ? 'checked' : ''}`}>
                <button className={`check-box ${item.completed ? 'checked' : ''}`} onClick={() => toggleChecklist(trip.id, item.id)} aria-label={`標記${item.item}`}>{item.completed && <Check size={13} strokeWidth={3} />}</button>
                <label onClick={() => toggleChecklist(trip.id, item.id)}>{item.item}</label>
                <button className="delete-check" aria-label={`刪除${item.item}`} onClick={() => deleteChecklist(trip.id, item.id)}><Trash2 size={14} /></button>
              </div>
            )) : <div className="empty-mini">清單是空的，在下方加入第一項提醒。</div>}
          </div>
          <form className="add-check-form" onSubmit={submitItem}>
            <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="新增一項自己的提醒..." aria-label="新增清單項目" />
            <button className="button ghost" type="submit"><Plus size={15} />加入</button>
          </form>
        </section>

        <section className="panel currency-panel">
          <div className="panel-heading">
            <div><h2>實時匯率換算</h2><p>自動同步，旅途中快速知道大概是多少。</p></div>
            <button type="button" className="rate-badge fx-refresh" onClick={() => void fetchFx(from, to)} disabled={fxLoading}>
              <RefreshCw size={12} className={fxLoading ? 'spin' : ''} /> {fxLoading ? '同步中…' : '手動刷新'}
            </button>
          </div>

          {fxError && (
            <div className="fx-error" role="alert">
              {fxError}
              {fx ? ' 以下仍顯示上次成功取得的匯率。' : ''}
            </div>
          )}

          <div className="currency-stack">
            <div className="currency-field">
              <header>
                <label>
                  <span className="sr-only">由邊種幣別換算</span>
                  <select className="currency-select" value={from} onChange={(e) => changePair(e.target.value as CurrencyCode, to)} aria-label="由邊種幣別換算">
                    {currencyOptions}
                  </select>
                </label>
                <strong>{from}</strong>
              </header>
              <input
                type="number"
                min="0"
                inputMode="decimal"
                value={amount}
                onChange={(e) => { setAmount(e.target.value); setConvertedInput(null) }}
                aria-label={`${currencyLabel(from)}金額`}
                placeholder="輸入金額"
              />
            </div>

            <button type="button" className="swap-button" onClick={swap} aria-label="交換幣別" title="交換幣別">
              <ArrowUpDown size={15} />
            </button>

            <div className="currency-field">
              <header>
                <label>
                  <span className="sr-only">換算成邊種幣別</span>
                  <select className="currency-select" value={to} onChange={(e) => changePair(from, e.target.value as CurrencyCode)} aria-label="換算成邊種幣別">
                    {currencyOptions}
                  </select>
                </label>
                <strong>{to}</strong>
              </header>
              <input
                type="number"
                min="0"
                inputMode="decimal"
                value={convertedValue}
                onChange={(e) => {
                  setConvertedInput(e.target.value)
                  const value = Number(e.target.value)
                  if (rate && Number.isFinite(value)) setAmount(String(Math.round((value / rate) * 100) / 100))
                }}
                onBlur={() => setConvertedInput(null)}
                aria-label={`${currencyLabel(to)}金額`}
                placeholder={fxLoading && !fx ? '同步匯率中…' : '換算結果'}
              />
            </div>
          </div>

          <div className="fx-rate-line" aria-live="polite">
            {rate !== null ? (
              <>
                <strong>1 {from} = {formatFxNumber(rate)} {to}</strong>
                <span>1 {to} = {formatFxNumber(1 / rate)} {from}</span>
                {converted !== null && Number.isFinite(amountNumber) && (
                  <span>{formatFxAmount(amountNumber)} {from} ≈ {formatFxAmount(converted)} {to}</span>
                )}
              </>
            ) : (
              <span>{fxLoading ? '正在取得實時匯率…' : '尚未取得匯率。'}</span>
            )}
          </div>

          <div className="toolbox-note">
            <Info size={15} />
            <span>
              匯率來源：{fx ? <a href={fx.sourceUrl} target="_blank" rel="noopener noreferrer">{fx.source}</a> : 'ExchangeRate-API (open.er-api.com)'}
              {fx?.updatedAt ? ` · 來源更新時間 ${fx.updatedAt}` : ''}
              {lastSync ? ` · 最後同步 ${lastSync}` : ''}
              {' · 每 60 秒自動刷新。實際換匯請以銀行或信用卡公司的匯率為準。'}
            </span>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div><h2>背景天氣動畫</h2><p>全站背景會跟住天氣郁，揀完即刻生效。</p></div>
          </div>
          <BackgroundWeatherPicker />
          <p className="background-weather-note">
            「自動」會跟目前旅程目的地而家嘅天氣：晴天出陽光、落雪出雪花、落雨出雨絲、多雲出飄雲，
            陣雨（太陽雨）會出彩虹。亦可以手動揀落雪、陽光、彩虹、落雨、多雲或者北極光，或者完全關閉。
            側欄底部都可以隨時切換。
          </p>
        </section>
      </div>
    </div>
  )
}
