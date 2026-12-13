'use client'

import { Check, Cloud, Copy, Eye, Link2, Lock, RotateCcw, Share2, UserX, UsersRound, X } from 'lucide-react'
import { useState } from 'react'
import { useTrips } from '@/lib/store'
import {
  createSharedTrip,
  getDisplayName,
  inviteUrl,
  removeSharedMember,
  restoreSharedMember,
  setDisplayName,
  setSharedViewOnly,
  stopSharedTrip,
} from '@/lib/shared-sync'
import type { Trip } from '@/lib/types'

/**
 * Cloud sharing panel: invite friends with a link (no login), toggle
 * view-only, stop sharing. Used on the share page and trip page.
 */
export function SharedTripPanel({ trip, compact = false }: { trip: Trip; compact?: boolean }) {
  const { updateTrip, sharedStatus, sharedNotice } = useTrips()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ownerName, setOwnerName] = useState(() => getDisplayName())

  const isShared = Boolean(trip.sharedToken)
  const isOwner = trip.sharedRole === 'owner'
  const isRemoved = Boolean(trip.sharedRemoved) && !isOwner
  const isViewer = isRemoved || trip.sharedRole === 'viewer' || (trip.sharedViewOnly && !isOwner)
  const removedNames = trip.sharedRemovedNames ?? []
  const link = trip.sharedToken ? inviteUrl(trip.sharedToken) : ''
  const status = sharedStatus[trip.id]

  const startSharing = async () => {
    setBusy(true)
    setError(null)
    try {
      const name = ownerName.trim() || '旅程主人'
      setDisplayName(name)
      const record = await createSharedTrip(trip, name)
      updateTrip(trip.id, {
        members: record.trip.members,
        sharedToken: record.token,
        sharedVersion: record.version,
        sharedRole: 'owner',
        sharedViewOnly: record.viewOnly,
        ownerSecret: record.ownerSecret,
        sharedRemoved: false,
        sharedRemovedNames: record.removedNames ?? [],
        shareEnabled: true,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能開始分享，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      // Older mobile browsers / non-secure contexts: textarea fallback.
      const textarea = document.createElement('textarea')
      textarea.value = link
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      if (!ok) {
        setError('未能自動複製，請長按上方連結手動複製。')
        return
      }
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const shareLink = async () => {
    // Native share sheet on phones (WhatsApp etc.); copy as fallback.
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.title, text: `一齊 plan「${trip.title}」`, url: link })
        return
      } catch {
        /* user cancelled or share failed: fall through to copy */
      }
    }
    await copyLink()
  }

  const toggleViewOnly = async () => {
    setBusy(true)
    setError(null)
    try {
      const record = await setSharedViewOnly(trip, !trip.sharedViewOnly)
      updateTrip(trip.id, { sharedViewOnly: record.viewOnly, sharedVersion: record.version, sharedRemovedNames: record.removedNames ?? [] })
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能更改設定。')
    } finally {
      setBusy(false)
    }
  }

  const stopSharing = async () => {
    if (!window.confirm('確定要停止分享？朋友嘅邀請連結會即刻失效，雲端副本會刪除；你裝置上嘅行程會保留。')) return
    setBusy(true)
    setError(null)
    try {
      await stopSharedTrip(trip)
      updateTrip(trip.id, {
        sharedToken: undefined,
        sharedVersion: undefined,
        sharedRole: undefined,
        sharedViewOnly: undefined,
        ownerSecret: undefined,
        sharedRemoved: undefined,
        sharedRemovedNames: undefined,
        shareEnabled: false,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能停止分享。')
    } finally {
      setBusy(false)
    }
  }

  const removeMember = async (name: string) => {
    if (!window.confirm(`確定要移出「${name}」？佢會即刻唔可以再編輯呢趟行程，亦唔可以用同一個名重新加入；之後可以喺下面允許佢返嚟。`)) return
    setBusy(true)
    setError(null)
    try {
      const record = await removeSharedMember(trip, name)
      updateTrip(trip.id, {
        members: record.trip.members,
        sharedVersion: record.version,
        sharedRemovedNames: record.removedNames ?? [],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能移出朋友。')
    } finally {
      setBusy(false)
    }
  }

  const restoreMember = async (name: string) => {
    setBusy(true)
    setError(null)
    try {
      const record = await restoreSharedMember(trip, name)
      updateTrip(trip.id, {
        sharedVersion: record.version,
        sharedRemovedNames: record.removedNames ?? [],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能允許朋友重新加入。')
    } finally {
      setBusy(false)
    }
  }

  if (!isShared) {
    return (
      <section className={`panel shared-panel ${compact ? 'compact' : ''}`}>
        <div className="panel-heading">
          <div>
            <h2><UsersRound size={17} /> 邀請朋友一齊 plan</h2>
            <p>產生一條邀請連結，朋友開連結就可以一齊編輯呢趟行程，唔使登入。大家改嘅嘢會自動同步。</p>
          </div>
        </div>
        <div className="shared-start-row">
          <input
            value={ownerName}
            onChange={(event) => setOwnerName(event.target.value)}
            placeholder="你嘅名字（朋友會見到）"
            maxLength={40}
            aria-label="你嘅名字"
          />
          <button type="button" className="button primary" disabled={busy} onClick={startSharing}>
            <Link2 size={16} />{busy ? '建立緊…' : '建立邀請連結'}
          </button>
        </div>
        <p className="muted-small">行程、預算、購物、檢查清單、預約 PDF 同貼紙都會同步俾朋友，朋友會喺同一頁見到你貼嘅貼紙。</p>
        {error && <div className="form-error" role="alert">{error}</div>}
      </section>
    )
  }

  return (
    <section className={`panel shared-panel ${compact ? 'compact' : ''}`}>
      <div className="panel-heading">
        <div>
          <h2><Cloud size={17} /> {isRemoved ? '已被移出呢趟行程' : `雲端分享中${isViewer ? '（唯讀）' : ''}`}</h2>
          <p>
            {isRemoved
              ? '你已被行程主人移出，唔可以再編輯呢趟行程。本機副本會保留俾你睇，但改動唔會再同步。'
              : isOwner
                ? '朋友開下面條連結就可以一齊編輯，改動會自動同步。撳朋友名旁邊嘅 ✕ 可以移出佢。'
                : isViewer
                  ? '你而家係唯讀模式，可以睇行程但唔可以修改。'
                  : '你同朋友一齊編輯緊呢趟行程，改動會自動同步。'}
          </p>
        </div>
        <span className="status-pill share-on"><span className="status-dot" />{isRemoved ? '已被移出' : status?.message || '已同步'}</span>
      </div>

      {!isRemoved && (
      <div className="share-link-box">
        <Link2 size={17} />
        <span>{link}</span>
        <button type="button" onClick={shareLink} aria-label="分享邀請連結" title="分享邀請連結">
          <Share2 size={16} />
        </button>
        <button type="button" onClick={copyLink} aria-label="複製邀請連結" title="複製邀請連結">
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      )}
      {copied && !isRemoved && <p className="muted-small">已複製，send 俾朋友就得。</p>}

      <div className="shared-members">
        <strong><UsersRound size={14} /> 一齊 plan 嘅朋友</strong>
        <div className="shared-member-chips">
          {trip.members.map((member) => (
            <span key={member.id} className="shared-member-chip">
              {member.name}{member.status === 'owner' ? '（主人）' : ''}
              {isOwner && member.status !== 'owner' && (
                <button
                  type="button"
                  className="shared-member-remove"
                  disabled={busy}
                  onClick={() => removeMember(member.name)}
                  aria-label={`移出${member.name}`}
                  title={`移出${member.name}`}
                >
                  <X size={12} />
                </button>
              )}
            </span>
          ))}
        </div>
      </div>

      {isOwner && removedNames.length > 0 && (
        <div className="shared-members shared-removed-members">
          <strong><UserX size={14} /> 已移出嘅朋友</strong>
          <div className="shared-member-chips">
            {removedNames.map((name) => (
              <span key={name} className="shared-member-chip removed">
                {name}
                <button
                  type="button"
                  className="shared-member-restore"
                  disabled={busy}
                  onClick={() => restoreMember(name)}
                >
                  <RotateCcw size={11} />允許重新加入
                </button>
              </span>
            ))}
          </div>
          <p className="muted-small">已移出嘅朋友用同一個名唔可以再編輯或者重新加入；允許之後，佢再開邀請連結就可以返嚟一齊 plan。</p>
        </div>
      )}

      {isOwner && (
        <div className="shared-owner-actions">
          <button type="button" className="button ghost" disabled={busy} onClick={toggleViewOnly}>
            {trip.sharedViewOnly ? <><Eye size={15} />改返可以編輯</> : <><Lock size={15} />改為唯讀</>}
          </button>
          <button type="button" className="button ghost danger" disabled={busy} onClick={stopSharing}>
            停止分享
          </button>
        </div>
      )}
      {!isRemoved && <p className="muted-small">預約 PDF 同貼紙都會同步俾所有人，朋友喺同一頁會見到你貼嘅貼紙。</p>}
      {sharedNotice && <div className="shared-notice" role="status">{sharedNotice}</div>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </section>
  )
}
