'use client'

import { CalendarHeart, Cloud, Eye, LoaderCircle, UsersRound } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTrips } from '@/lib/store'
import { isNameInRemovedList } from '@/lib/shared-trip'
import {
  SharedSyncError,
  fetchSharedTrip,
  getDisplayName,
  joinSharedTrip,
  setDisplayName,
  type SharedRecordResponse,
} from '@/lib/shared-sync'

export default function JoinSharedTripPage({ params }: { params: { token: string } }) {
  const router = useRouter()
  const { trips, importSharedTrip } = useTrips()
  const [record, setRecord] = useState<SharedRecordResponse | null>(null)
  const [name, setName] = useState(() => getDisplayName())
  const [error, setError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [removed, setRemoved] = useState(false)
  const autoJoinAttempted = useRef(false)
  const localTrip = trips.find((trip) => trip.sharedToken === params.token)
  const alreadyJoined = Boolean(localTrip)
  const isOwnerHere = localTrip?.sharedRole === 'owner'

  useEffect(() => {
    let cancelled = false
    fetchSharedTrip(params.token)
      .then((data) => { if (!cancelled) setRecord(data) })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : '找不到這個分享連結。') })
    return () => { cancelled = true }
  }, [params.token])

  const joinWithName = useCallback(async (cleanName: string, current: SharedRecordResponse) => {
    // Removed friends get a clear message instead of a silent rejoin,
    // even on a device that joined before (alreadyJoined shortcut).
    if (!isOwnerHere && isNameInRemovedList(current.removedNames, cleanName)) {
      setRemoved(true)
      setJoining(false)
      return
    }
    setJoining(true)
    setError(null)
    try {
      setDisplayName(cleanName)
      const joined = alreadyJoined ? current : await joinSharedTrip(params.token, cleanName)
      const tripId = importSharedTrip(joined, joined.viewOnly ? 'viewer' : 'editor')
      router.replace(`/trip/${tripId}`)
    } catch (err) {
      if (err instanceof SharedSyncError && err.code === 'removed') {
        setRemoved(true)
      } else {
        setError(err instanceof Error ? err.message : '加入失敗，請稍後再試。')
      }
      setJoining(false)
    }
  }, [alreadyJoined, importSharedTrip, isOwnerHere, params.token, router])

  const join = () => {
    if (!record) return
    void joinWithName(name.trim() || '朋友', record)
  }

  // Remembered friends should not have to type their name (or tap join)
  // every time they open the invite link: if this device already joined
  // the trip, or a display name is saved, go straight to the itinerary.
  // Add ?rename=1 to the link to change the saved name instead.
  useEffect(() => {
    if (!record || autoJoinAttempted.current) return
    const params2 = new URLSearchParams(window.location.search)
    if (params2.has('rename')) return
    const savedName = getDisplayName().trim()
    if (!isOwnerHere && savedName && isNameInRemovedList(record.removedNames, savedName)) {
      setRemoved(true)
      return
    }
    if (!alreadyJoined && !savedName) return
    autoJoinAttempted.current = true
    const timer = window.setTimeout(() => {
      void joinWithName(savedName || name.trim() || '朋友', record)
    }, 350)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record, alreadyJoined, isOwnerHere])

  if (error && !record) {
    return (
      <div className="page-wrap">
        <div className="empty-state">
          <CalendarHeart size={28} />
          <h3>開唔到呢條邀請連結</h3>
          <p>{error}</p>
          <button type="button" className="button primary" onClick={() => router.push('/')}>去我的旅程</button>
        </div>
      </div>
    )
  }

  if (removed) {
    return (
      <div className="page-wrap">
        <div className="empty-state">
          <CalendarHeart size={28} />
          <h3>你已被行程主人移出</h3>
          <p>你已被行程主人移出呢趟行程，唔可以再編輯或者用同一個名重新加入。{localTrip ? '你裝置上嘅本機副本會保留俾你睇。' : ''}</p>
          {localTrip && (
            <button type="button" className="button primary" onClick={() => router.push(`/trip/${localTrip.id}`)}>睇本機副本</button>
          )}
          <button type="button" className="button ghost" onClick={() => router.push('/')}>去我的旅程</button>
        </div>
      </div>
    )
  }

  if (!record || (joining && getDisplayName().trim())) {
    return (
      <div className="page-wrap">
        <div className="empty-state">
          <LoaderCircle size={28} className="route-segment-spinner" />
          <h3>{record ? `以「${getDisplayName().trim()}」身份入緊行程…` : '載入緊朋友嘅行程…'}</h3>
        </div>
      </div>
    )
  }

  const { trip } = record
  const activityCount = trip.dailyItinerary.reduce((sum, day) => sum + day.activities.length, 0)

  return (
    <div className="page-wrap join-wrap">
      <section className="panel join-panel">
        <span className="eyebrow">TRAVEL TOGETHER</span>
        <h1>{trip.title}</h1>
        <p className="join-meta">
          {trip.startDate} 至 {trip.endDate} · {trip.dailyItinerary.length} 天 · {activityCount} 個行程節點
        </p>
        <p>
          <UsersRound size={15} />{' '}
          {trip.members.map((member) => member.name).join('、') || '旅程主人'} 邀請你一齊 plan 呢趟行程。
        </p>
        <p className="muted-small">
          <Cloud size={14} /> 唔使登入，加入後大家改嘅嘢會自動同步。
          {record.viewOnly && <><Eye size={14} /> 呢趟行程目前係唯讀，你可以睇但唔可以改。</>}
        </p>
        <label className="join-name-label">
          你嘅名字（朋友會見到）
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="例如：阿 May"
            maxLength={40}
          />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button type="button" className="button primary join-button" disabled={joining} onClick={join}>
          {joining ? '加入緊…' : alreadyJoined ? '打開行程' : record.viewOnly ? '加入睇行程' : '加入一齊 plan'}
        </button>
      </section>
    </div>
  )
}
