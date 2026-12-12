'use client'

import { Check, Pencil, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { TripPicker } from '@/components/TripPicker'
import { useTrips } from '@/lib/store'
import { ShoppingItem } from '@/lib/types'

const blank = { name: '', quantity: '1', purchased: false }

export default function ShoppingPage() {
  const { trips, settings, addShopping, updateShopping, deleteShopping } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const [tab, setTab] = useState<'todo' | 'done'>('todo')
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  useEffect(() => { setEditing(null); setForm(blank) }, [trip?.id])
  const items = useMemo(() => [...(trip?.shopping || [])].filter((item) => tab === 'done' ? item.purchased : !item.purchased).sort((a, b) => a.name.localeCompare(b.name)), [trip, tab])
  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立旅程</h3></div></div>
  const set = (key: keyof typeof blank, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }))
  const save = () => { if (!form.name.trim()) return; const item = { name: form.name.trim(), quantity: Math.max(1, Math.floor(Number(form.quantity) || 1)), purchased: form.purchased }; if (editing) updateShopping(trip.id, editing, item); else addShopping(trip.id, item); setForm(blank); setEditing(null) }
  const edit = (item: ShoppingItem) => { setEditing(item.id); setForm({ name: item.name, quantity: String(item.quantity), purchased: item.purchased }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  return <div className="page-wrap"><header className="page-header"><div><span className="eyebrow">A LITTLE MEMORY TO TAKE HOME</span><h1>購物清單</h1><p>只記下想買的商品與數量，旅途中更輕鬆。</p></div><div className="header-actions"><TripPicker label="旅程" /><div className="day-count"><strong>{trip.shopping.length}</strong><span>件商品</span></div></div></header><div className="shopping-layout"><section className="panel shopping-form"><div className="panel-heading"><div><h2>{editing ? '編輯商品' : '新增商品'}</h2><p>每件商品只需要名稱和數量。</p></div>{editing && <button className="mini-action" onClick={() => { setEditing(null); setForm(blank) }}><X size={16} /></button>}</div><label>商品名稱<input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="例如：東京香蕉蛋糕" /></label><label>數量<input type="number" min="1" step="1" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} /></label><button className="button primary full-button" onClick={save}><Plus size={16} />{editing ? '保存商品' : '加入待購買'}</button></section><section><div className="shopping-tabs"><button className={tab === 'todo' ? 'active' : ''} onClick={() => setTab('todo')}>待購買 <span>{trip.shopping.filter((item) => !item.purchased).length}</span></button><button className={tab === 'done' ? 'active' : ''} onClick={() => setTab('done')}>已購買 <span>{trip.shopping.filter((item) => item.purchased).length}</span></button></div><div className="shopping-list">{items.length ? items.map((item) => <article className={`shopping-card ${item.purchased ? 'purchased' : ''}`} key={item.id}><div className="shopping-thumb"><ShoppingBag size={17} /></div><div className="shopping-copy"><h3>{item.name}</h3><p>數量：{item.quantity}</p></div><div className="card-actions"><button className={`check-box ${item.purchased ? 'checked' : ''}`} onClick={() => updateShopping(trip.id, item.id, { purchased: !item.purchased })} aria-label={item.purchased ? '改回待購買' : '標記為已購買'}>{item.purchased && <Check size={13} />}</button><button className="mini-action" onClick={() => edit(item)} aria-label="編輯商品"><Pencil size={14} /></button><button className="mini-action" onClick={() => { if (window.confirm(`確定要刪除「${item.name}」嗎？`)) deleteShopping(trip.id, item.id) }} aria-label="刪除商品"><Trash2 size={14} /></button></div></article>) : <div className="empty-state"><ShoppingBag size={27} /><h3>{tab === 'todo' ? '待購清單是空的' : '還沒有已購商品'}</h3><p>先記下一個旅途中想帶回家的東西。</p></div>}</div></section></div></div>
}
