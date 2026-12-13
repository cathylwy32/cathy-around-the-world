'use client'

import { ArrowUpRight, CalendarHeart, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { CreateTripModal } from '@/components/Modals'
import { TripCard } from '@/components/TripCard'
import { CountdownCard } from '@/components/CountdownCard'
import { EditableNote } from '@/components/EditableNote'
import { useTrips } from '@/lib/store'
import { ContinueTripShortcut, InstallAppCard } from '@/components/PwaHome'

export default function DashboardPage() {
  const { trips, addTrip, deleteTrip } = useTrips()
  const [modalOpen, setModalOpen] = useState(false)
  const totalPlanned = trips.reduce((sum, trip) => sum + trip.dailyItinerary.reduce((daySum, day) => daySum + day.activities.length, 0), 0)
  return <div className="page-wrap">
    <ContinueTripShortcut />
    <InstallAppCard />
    <header className="page-header"><div><span className="eyebrow">CATHY 漫遊世界</span><h1>我的旅程</h1><p>開始規劃你的下一趟旅行，讓每一站都有被記住的理由。</p></div><div className="header-actions"><button className="button primary" onClick={() => setModalOpen(true)}><Plus size={17} />新增旅程</button></div></header>
    <section className="dashboard-banner"><div className="banner-content"><span className="eyebrow">A LITTLE NOTE FOR YOU</span><EditableNote /><EditableNote storageKey="cathy-world-subnote-v1" defaultValue="把想去的地方寫下來，剩下的交給旅途發生。" className="editable-note-sub" /></div><div className="banner-note"><Sparkles size={18} /><span>目前有 <b>{trips.length}</b> 趟旅程 · <b>{totalPlanned}</b> 個行程節點</span></div></section>
    <CountdownCard />
    <div className="section-title-row"><h2>即將到來的旅程</h2><span>{trips.length} trips in your notebook</span></div>
    {trips.length ? <div className="trip-grid">{trips.map((trip) => <TripCard key={trip.id} trip={trip} onDelete={(id) => { if (window.confirm('確定要刪除這趟旅程嗎？')) deleteTrip(id) }} />)}<button className="empty-state add-trip-tile" onClick={() => setModalOpen(true)}><Plus size={23} /><h3>再計畫一趟旅程</h3><p>從一個日期或一個想念的地方開始。</p><span className="text-link">建立新旅程 <ArrowUpRight size={15} /></span></button></div> : <div className="empty-state"><CalendarHeart size={28} /><h3>還沒有旅程</h3><p>從一個你想去很久的地方開始吧。</p><button className="button primary" onClick={() => setModalOpen(true)}><Plus size={16} />新增第一趟旅程</button></div>}
    <CreateTripModal open={modalOpen} onClose={() => setModalOpen(false)} onCreate={addTrip} />
  </div>
}
