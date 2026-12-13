'use client'

import { UserRound, UsersRound } from 'lucide-react'
import { SharedTripPanel } from '@/components/SharedTripPanel'
import { DeviceSyncPanel } from '@/components/DeviceSyncPanel'
import { TripPicker } from '@/components/TripPicker'
import { useTrips } from '@/lib/store'

export default function SharePage() {
  const { trips, settings } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立旅程</h3></div></div>

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div>
          <span className="eyebrow">TRAVEL TOGETHER</span>
          <h1>分享與一齊 plan</h1>
          <p>俾一條邀請連結朋友，唔使登入就可以一齊編輯同一趟行程，改動自動同步。</p>
        </div>
        <div className="header-actions">
          <TripPicker label="旅程" />
          <span className={`status-pill ${trip.sharedToken ? 'share-on' : ''}`}>
            <span className="status-dot" />{trip.sharedToken ? '雲端分享中' : '尚未分享'}
          </span>
        </div>
      </header>
      <DeviceSyncPanel />
      <div className="share-grid">
        <SharedTripPanel trip={trip} />
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>旅伴名單</h2>
              <p>用邀請連結加入嘅朋友會出現喺呢度。</p>
            </div>
            <UsersRound size={18} />
          </div>
          <div className="member-list">
            {trip.members.map((member) => (
              <div className="member-row" key={member.id}>
                <span className="member-avatar"><UserRound size={16} /></span>
                <div>
                  <strong>{member.name}</strong>
                  <small>
                    {member.status === 'owner'
                      ? '旅程主人'
                      : member.joinedAt
                        ? `已加入 · ${new Date(member.joinedAt).toLocaleDateString('zh-Hant')}`
                        : '已邀請'}
                  </small>
                </div>
                <span className={`role-badge ${member.status === 'owner' ? 'owner' : ''}`}>
                  {member.status === 'owner' ? '擁有者' : trip.sharedViewOnly ? '唯讀' : '可編輯'}
                </span>
              </div>
            ))}
          </div>
          <p className="muted-small">
            任何人有邀請連結都可以加入編輯，請只 send 俾信任嘅朋友。主人可以隨時改為唯讀或者停止分享。
          </p>
        </section>
      </div>
    </div>
  )
}
