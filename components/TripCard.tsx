'use client'

import { ArrowUpRight, CalendarDays, Clock3, MapPin, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Trip } from '@/lib/types'
import { formatRange } from './WeatherIcon'

export function tripSpent(trip: Trip) {
  return trip.dailyItinerary.reduce((sum, day) => sum + day.activities.reduce((daySum, activity) => daySum + activity.cost, 0), 0)
}

export function tripProgress(trip: Trip) {
  const plannedDays = trip.dailyItinerary.filter((day) => day.activities.length > 0).length
  return Math.min(100, Math.round((plannedDays / Math.max(trip.dailyItinerary.length, 1)) * 100))
}

export function daysUntil(startDate: string) {
  const difference = Math.ceil((new Date(`${startDate}T12:00:00`).getTime() - new Date().setHours(12, 0, 0, 0)) / 86400000)
  return difference
}

export function TripCard({ trip, onDelete }: { trip: Trip; onDelete: (id: string) => void }) {
  const router = useRouter()
  const countdown = daysUntil(trip.startDate)
  const progress = tripProgress(trip)
  return <article className="trip-card" onClick={() => router.push(`/trip/${trip.id}`)}>
    <div className="trip-cover" style={trip.coverImage ? { backgroundImage: `url("${trip.coverImage.replace(/"/g, '%22')}")` } : undefined}>
      <div className="cover-overlay" />
      <div className="trip-cover-top"><span className="status-pill light"><span className="status-dot" />{countdown > 0 ? '即將出發' : '行程示範'}</span><button className="more-button" onClick={(event) => { event.stopPropagation(); onDelete(trip.id) }} aria-label="刪除旅程"><Trash2 size={16} /></button></div>
      <div className="cover-caption"><span><MapPin size={13} /> {formatRange(trip.startDate, trip.endDate)}</span><h3>{trip.title}</h3></div>
    </div>
    <div className="trip-card-body">
      <div className="trip-meta-row"><span><CalendarDays size={15} />{formatRange(trip.startDate, trip.endDate)}</span><span><Clock3 size={15} />{trip.dailyItinerary.length} 天</span></div>
      <div className="trip-progress-label"><span>行程規劃進度</span><strong>{progress}%</strong></div>
      <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
      <div className="trip-card-footer"><span>{countdown > 0 ? <><b>{countdown}</b> 天後出發</> : <><b>{progress}%</b> 已完成規劃</>}</span><button className="text-link" onClick={(event) => { event.stopPropagation(); router.push(`/trip/${trip.id}`) }}>查看行程 <ArrowUpRight size={15} /></button></div>
    </div>
  </article>
}
