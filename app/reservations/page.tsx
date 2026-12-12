'use client'

import { ClipboardList, Download, FileText, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { TripPicker } from '@/components/TripPicker'
import { useTrips } from '@/lib/store'
import { Reservation, ReservationType } from '@/lib/types'

const types: ReservationType[] = ['Boarding pass', 'Flight', 'Hotel', 'Car rental', 'Train', 'Restaurant', 'Attraction', 'Other']
const blank = { type: 'Flight' as ReservationType, date: '', note: '', fileName: '', fileDataUrl: '' }

export default function ReservationsPage() {
  const { trips, settings, addReservation, updateReservation, deleteReservation } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [sort, setSort] = useState<'date' | 'type'>('date')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setEditing(null); setForm(blank); setError(null) }, [trip?.id])
  const reservations = useMemo(() => [...(trip?.reservations || [])].sort((a, b) => sort === 'date' ? a.date.localeCompare(b.date) : a.type.localeCompare(b.type)), [trip, sort])
  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立旅程</h3></div></div>
  const set = (key: keyof typeof blank, value: string) => setForm((current) => ({ ...current, [key]: value }))
  const save = () => { if (!form.date && !form.note.trim() && !form.fileDataUrl) { setError('請至少填寫日期、備註，或上傳 PDF 檔案。'); return } setError(null); if (editing) updateReservation(trip.id, editing, form); else addReservation(trip.id, form); setForm(blank); setEditing(null) }
  const edit = (item: Reservation) => { setEditing(item.id); setForm({ type: item.type, date: item.date, note: item.note || '', fileName: item.fileName || '', fileDataUrl: item.fileDataUrl || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const upload = (file: File | undefined) => {
    if (!file) return
    if (file.type !== 'application/pdf') { setError('只支援 PDF 檔案。'); return }
    if (file.size > 2_500_000) { setError('PDF 太大（上限約 2.5 MB），因為檔案會保存在此瀏覽器。請壓縮後再上傳。'); return }
    setError(null)
    const reader = new FileReader()
    reader.onload = () => setForm((current) => ({ ...current, fileName: file.name, fileDataUrl: String(reader.result) }))
    reader.onerror = () => setError('讀取 PDF 失敗，請再試一次。')
    reader.readAsDataURL(file)
  }
  return <div className="page-wrap"><header className="page-header"><div><span className="eyebrow">KEEP EVERY CONFIRMATION CLOSE</span><h1>預約管理</h1><p>用最簡單的方式保存預約日期、備註與相關檔案。</p></div><div className="header-actions"><TripPicker label="旅程" /><select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="date">按日期排序</option><option value="type">按類型排序</option></select></div></header><div className="reservation-layout"><section className="panel reservation-form"><div className="panel-heading"><div><h2>{editing ? '編輯預約' : '新增預約'}</h2><p>只需要記錄類型、日期、備註及相關檔案。</p></div>{editing && <button className="mini-action" aria-label="取消編輯" onClick={() => { setEditing(null); setForm(blank); setError(null) }}><X size={16} /></button>}</div><label>預約類型<select value={form.type} onChange={(e) => set('type', e.target.value)}>{types.map((type) => <option key={type}>{type}</option>)}</select></label><label>日期<input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></label><label>備註<textarea rows={5} value={form.note} onChange={(e) => set('note', e.target.value)} placeholder="記下預約重點、聯絡人或其他提醒" /></label><div className="file-upload"><Upload size={17} /><div><strong>{form.fileName || '上傳 PDF 檔案'}</strong><small>上傳後可直接在預約卡片內預覽及下載</small></div><label className="button ghost">選擇檔案<input hidden type="file" accept="application/pdf" onChange={(e) => upload(e.target.files?.[0])} /></label></div>{error && <div className="form-error" role="alert">{error}</div>}{form.fileDataUrl && <button type="button" className="button ghost full-button" onClick={() => setForm((current) => ({ ...current, fileName: '', fileDataUrl: '' }))}>移除已上傳的 PDF</button>}<button className="button primary full-button" onClick={save}><Plus size={16} />{editing ? '保存變更' : '加入預約'}</button></section><section className="reservation-list"><div className="section-title-row"><h2>我的預約</h2><span>{reservations.length} items</span></div>{reservations.length ? reservations.map((item) => <article className="reservation-card" key={item.id}><div className="reservation-date"><strong>{item.date ? new Date(`${item.date}T12:00:00`).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' }) : '待定'}</strong><small>{item.date || '未設定日期'}</small></div><div className="reservation-main"><div className="reservation-title"><span className="reservation-badge">{item.type}</span><h3>{item.type}</h3></div>{item.note && <p className="reservation-note">{item.note}</p>}{item.fileDataUrl && <div className="reservation-file"><FileText size={15} /><span>{item.fileName}</span><a href={item.fileDataUrl} download={item.fileName}>下載 <Download size={13} /></a></div>}{item.fileDataUrl && <details className="pdf-preview"><summary>直接檢視 PDF</summary><iframe src={item.fileDataUrl} title={item.fileName || '預約 PDF'} /></details>}</div><div className="card-actions"><button className="mini-action" aria-label="編輯預約" onClick={() => edit(item)}><Pencil size={14} /></button><button className="mini-action" aria-label="刪除預約" onClick={() => { if (window.confirm('確定要刪除這項預約嗎？')) deleteReservation(trip.id, item.id) }}><Trash2 size={14} /></button></div></article>) : <div className="empty-state"><ClipboardList size={27} /><h3>還沒有預約</h3><p>保存一項預約，讓重要資料隨時都在。</p></div>}</section></div></div>
}
