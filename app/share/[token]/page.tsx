'use client'

import { ArrowLeft, Check, Link2, ShieldCheck, UsersRound } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Fragment } from 'react'
import { ActivityCard } from '@/components/ActivityCard'
import { RouteSegment } from '@/components/RouteSegment'
import { routeSegmentsForDay } from '@/lib/route-utils'
import { formatDate } from '@/components/WeatherIcon'
import { useTrips } from '@/lib/store'

export default function SharedTripPage({ params }: { params: { token: string } }) {
  const router = useRouter()
  const { trips } = useTrips()
  const trip = trips.find((item) => item.shareToken === params.token)
  if (!trip) return <div className="page-wrap"><div className="empty-state"><Link2 size={27} /><h3>邀請連結無效</h3><p>這條連結不存在，或是已停止分享。</p><button className="button primary" onClick={() => router.push('/')}>回到首頁</button></div></div>
  if (!trip.shareEnabled) return <div className="page-wrap"><div className="empty-state"><ShieldCheck size={27} /><h3>這趟旅程目前沒有開放分享</h3><p>請聯絡旅程策劃人重新開啟分享。</p><button className="button primary" onClick={() => router.push('/')}>回到首頁</button></div></div>

  return (
    <div className="page-wrap shared-page">
      <button className="back-link" onClick={() => router.push('/')}><ArrowLeft size={15} />Cathy 漫遊世界</button>
      <section className="shared-hero">
        <span className="eyebrow">YOU ARE INVITED</span>
        <h1>{trip.title}</h1>
        <p>這是一個旅行計劃邀請，你可以先查看已分享的內容。交通活動可直接開啟 Google Maps 路線。</p>
        <div className="shared-members"><UsersRound size={16} />{trip.members.length} 位旅伴已加入</div>
      </section>
      <div className="shared-summary">
        <div><strong>{trip.dailyItinerary.length}</strong><span>天行程</span></div>
        <div><strong>{trip.reservations.length}</strong><span>項預約</span></div>
        <div><strong>{trip.shopping.length}</strong><span>件購物</span></div>
      </div>

      <section className="shared-itinerary" aria-label="分享行程">
        {trip.dailyItinerary.map((plan) => {
          const routeSegments = routeSegmentsForDay(plan.activities)
          return (
          <div className="shared-day" key={plan.day}>
            <h2>Day {plan.day} · {formatDate(plan.date, true)}</h2>
            {plan.activities.length ? (
              <div className="timeline">
                {plan.activities.map((activity, index) => (
                  <Fragment key={activity.id}>
                  {routeSegments[index] && (
                    <RouteSegment from={routeSegments[index]!.from} to={routeSegments[index]!.to} city={plan.weather.location} />
                  )}
                  <div className="timeline-item">
                    <div className="timeline-time">{activity.time}</div>
                    <div className="timeline-node" />
                    <div className="activity-card">
                      <ActivityCard activity={activity} previousLocation={index > 0 ? plan.activities[index - 1].location : null} />
                    </div>
                  </div>
                  </Fragment>
                ))}
              </div>
            ) : (
              <p className="muted-small">這天還沒有安排。</p>
            )}
          </div>
          )
        })}
      </section>

      <div className="toolbox-note"><Check size={15} /><span>目前是本機示範分享頁。要跨裝置加入並依角色限制資料，需啟用登入與伺服器權限檢查。</span></div>
    </div>
  )
}
