'use client'

import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd'
import { ArrowLeft, CalendarCheck, GripVertical, ImagePlus, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Fragment, useEffect, useState } from 'react'
import { ActivityCard } from '@/components/ActivityCard'
import { RouteSegment } from '@/components/RouteSegment'
import { routeSegmentsForDay } from '@/lib/route-utils'
import { ActivityModal } from '@/components/Modals'
import { SharedTripPanel } from '@/components/SharedTripPanel'
import { StickerHeartButton } from '@/components/StickerHeartButton'
import { WeatherSyncCard } from '@/components/WeatherSyncCard'
import { TripSceneBanner } from '@/components/TripHero'
import { formatDate, WeatherIcon } from '@/components/WeatherIcon'
import { tripDayPageKey } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'
import { Activity } from '@/lib/types'

export default function TripDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const { getTrip, addActivity, updateActivity, deleteActivity, reorderActivities, updateSettings, setCurrentTripDay, setSelectedStickerId } = useTrips()
  const trip = getTrip(params.id)
  const [selectedDay, setSelectedDay] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null)

  useEffect(() => {
    // ?day=2 opens straight on Day 2 (e.g. returning from the sticker
    // studio); no parameter means Day 1, as before.
    const dayParam = Number(new URLSearchParams(window.location.search).get('day'))
    setSelectedDay(Number.isFinite(dayParam) && dayParam >= 1 ? Math.round(dayParam) : 1)
    setEditingActivity(null)
    setModalOpen(false)
  }, [params.id])

  // Tell the sticker overlay/drawer which day is on screen, so each
  // day shows only its own stickers.
  useEffect(() => {
    setCurrentTripDay({ tripId: params.id, day: selectedDay })
    // Remember the last day viewed so the home shortcut (and the
    // installed app) returns straight to it.
    try {
      window.localStorage.setItem(`cathy-world-last-day-${params.id}`, String(selectedDay))
    } catch {
      /* ignore */
    }
  }, [params.id, selectedDay, setCurrentTripDay])

  // Clamp to a real day once the itinerary is known (bad ?day= value).
  const itineraryDays = trip?.dailyItinerary.map((item) => item.day).join(',') || ''
  useEffect(() => {
    if (!trip || !trip.dailyItinerary.length) return
    if (!trip.dailyItinerary.some((item) => item.day === selectedDay)) {
      setSelectedDay(trip.dailyItinerary[0].day)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itineraryDays, selectedDay])

  const selectDay = (day: number) => {
    setSelectedDay(day)
    setSelectedStickerId(null)
    const url = new URL(window.location.href)
    url.searchParams.set('day', String(day))
    window.history.replaceState(null, '', url)
  }

  if (!trip) return <div className="page-wrap"><button className="back-link" onClick={() => router.push('/')}><ArrowLeft size={15} />回到我的旅程</button><div className="empty-state"><h3>找不到這趟旅程</h3><p>它可能已經被移除，或是還沒有同步完成。</p></div></div>
  const plan = trip.dailyItinerary.find((item) => item.day === selectedDay) || trip.dailyItinerary[0]
  if (!plan) return <div className="page-wrap"><button className="back-link" onClick={() => router.push('/')}><ArrowLeft size={15} />回到我的旅程</button><div className="empty-state"><h3>這趟旅程還沒有日期</h3><p>請先補上旅程日期，再開始安排每日行程。</p></div></div>

  const isViewer = trip.sharedRole === 'viewer' || Boolean(trip.sharedViewOnly && trip.sharedRole !== 'owner')
  const routeSegments = routeSegmentsForDay(plan.activities)
  const dayReservations = trip.reservations.filter((item) => item.date === plan.date)
  const defaultCity = trip.dailyItinerary.find((item) => item.weather.location)?.weather.location || ''
  const handleDragEnd = (result: DropResult) => { if (!result.destination || result.destination.index === result.source.index) return; reorderActivities(trip.id, plan.day, result.source.index, result.destination.index) }
  const saveActivity = (activity: Omit<Activity, 'id'>) => { if (editingActivity) updateActivity(trip.id, plan.day, editingActivity.id, activity); else addActivity(trip.id, plan.day, activity); setEditingActivity(null) }
  const openShare = () => { updateSettings({ activeTripId: trip.id }); router.push('/share') }
  const openReservations = () => { updateSettings({ activeTripId: trip.id }); router.push('/reservations') }

  return (
    <div className="page-wrap">
      <div className="detail-top"><button className="back-link" onClick={() => router.push('/')}><ArrowLeft size={15} />我的旅程</button><span className="detail-divider">/</span><span className="muted-small">{trip.title}</span></div>
      <div className="detail-heading">
        <div><span className="eyebrow">DAILY ITINERARY</span><h1>行程規劃</h1><p>把每一天排成你喜歡的節奏，留下剛剛好的空白。</p></div>
        <div className="header-actions">
          <StickerHeartButton inline />
          <button className="button ghost" onClick={() => router.push(`/trip/${trip.id}/studio?page=${encodeURIComponent(tripDayPageKey(trip.id, plan.day))}`)}><ImagePlus size={15} />貼紙工作室</button>
          <button className="button ghost" onClick={openShare}><Link2 size={15} />分享</button>
          <div className="day-count"><strong>{trip.dailyItinerary.length}</strong><span>天旅程</span></div>
        </div>
      </div>

      <TripSceneBanner trip={trip} />
      <WeatherSyncCard tripId={trip.id} defaultCity={defaultCity} />
      <SharedTripPanel trip={trip} compact />
      {isViewer && <div className="shared-notice" role="status">{trip.sharedRemoved ? '你已被行程主人移出呢趟行程，唔可以再編輯；本機副本會保留俾你睇。' : '唯讀模式：你可以睇呢趟行程，但唔可以修改。想一齊 plan 就叫旅程主人改返可以編輯。'}</div>}

      <div className="planner-layout">
        <aside className="day-panel">
          <div className="day-panel-title">SELECT A DAY</div>
          {trip.dailyItinerary.map((item) => (
            <button key={item.day} className={`day-button ${plan.day === item.day ? 'active' : ''}`} onClick={() => selectDay(item.day)}>
              <span className="day-number">{String(item.day).padStart(2, '0')}</span>
              <span><b>Day {item.day}</b><small>{formatDate(item.date)}</small></span>
              <span className="day-weather"><WeatherIcon kind={item.weather.kind} size={14} />{item.weather.high}°</span>
            </button>
          ))}
        </aside>
        <section>
          {dayReservations.length > 0 && (
            <div className="timeline-reservations">
              <div className="timeline-reservations-title"><span><CalendarCheck size={15} />當日預約</span><button onClick={openReservations}>管理預約</button></div>
              {dayReservations.map((reservation) => <div className="timeline-reservation" key={reservation.id}><strong>{reservation.type}</strong><span>{reservation.note || '已保存相關預約'}</span></div>)}
            </div>
          )}
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId={`day-${plan.day}`}>
              {(provided) => (
                <div className="timeline" ref={provided.innerRef} {...provided.droppableProps}>
                  {plan.activities.length ? plan.activities.map((activity, index) => (
                    <Fragment key={activity.id}>
                    {routeSegments[index] && (
                      <RouteSegment from={routeSegments[index]!.from} to={routeSegments[index]!.to} city={plan.weather.location || defaultCity} />
                    )}
                    <Draggable draggableId={activity.id} index={index} isDragDisabled={isViewer}>
                      {(dragProvided, snapshot) => (
                        <div className="timeline-item" ref={dragProvided.innerRef} {...dragProvided.draggableProps}>
                          <div className="timeline-time">{activity.time}</div>
                          <div className="timeline-node" />
                          <div className={`activity-card ${snapshot.isDragging ? 'dragging' : ''}`}>
                            <ActivityCard
                              activity={activity}
                              previousLocation={index > 0 ? plan.activities[index - 1].location : null}
                              actions={isViewer ? undefined : (
                                <div className="activity-actions">
                                  <span className="drag-handle" {...dragProvided.dragHandleProps} aria-label="拖曳排序"><GripVertical size={16} /></span>
                                  <button className="mini-action" aria-label={`編輯${activity.location}`} onClick={() => { setEditingActivity(activity); setModalOpen(true) }}><Pencil size={14} /></button>
                                  <button className="mini-action" aria-label={`刪除${activity.location}`} onClick={() => { if (window.confirm(`確定要刪除「${activity.location}」嗎？`)) deleteActivity(trip.id, plan.day, activity.id) }}><Trash2 size={14} /></button>
                                </div>
                              )}
                            />
                          </div>
                        </div>
                      )}
                    </Draggable>
                    </Fragment>
                  )) : <div className="empty-state"><h3>這天還沒有安排</h3><p>先放進一個想去的地方，讓路線開始長出來。</p></div>}
                  {provided.placeholder}
                  {!isViewer && <div className="add-activity-row"><span className="add-activity-line" /><button className="add-link" onClick={() => { setEditingActivity(null); setModalOpen(true) }}><Plus size={15} />新增活動</button><span className="add-activity-line" /></div>}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        </section>
      </div>
      <ActivityModal open={modalOpen} onClose={() => { setModalOpen(false); setEditingActivity(null) }} onSave={saveActivity} activity={editingActivity} />
    </div>
  )
}
