'use client'

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { CircleDollarSign, PiggyBank, TrendingDown, WalletCards } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TripPicker } from '@/components/TripPicker'
import { useTrips } from '@/lib/store'
import { tripSpent } from '@/components/TripCard'

const categories = [
  { key: 'Food', label: '餐飲', color: '#ee8b42', icon: '🍽️' },
  { key: 'Transport', label: '交通', color: '#4eaa83', icon: '↗' },
  { key: 'Hotel', label: '住宿', color: '#9470be', icon: '⌂' },
  { key: 'Sightseeing', label: '觀光', color: '#5589c9', icon: '◉' },
  { key: 'Shopping', label: '購物', color: '#df7795', icon: '◇' },
]

export default function BudgetPage() {
  const { trips, settings, updateTrip } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const [budgetInput, setBudgetInput] = useState('')
  useEffect(() => { setBudgetInput(trip ? String(trip.budget.total) : '') }, [trip?.id, trip?.budget.total])
  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立一趟旅程</h3><p>建立旅程後就可以追蹤預算。</p></div></div>
  const saveBudget = () => { const total = Math.max(0, Math.round(Number(budgetInput) || 0)); updateTrip(trip.id, { budget: { total } }); setBudgetInput(String(total)) }
  const percentUsed = trip.budget.total > 0 ? Math.round((tripSpent(trip) / trip.budget.total) * 100) : 0
  const spent = tripSpent(trip)
  const total = trip.budget.total
  const remaining = total - spent
  const data = categories.map((category) => ({ ...category, value: trip.dailyItinerary.reduce((sum, day) => sum + day.activities.filter((activity) => activity.type === category.key).reduce((daySum, activity) => daySum + activity.cost, 0), 0) })).filter((category) => category.value > 0)
  const max = Math.max(...categories.map((category) => trip.dailyItinerary.reduce((sum, day) => sum + day.activities.filter((activity) => activity.type === category.key).reduce((daySum, activity) => daySum + activity.cost, 0), 0)), 1)
  return <div className="page-wrap"><header className="page-header"><div><span className="eyebrow">A QUIET LOOK AT THE NUMBERS</span><h1>預算追蹤</h1><p>{trip.title} · 每一筆花費，都為旅程服務。</p></div><div className="header-actions"><TripPicker label="旅程" /><div className="day-count"><CircleDollarSign size={16} /><span>幣別</span><strong>JPY</strong></div></div></header><div className="budget-summary"><div className="stat-card accent"><div className="stat-label"><WalletCards size={15} />總預算</div><div className="stat-value">¥ {total.toLocaleString()}</div><div className="budget-edit"><label>設定上限 ¥<input type="number" min="0" step="1000" value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} onBlur={saveBudget} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} aria-label="總預算（日圓）" /></label><span>改完按 Enter 或離開欄位即保存</span></div></div><div className="stat-card"><div className="stat-label"><TrendingDown size={15} />已花費</div><div className="stat-value">¥ {spent.toLocaleString()}</div><div className="stat-sub">佔總預算 {percentUsed}%</div></div><div className={`stat-card ${remaining < 0 ? 'over-budget' : ''}`}><div className="stat-label"><PiggyBank size={15} />剩餘預算</div><div className="stat-value">¥ {remaining.toLocaleString()}</div><div className="stat-sub">{remaining < 0 ? '已超出設定預算' : '可以留給下一個驚喜'}</div></div></div><div className="budget-grid"><section className="panel"><div className="panel-heading"><div><h2>支出分布</h2><p>依行程活動類型自動整理</p></div><span className="rate-badge" style={{ color: 'var(--red)', background: '#fff0f3', borderColor: '#ffd6df' }}>LIVE</span></div><div className="chart-wrap" style={{ position: 'relative' }}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.length ? data : [{ value: 1, color: '#edf0ef' }]} innerRadius={66} outerRadius={91} paddingAngle={4} dataKey="value" stroke="none">{(data.length ? data : [{ color: '#edf0ef' }]).map((entry, index) => <Cell key={index} fill={entry.color} />)}</Pie><Tooltip formatter={(value: number) => `¥ ${value.toLocaleString()}`} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{percentUsed}%</strong><small>已使用</small></div></div></section><section className="panel"><div className="panel-heading"><div><h2>類別明細</h2><p>目前已安排的預計花費</p></div><span className="muted-small">共 {data.length} 類</span></div><div className="category-list">{categories.map((category) => { const value = data.find((item) => item.key === category.key)?.value || 0; const isOver = value > total * .35; return <div key={category.key} className={`category-row ${isOver ? 'over-budget' : ''}`}><span className="category-icon" style={{ background: `${category.color}18` }}>{category.icon}</span><div className="category-copy"><header><span>{category.label}</span><strong>¥ {value.toLocaleString()}</strong></header><small>{spent ? Math.round((value / spent) * 100) : 0}% of spent</small><div className="category-progress"><span style={{ width: `${Math.round((value / max) * 100)}%`, background: category.color }} /></div></div></div> })}</div></section></div></div>
}
