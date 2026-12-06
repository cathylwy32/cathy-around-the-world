'use client'

import { CalendarClock, Check, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTrips } from '@/lib/store'

function getLeft(target: string) { const diff = new Date(target).getTime() - Date.now(); return { done: diff <= 0, days: Math.max(0, Math.floor(diff / 86400000)), hours: Math.max(0, Math.floor(diff / 3600000) % 24), minutes: Math.max(0, Math.floor(diff / 60000) % 60), seconds: Math.max(0, Math.floor(diff / 1000) % 60) } }
export function CountdownCard() {
  const { trips, updateTrip } = useTrips(); const [tripId, setTripId] = useState(trips[0]?.id || ''); const trip = trips.find((item) => item.id === tripId) || trips[0]; const [title, setTitle] = useState(trip?.countdown?.title || ''); const [dateTime, setDateTime] = useState(trip?.countdown?.dateTime || ''); const [now, setNow] = useState(Date.now())
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  useEffect(() => { setTitle(trip?.countdown?.title || ''); setDateTime(trip?.countdown?.dateTime || '') }, [trip?.id, trip?.countdown])
  const left = useMemo(() => trip?.countdown ? getLeft(trip.countdown.dateTime) : null, [trip?.countdown, now])
  if (!trip) return null
  const save = () => updateTrip(trip.id, { countdown: { title, dateTime } })
  return <section className={`countdown-card ${trip.countdown ? '' : 'setup'}`}><div className="countdown-head"><div><span className="eyebrow">NEXT DEPARTURE</span>{trip.countdown ? <><h2>{trip.countdown.title}</h2><p><CalendarClock size={14} />{new Date(trip.countdown.dateTime).toLocaleString('zh-TW', { dateStyle: 'medium', timeStyle: 'short' })}</p></> : <><h2>為下一趟旅行設定倒數</h2><p>輸入日期與時間，首頁會每秒更新。</p></>}</div>{trip.countdown && <div className="countdown-actions"><button className="mini-action" onClick={() => updateTrip(trip.id, { countdown: null })}><Trash2 size={15} /></button><button className="mini-action" onClick={() => updateTrip(trip.id, { countdown: null })}><Pencil size={15} /></button></div>}</div>{trips.length > 1 && <select className="countdown-trip-select" value={trip.id} onChange={(event) => setTripId(event.target.value)}>{trips.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>}{trip.countdown ? left?.done ? <div className="countdown-started"><Check size={20} />旅行開始了，祝你一路順風。</div> : <div className="countdown-numbers"><div><strong>{left?.days}</strong><small>天</small></div><i>:</i><div><strong>{String(left?.hours).padStart(2, '0')}</strong><small>小時</small></div><i>:</i><div><strong>{String(left?.minutes).padStart(2, '0')}</strong><small>分鐘</small></div><i>:</i><div><strong>{String(left?.seconds).padStart(2, '0')}</strong><small>秒</small></div></div> : <div className="countdown-form"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="旅行名稱" /><input type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} /><button className="button primary" disabled={!title || !dateTime} onClick={save}><CalendarClock size={16} />開始倒數</button></div>}</section>
}
