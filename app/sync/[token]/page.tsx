'use client'

import { MonitorSmartphone } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { formatSyncCode } from '@/lib/device-sync'
import { useTrips } from '@/lib/store'

/**
 * Device-sync link landing: /sync/<token>#<secret>. The secret rides in
 * the fragment so it never reaches server logs. Opening the link on the
 * owner's other device merges both sides' trips and turns on automatic
 * sync, then goes home.
 */
export default function SyncLinkPage({ params }: { params: { token: string } }) {
  const { deviceSync } = useTrips()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    const secret = window.location.hash.replace(/^#/, '')
    if (!secret) {
      setError('呢條同步連結唔完整，請喺已連結嘅裝置重新複製完整連結。')
      return
    }
    deviceSync
      .linkDevice(formatSyncCode(params.token, secret))
      .then(() => {
        setDone(true)
        window.setTimeout(() => router.push('/'), 900)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : '連結失敗，請稍後再試。')
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="page-wrap">
      <section className="panel device-sync-landing">
        <MonitorSmartphone size={28} />
        <h1>{done ? '連結成功！' : error ? '連結唔到' : '連結緊呢部機…'}</h1>
        <p>
          {done
            ? '行程已經合併，之後手機同電腦會自動同步。返緊首頁…'
            : error
              ? error
              : '合併緊兩邊嘅行程，唔會洗走任何一邊，稍等一下。'}
        </p>
        {error && (
          <p>
            <Link href="/share">去「分享與角色」頁手動貼上同步碼</Link>
          </p>
        )}
      </section>
    </div>
  )
}
