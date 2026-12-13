'use client'

import { ArrowRight, CalendarHeart, Download, Share, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTrips } from '@/lib/store'

/** Register the conservative service worker (production only). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* install prompt still works without it on most browsers */
    })
  }, [])
  return null
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'cathy-world-install-dismissed'

/**
 * "加到手機主畫面" card, phones only (CSS hides it on desktop):
 * Android gets a one-tap install button when the browser offers it,
 * iOS gets the Share -> Add to Home Screen steps. Hidden once the
 * app is installed (standalone) or the user dismisses it.
 */
export function InstallAppCard() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [visible, setVisible] = useState(false)
  const [isIos, setIsIos] = useState(false)

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    if (standalone) return
    try {
      if (window.localStorage.getItem(DISMISS_KEY)) return
    } catch {
      /* ignore */
    }
    setIsIos(/iphone|ipad|ipod/i.test(window.navigator.userAgent))
    setVisible(true)
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPromptEvent(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (!visible) return null

  const dismiss = () => {
    setVisible(false)
    try {
      window.localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* ignore */
    }
  }
  const install = async () => {
    if (!promptEvent) return
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice.catch(() => null)
    if (choice?.outcome === 'accepted') setVisible(false)
    setPromptEvent(null)
  }

  return (
    <section className="install-app-card" aria-label="加到手機主畫面">
      <div className="install-app-copy">
        <strong><Download size={15} />加到手機主畫面</strong>
        {promptEvent ? (
          <p>安裝之後喺主畫面一撳就入到你嘅行程，唔使再搵連結。</p>
        ) : isIos ? (
          <p>撳瀏覽器下面嘅<Share size={12} className="install-share-icon" />分享掣，再揀「加到主畫面」，之後一撳圖示就入到行程。</p>
        ) : (
          <p>喺瀏覽器選單揀「安裝應用程式」或者「加到主畫面」，之後一撳圖示就入到行程。</p>
        )}
      </div>
      {promptEvent && (
        <button type="button" className="button primary install-app-button" onClick={install}>
          安裝
        </button>
      )}
      <button type="button" className="mini-action install-app-dismiss" onClick={dismiss} aria-label="唔使啦" title="唔使啦">
        <X size={15} />
      </button>
    </section>
  )
}

/**
 * One-tap shortcut back into the trip being planned: the active trip,
 * on the last day viewed. This is the first thing on the home page so
 * opening the app on a phone lands one tap from editing.
 */
export function ContinueTripShortcut() {
  const router = useRouter()
  const { trips, settings, currentTripDay } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const [lastDay, setLastDay] = useState<number | null>(null)

  useEffect(() => {
    if (!trip) return
    try {
      const saved = Number(window.localStorage.getItem(`cathy-world-last-day-${trip.id}`))
      setLastDay(Number.isFinite(saved) && saved >= 1 ? Math.round(saved) : null)
    } catch {
      setLastDay(null)
    }
  }, [trip?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!trip) return null
  const dayCount = Math.max(1, trip.dailyItinerary.length)
  const remembered = currentTripDay && currentTripDay.tripId === trip.id ? currentTripDay.day : lastDay
  const day = Math.min(dayCount, Math.max(1, remembered || 1))
  const plan = trip.dailyItinerary.find((item) => item.day === day)
  const firstActivity = plan?.activities[0]

  return (
    <button
      type="button"
      className="continue-trip-card"
      onClick={() => router.push(`/trip/${trip.id}?day=${day}`)}
      aria-label={`繼續你嘅行程：${trip.title} Day ${day}`}
    >
      <span className="continue-trip-icon"><CalendarHeart size={22} /></span>
      <span className="continue-trip-copy">
        <small>繼續你嘅行程</small>
        <strong>{trip.title} · Day {day}</strong>
        <span>
          {plan ? `${plan.date}${firstActivity ? ` · ${firstActivity.time} ${firstActivity.location}` : ' · 撳入去繼續 plan'}` : '撳入去繼續 plan'}
        </span>
      </span>
      <ArrowRight size={20} className="continue-trip-arrow" />
    </button>
  )
}
