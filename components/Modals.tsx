'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, Calendar, Check, ChevronDown, CircleDollarSign, Clock3, MapPin, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Activity, ActivityType } from '@/lib/types'
import { typeMeta } from './WeatherIcon'

export function ModalFrame({ title, eyebrow, onClose, children }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}><motion.div className="modal-card" role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} onMouseDown={(e) => e.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="關閉"><X size={19} /></button></div>{children}</motion.div></motion.div>
}

export function CreateTripModal({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (input: { title: string; startDate: string; endDate: string; coverImage: string }) => void }) {
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('2027-03-25')
  const [endDate, setEndDate] = useState('2027-04-02')
  const [coverImage, setCoverImage] = useState('https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80')
  const rawDays = Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1
  const datesValid = Boolean(startDate && endDate && rawDays >= 1)
  const days = Math.max(1, rawDays)
  useEffect(() => { if (!open) { setTitle(''); setStartDate('2027-03-25'); setEndDate('2027-04-02') } }, [open])
  return <AnimatePresence>{open && <ModalFrame title="新增一趟旅程" eyebrow="NEW TRIP" onClose={onClose}><div className="modal-form"><label>旅程標題<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：京都秋日散步" autoFocus /></label><div className="form-grid"><label>開始日期<div className="input-with-icon"><Calendar size={16} /><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div></label><label>結束日期<div className="input-with-icon"><Calendar size={16} /><input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} /></div></label></div><div className="days-preview"><span><Clock3 size={16} />旅程長度</span><strong>{datesValid ? days + ' 天' : '結束日期不可早於開始日期'}</strong></div><label>封面圖 URL<input value={coverImage} onChange={(e) => setCoverImage(e.target.value)} placeholder="貼上圖片網址" /></label><div className="modal-actions"><button className="button ghost" onClick={onClose}>先不建立</button><button className="button primary" disabled={!title.trim() || !datesValid} onClick={() => { onCreate({ title: title.trim(), startDate, endDate, coverImage: coverImage.trim() }); onClose() }}><Plus size={17} />建立旅程</button></div></div></ModalFrame>}</AnimatePresence>
}

const activityTypes: ActivityType[] = ['Sightseeing', 'Food', 'Transport', 'Hotel', 'Shopping']
export function ActivityModal({ open, onClose, onSave, activity }: { open: boolean; onClose: () => void; onSave: (activity: Omit<Activity, 'id'>) => void; activity?: Activity | null }) {
  const [type, setType] = useState<ActivityType>('Sightseeing')
  const [time, setTime] = useState('10:00')
  const [location, setLocation] = useState('')
  const [note, setNote] = useState('')
  const [cost, setCost] = useState('0')
  useEffect(() => { if (open) { setType(activity?.type || 'Sightseeing'); setTime(activity?.time || '10:00'); setLocation(activity?.location || ''); setNote(activity?.note || ''); setCost(String(activity?.cost || 0)) } }, [open, activity])
  return <AnimatePresence>{open && <ModalFrame title={activity ? '編輯活動' : '加入一天的行程'} eyebrow={activity ? 'EDIT ACTIVITY' : 'NEW ACTIVITY'} onClose={onClose}><div className="modal-form"><div><span className="field-label">活動類型</span><div className="type-grid">{activityTypes.map((item) => <button key={item} className={`type-choice ${type === item ? 'selected' : ''} ${typeMeta[item].color}`} onClick={() => setType(item)}><span>{typeMeta[item].emoji}</span><small>{typeMeta[item].label}</small></button>)}</div></div><div className="form-grid"><label>時間<div className="input-with-icon"><Clock3 size={16} /><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div></label><label>預計花費<div className="input-with-icon"><CircleDollarSign size={16} /><input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} /></div></label></div><label>地點名稱<div className="input-with-icon"><MapPin size={16} /><input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={type === 'Transport' ? '例如：淺草寺 → 東京晴空塔' : '例如：伏見稻荷大社'} /></div></label><label>備註<textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="記下一點讓這趟旅程更順利的事" /></label><div className="modal-actions"><button className="button ghost" onClick={onClose}>取消</button><button className="button primary" disabled={!location.trim() || !time} onClick={() => { onSave({ type, time, location: location.trim(), note: note.trim(), cost: Math.max(0, Number(cost) || 0) }); onClose() }}><Check size={17} />儲存活動</button></div></div></ModalFrame>}</AnimatePresence>
}
