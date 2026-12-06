'use client'

import { Check, Info, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTrips } from '@/lib/store'

const rate = 0.055
export default function ToolboxPage() {
  const { trips, toggleChecklist, addChecklist } = useTrips()
  const trip = trips[0]
  const [newItem, setNewItem] = useState('')
  const [jpy, setJpy] = useState('10000')
  const [hkd, setHkd] = useState((10000 * rate).toFixed(2))
  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立一趟旅程</h3></div></div>
  const completed = trip.checklist.filter((item) => item.completed).length
  const progress = Math.round((completed / Math.max(trip.checklist.length, 1)) * 100)
  const submitItem = (event: React.FormEvent) => { event.preventDefault(); if (!newItem.trim()) return; addChecklist(trip.id, newItem.trim()); setNewItem('') }
  return <div className="page-wrap"><header className="page-header"><div><span className="eyebrow">SMALL THINGS, BIG PEACE OF MIND</span><h1>旅行工具</h1><p>出發前整理好，路上就可以只看風景。</p></div></header><div className="toolbox-grid"><section className="panel"><div className="panel-heading"><div><h2>出發前檢查清單</h2><p>給未來的自己一個安心的提醒</p></div><span className="muted-small">{completed}/{trip.checklist.length} 完成</span></div><div className="checklist-progress"><div className="progress-track"><span style={{ width: `${progress}%` }} /></div><strong>{progress}%</strong></div><div className="checklist">{trip.checklist.map((item) => <div key={item.id} className={`check-item ${item.completed ? 'checked' : ''}`}><button className={`check-box ${item.completed ? 'checked' : ''}`} onClick={() => toggleChecklist(trip.id, item.id)} aria-label={`標記${item.item}`}>{item.completed && <Check size={13} strokeWidth={3} />}</button><label onClick={() => toggleChecklist(trip.id, item.id)}>{item.item}</label><button className="delete-check" aria-label="刪除項目"><Trash2 size={14} /></button></div>)}</div><form className="add-check-form" onSubmit={submitItem}><input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="新增一項自己的提醒..." /><button className="button ghost" type="submit"><Plus size={15} />加入</button></form></section><section className="panel currency-panel"><div className="panel-heading"><div><h2>匯率換算</h2><p>旅途中，快速知道大概是多少。</p></div><span className="rate-badge">1 JPY = {rate} HKD</span></div><div className="currency-stack"><label className="currency-field"><header><span>日本円</span><strong>JPY</strong></header><input type="number" min="0" value={jpy} onChange={(e) => { setJpy(e.target.value); setHkd(((Number(e.target.value) || 0) * rate).toFixed(2)) }} /></label><button className="swap-button" onClick={() => { const nextJpy = (Number(hkd) / rate).toFixed(0); setJpy(nextJpy); setHkd((Number(jpy) * rate).toFixed(2)) }} aria-label="交換幣別"><RefreshCw size={15} /></button><label className="currency-field"><header><span>港幣</span><strong>HKD</strong></header><input type="number" min="0" value={hkd} onChange={(e) => { setHkd(e.target.value); setJpy(((Number(e.target.value) || 0) / rate).toFixed(0)) }} /></label></div><div className="toolbox-note"><Info size={15} /><span>匯率為示意值，實際換匯時請以銀行或信用卡公司的即時匯率為準。</span></div></section></div></div>
}
