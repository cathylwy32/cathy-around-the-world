'use client'

import { Check, Cloud, Copy, Link2, MonitorSmartphone, RefreshCw, Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTrips } from '@/lib/store'

/**
 * Personal device sync panel: turn it on here, then open the sync link
 * (or paste the sync code) on the other device. After that every trip
 * — itinerary, budget, checklist, shopping, reservations, stickers —
 * syncs automatically between phone and computer.
 */
export function DeviceSyncPanel() {
  const { deviceSync } = useTrips()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState<'link' | 'code' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [codeInput, setCodeInput] = useState('')

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : '裝置同步失敗，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  const copyText = async (text: string, which: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      if (!ok) {
        setError('未能自動複製，請長按上方文字手動複製。')
        return
      }
    }
    setCopied(which)
    window.setTimeout(() => setCopied(null), 1800)
  }

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Cathy 漫遊世界・裝置同步', url: deviceSync.link })
        return
      } catch {
        /* cancelled: fall through to copy */
      }
    }
    await copyText(deviceSync.link, 'link')
  }

  const statusLabel =
    deviceSync.status === 'syncing'
      ? '同步中…'
      : deviceSync.status === 'revoked'
        ? '同步碼已更換，要重新連結'
        : deviceSync.status === 'error'
          ? '同步失敗，稍後自動再試'
          : deviceSync.lastSyncedAt
            ? `已同步 · ${new Date(deviceSync.lastSyncedAt).toLocaleString('zh-Hant-HK', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
            : '已同步'

  if (!deviceSync.enabled) {
    return (
      <section className="panel shared-panel device-sync-panel">
        <div className="panel-heading">
          <div>
            <h2><MonitorSmartphone size={17} /> 手機電腦自動同步</h2>
            <p>
              開啟之後，全部行程（行程、預算、清單、購物、預約 PDF、貼紙）會自動喺你嘅手機同電腦之間同步，
              電腦 plan 嘅名古屋行程手機即刻睇到。
            </p>
          </div>
        </div>
        <div className="device-sync-actions">
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={() => run(deviceSync.enable)}
          >
            <Cloud size={16} />{busy ? '開啟緊…' : '開啟裝置同步'}
          </button>
        </div>
        <p className="muted-small">
          已經喺另一部機開啟咗？貼上嗰邊嘅同步連結或者同步碼，連結呢部機：手機主畫面 app 同瀏覽器係分開儲存，要喺主畫面 app 入面貼上一次，先會同步。
        </p>
        <div className="shared-start-row">
          <input
            value={codeInput}
            onChange={(event) => setCodeInput(event.target.value)}
            placeholder="貼上同步連結或者同步碼"
            aria-label="同步連結或者同步碼"
          />
          <button
            type="button"
            className="button ghost"
            disabled={busy || !codeInput.trim()}
            onClick={() => run(async () => {
              await deviceSync.linkDevice(codeInput)
              setCodeInput('')
            })}
          >
            <Link2 size={16} />連結呢部機
          </button>
        </div>
        <p className="muted-small">
          連結嗰陣兩邊嘅行程會合併，唔會洗走任何一邊。同步連結同同步碼等於鎖匙，
          唔好 send 俾其他人。
        </p>
        {deviceSync.notice && <div className="shared-notice" role="status">{deviceSync.notice}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
      </section>
    )
  }

  return (
    <section className="panel shared-panel device-sync-panel">
      <div className="panel-heading">
        <div>
          <h2><MonitorSmartphone size={17} /> 手機電腦自動同步中</h2>
          <p>
            呢部機已經連結。喺另一部機（手機或者電腦）開下面條同步連結，或者貼上同步碼，
            之後兩邊改任何嘢都會自動同步。
          </p>
        </div>
        <span className="status-pill share-on"><span className="status-dot" />{statusLabel}</span>
      </div>

      <div className="share-link-box">
        <Link2 size={17} />
        <span>{deviceSync.link}</span>
        <button type="button" onClick={shareLink} aria-label="分享同步連結" title="分享同步連結">
          <Share2 size={16} />
        </button>
        <button type="button" onClick={() => copyText(deviceSync.link, 'link')} aria-label="複製同步連結" title="複製同步連結">
          {copied === 'link' ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <div className="share-link-box device-sync-code">
        <span>{deviceSync.code}</span>
        <button type="button" onClick={() => copyText(deviceSync.code, 'code')} aria-label="複製同步碼" title="複製同步碼">
          {copied === 'code' ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      {copied && <p className="muted-small">已複製，喺另一部機貼上就連結到。</p>}
      <p className="muted-small">
        同步連結同同步碼等於鎖匙，任何人有咗都可以睇同改你全部行程，請只用喺自己嘅裝置，唔好 send 俾其他人。
      </p>

      <div className="shared-owner-actions">
        <button type="button" className="button ghost" disabled={busy} onClick={() => run(deviceSync.syncNow)}>
          <RefreshCw size={15} />立即同步
        </button>
        <button
          type="button"
          className="button ghost"
          disabled={busy}
          onClick={() => {
            if (window.confirm('重新產生同步碼？舊連結同舊碼即刻失效，另一部機要用新碼重新連結。')) {
              void run(deviceSync.rotate)
            }
          }}
        >
          重新產生同步碼
        </button>
        <button
          type="button"
          className="button ghost"
          disabled={busy}
          onClick={() => {
            if (window.confirm('呢部機取消連結？雲端副本同另一部機不受影響，呢部機之後唔會再自動同步。')) {
              deviceSync.disconnect()
            }
          }}
        >
          呢部機取消連結
        </button>
        <button
          type="button"
          className="button ghost danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm('停止裝置同步？雲端副本會刪除，所有裝置即刻唔再同步；行程會保留喺各部機。')) {
              void run(deviceSync.stop)
            }
          }}
        >
          停止裝置同步
        </button>
      </div>
      {deviceSync.notice && <div className="shared-notice" role="status">{deviceSync.notice}</div>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </section>
  )
}
