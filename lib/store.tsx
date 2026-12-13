'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { initialTrips } from './data'
import { defaultSettings } from './settings'
import { MAX_INLINE_STICKER_SRC, isNameInRemovedList, mergeRemoteTrip, sharedTripFingerprint } from './shared-trip'
import { SharedSyncError, dataUrlToBlob, deleteSharedFile, fetchSharedTrip, getDisplayName, pushSharedTrip, uploadSharedPdf, uploadSharedStickerImage, type SharedRecordResponse } from './shared-sync'
import { stickerPageKeyMatches, tripDayPageKey } from './sticker-utils'
import { useDeviceSync, type DeviceSyncUi } from './use-device-sync'
import { deleteDeviceFile, loadDeviceMeta } from './device-sync-client'
import type { DeviceSyncPayload } from './device-sync'
import { Activity, ChecklistItem, DailyPlan, Reservation, ShoppingItem, Sticker, Trip, TripMember, UserSettings } from './types'

const STORAGE_KEY = 'japantrip-trips-v1'
const SETTINGS_KEY = 'japantrip-settings-v1'

const formatLocalDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const makeDays = (startDate: string, endDate: string): DailyPlan[] => {
  const start = new Date(`${startDate}T12:00:00`), end = new Date(`${endDate}T12:00:00`), days: DailyPlan[] = []
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return days
  for (let cursor = new Date(start), day = 1; cursor <= end; cursor.setDate(cursor.getDate() + 1), day += 1) days.push({ day, date: formatLocalDate(cursor), weather: { kind: 'cloudy', label: '多雲', low: 12, high: 19, location: '' }, activities: [] })
  return days
}

const withDefaults = (trip: Partial<Trip> & Pick<Trip, 'id' | 'title' | 'startDate' | 'endDate' | 'status' | 'coverImage' | 'dailyItinerary' | 'budget' | 'checklist'>): Trip => ({
  ...trip,
  dailyItinerary: (trip.dailyItinerary?.length ? trip.dailyItinerary : makeDays(trip.startDate, trip.endDate)).map((plan, index) => ({
    day: plan.day || index + 1,
    date: plan.date || trip.startDate,
    weather: plan.weather || { kind: 'cloudy' as const, label: '多雲', low: 12, high: 19, location: '' },
    activities: Array.isArray(plan.activities) ? plan.activities : [],
  })),
  budget: { total: typeof trip.budget?.total === 'number' && Number.isFinite(trip.budget.total) ? trip.budget.total : 200000 },
  checklist: Array.isArray(trip.checklist) ? trip.checklist : [],
  stickers: (Array.isArray(trip.stickers) ? trip.stickers : []).map((sticker) => ({
    ...sticker,
    // Preserve document coordinates; anything else is legacy viewport
    // data, migrated once by the overlay where the page width is known.
    coordinateSpace: sticker.coordinateSpace === 'document' && typeof sticker.xRatio === 'number' ? ('document' as const) : ('viewport' as const),
    kind: sticker.kind || 'placed',
    pageKey: sticker.pageKey || tripDayPageKey(trip.id, 1),
    locked: Boolean(sticker.locked),
  })),
  reservations: Array.isArray(trip.reservations) ? trip.reservations : [],
  shopping: Array.isArray(trip.shopping) ? trip.shopping : [],
  members: Array.isArray(trip.members) && trip.members.length ? trip.members : [{ id: 'owner', name: '我', email: 'local@example.com', role: 'planner' as const, status: 'owner' as const }],
  shareEnabled: Boolean(trip.shareEnabled),
  shareToken: trip.shareToken || `share-${trip.id}`,
  countdown: trip.countdown || null,
})

const makeUniqueId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

type TripContextValue = {
  trips: Trip[]; settings: UserSettings; updateSettings: (patch: Partial<UserSettings>) => void; resetSettings: () => void
  stickerEditOpen: boolean; setStickerEditOpen: (open: boolean) => void
  selectedStickerId: string | null; setSelectedStickerId: (id: string | null) => void
  studioTargetPage: string | null; setStudioTargetPage: (page: string | null) => void
  currentTripDay: { tripId: string; day: number } | null; setCurrentTripDay: (value: { tripId: string; day: number } | null) => void
  storageWarning: string | null
  sharedStatus: Record<string, { state: 'synced' | 'syncing' | 'error' | 'readonly'; message: string }>
  deviceSync: DeviceSyncUi
  sharedNotice: string | null
  importSharedTrip: (record: SharedRecordResponse, role: 'editor' | 'viewer') => string
  addTrip: (input: Pick<Trip, 'title' | 'startDate' | 'endDate' | 'coverImage'>) => Trip; updateTrip: (id: string, patch: Partial<Trip>) => void; deleteTrip: (id: string) => void; getTrip: (id: string) => Trip | undefined
  addActivity: (tripId: string, day: number, activity: Omit<Activity, 'id'>) => void; updateActivity: (tripId: string, day: number, activityId: string, patch: Partial<Activity>) => void; deleteActivity: (tripId: string, day: number, activityId: string) => void; reorderActivities: (tripId: string, day: number, sourceIndex: number, destinationIndex: number) => void
  toggleChecklist: (tripId: string, itemId: string) => void; addChecklist: (tripId: string, item: string) => void; deleteChecklist: (tripId: string, itemId: string) => void
  addSticker: (tripId: string, sticker: Omit<Sticker, 'id'>) => string; updateSticker: (tripId: string, stickerId: string, patch: Partial<Sticker>) => void; deleteSticker: (tripId: string, stickerId: string) => void; setStickersLockedForPage: (tripId: string, pageKey: string, locked: boolean) => void
  addReservation: (tripId: string, reservation: Omit<Reservation, 'id' | 'createdAt'>) => void; updateReservation: (tripId: string, id: string, patch: Partial<Reservation>) => void; deleteReservation: (tripId: string, id: string) => void
  addShopping: (tripId: string, item: Omit<ShoppingItem, 'id'>) => void; updateShopping: (tripId: string, id: string, patch: Partial<ShoppingItem>) => void; deleteShopping: (tripId: string, id: string) => void
  addMember: (tripId: string, member: Omit<TripMember, 'id'>) => void; updateMember: (tripId: string, id: string, patch: Partial<TripMember>) => void; removeMember: (tripId: string, id: string) => void
}

const TripContext = createContext<TripContextValue | null>(null)
const seedTrips = initialTrips as unknown as Trip[]

export function TripProvider({ children }: { children: ReactNode }) {
  const [trips, setTrips] = useState<Trip[]>(() => seedTrips.map(withDefaults))
  const [settings, setSettings] = useState<UserSettings>(defaultSettings)
  const [hydrated, setHydrated] = useState(false)
  const [stickerEditOpen, setStickerEditOpen] = useState(false)
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null)
  const [studioTargetPage, setStudioTargetPage] = useState<string | null>(null)
  const [currentTripDay, setCurrentTripDay] = useState<{ tripId: string; day: number } | null>(null)
  const [storageWarning, setStorageWarning] = useState<string | null>(null)
  useEffect(() => {
    try { const savedTrips = window.localStorage.getItem(STORAGE_KEY); if (savedTrips) { const parsed = JSON.parse(savedTrips); if (Array.isArray(parsed)) setTrips(parsed.filter((trip) => trip && typeof trip === 'object' && trip.id && trip.title).map(withDefaults)) } const savedSettings = window.localStorage.getItem(SETTINGS_KEY); if (savedSettings) setSettings({ ...defaultSettings, ...JSON.parse(savedSettings) }) } catch { /* keep defaults */ }
    setHydrated(true)
  }, [])
  // Persist debounced: trips change on every sticker drag frame and
  // sync poll, and stringifying everything (incl. photo-sticker data
  // URLs) each time was a main source of phone jank. Flush on hide so
  // nothing is lost when the tab closes.
  const persistRef = useRef<{ trips: Trip[]; settings: UserSettings } | null>(null)
  useEffect(() => {
    if (!hydrated) return
    persistRef.current = { trips, settings }
    const flush = () => {
      const pending = persistRef.current
      if (!pending) return
      persistRef.current = null
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pending.trips))
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(pending.settings))
        setStorageWarning(null)
      } catch {
        setStorageWarning('瀏覽器儲存空間不足，請刪除部分舊貼紙素材或改用較小圖片。')
      }
    }
    const timer = window.setTimeout(flush, 400)
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
    }
  }, [trips, settings, hydrated])

  // ---- Personal device sync (phone <-> computer) --------------------
  const applyDevicePayload = (payload: DeviceSyncPayload, options: { setActive: boolean }) => {
    setTrips((current) =>
      payload.trips.map((remote) => {
        const local = current.find((trip) => trip.id === remote.id)
        if (!local) return withDefaults({ ...remote })
        const merged = mergeRemoteTrip(local, remote)
        // Adopt the friend-share link from the other device when this
        // device does not have it yet (as editor; owner secret never syncs).
        if (!merged.sharedToken && remote.sharedToken) {
          merged.sharedToken = remote.sharedToken
          merged.sharedRole = remote.sharedRole
          merged.sharedViewOnly = remote.sharedViewOnly
          merged.sharedVersion = undefined
        }
        return merged
      }),
    )
    if (options.setActive && payload.trips.some((trip) => trip.id === payload.activeTripId)) {
      setSettings((current) => ({ ...current, activeTripId: payload.activeTripId }))
    }
  }
  const deviceSync = useDeviceSync({
    hydrated,
    trips,
    activeTripId: settings.activeTripId,
    applyRemoteTrips: applyDevicePayload,
    patchTrip: (tripId, fn) =>
      setTrips((current) => current.map((trip) => (trip.id === tripId ? fn(trip) : trip))),
  })

  const [sharedStatus, setSharedStatus] = useState<TripContextValue['sharedStatus']>({})
  const [sharedNotice, setSharedNotice] = useState<string | null>(null)
  const tripsRef = useRef<Trip[]>(trips)
  tripsRef.current = trips
  const baselineRef = useRef(new Map<string, string>())
  const pushingRef = useRef(new Set<string>())
  const pushTimersRef = useRef(new Map<string, number>())
  const migratingPdfsRef = useRef(new Set<string>())
  const pdfMigrationFailuresRef = useRef(new Map<string, { attempts: number; nextRetryAt: number }>())
  const migratingStickersRef = useRef(new Set<string>())
  const stickerMigrationFailuresRef = useRef(new Map<string, { attempts: number; nextRetryAt: number }>())
  // token + image-content hash -> cloud fileId, so identical sticker
  // images (library copy + placed copies) upload only once.
  const uploadedStickerImagesRef = useRef(new Map<string, string>())

  useEffect(() => {
    if (!sharedNotice) return
    const timer = window.setTimeout(() => setSharedNotice(null), 7000)
    return () => window.clearTimeout(timer)
  }, [sharedNotice])

  // ---- Cloud sharing sync engine -------------------------------------
  // Local edits debounce-push; a 5s poll pulls friends' changes.
  // Conflicts (409) apply the latest cloud version with a visible notice
  // instead of silently overwriting either side.
  useEffect(() => {
    if (!hydrated) return

    const setStatus = (tripId: string, state: 'synced' | 'syncing' | 'error' | 'readonly', message: string) =>
      setSharedStatus((current) => ({ ...current, [tripId]: { state, message } }))

    const applyRemote = (local: Trip, record: SharedRecordResponse, notice?: string) => {
      const merged = mergeRemoteTrip(local, record.trip)
      merged.sharedVersion = record.version
      merged.sharedViewOnly = record.viewOnly
      merged.sharedRemovedNames = record.removedNames ?? []
      // Removed by the owner? Identity is the display name. The local
      // copy stays for viewing, but editing/pushing stops immediately.
      // After a restore the name leaves the blocked list, yet editing
      // only resumes once the friend rejoins via the invite link (so
      // they are back in members), not silently mid-session.
      const myName = getDisplayName()
      const blockedNow = local.sharedRole !== 'owner' && isNameInRemovedList(record.removedNames, myName)
      const backInMembers = record.trip.members.some(
        (member) => member.name.trim().toLowerCase() === myName.trim().toLowerCase(),
      )
      const wasRemoved = Boolean(local.sharedRemoved)
      const removed = blockedNow || (wasRemoved && !backInMembers)
      merged.sharedRemoved = removed
      merged.sharedRole = local.sharedRole === 'owner'
        ? 'owner'
        : removed || record.viewOnly
          ? 'viewer'
          : 'editor'
      baselineRef.current.set(record.token, sharedTripFingerprint(merged))
      setTrips((current) => current.map((trip) => (trip.id === local.id ? merged : trip)))
      if (removed) {
        setStatus(local.id, 'readonly', '已被移出')
        if (!wasRemoved) {
          setSharedNotice('你已被行程主人移出呢趟行程，唔可以再編輯；本機副本會保留俾你睇。')
        } else if (!blockedNow && isNameInRemovedList(local.sharedRemovedNames, myName)) {
          setSharedNotice('行程主人已允許你重新加入，開邀請連結就可以再一齊 plan。')
        }
      } else {
        setStatus(local.id, record.viewOnly && merged.sharedRole !== 'owner' ? 'readonly' : 'synced', record.viewOnly && merged.sharedRole !== 'owner' ? '唯讀模式' : '已同步 · 剛剛')
        if (notice) setSharedNotice(notice)
      }
    }

    const pushTrip = async (snapshot: Trip) => {
      const token = snapshot.sharedToken
      if (!token || pushingRef.current.has(token)) return
      pushingRef.current.add(token)
      setStatus(snapshot.id, 'syncing', '同步中…')
      try {
        const record = await pushSharedTrip(snapshot)
        baselineRef.current.set(token, sharedTripFingerprint(snapshot))
        setTrips((current) => current.map((trip) => trip.sharedToken === token ? { ...trip, sharedVersion: record.version, sharedViewOnly: record.viewOnly, sharedRemovedNames: record.removedNames ?? trip.sharedRemovedNames } : trip))
        setStatus(snapshot.id, 'synced', '已同步 · 剛剛')
      } catch (error) {
        if (error instanceof SharedSyncError && error.status === 409 && error.record) {
          const local = tripsRef.current.find((trip) => trip.sharedToken === token) || snapshot
          applyRemote(local, error.record, '朋友剛剛更新咗行程，已載入最新版本；你啱啱嘅改動可能要重做一次。')
        } else if (error instanceof SharedSyncError && error.status === 403) {
          const local = tripsRef.current.find((trip) => trip.sharedToken === token) || snapshot
          if (error.record) {
            applyRemote(local, error.record, '這趟旅程已改為唯讀，你嘅改動未有儲存。')
          } else {
            try {
              const record = await fetchSharedTrip(token)
              applyRemote(local, record, '這趟旅程已改為唯讀，你嘅改動未有儲存。')
            } catch { setStatus(snapshot.id, 'readonly', '唯讀模式') }
          }
        } else if (error instanceof SharedSyncError && error.status === 404) {
          setTrips((current) => current.map((trip) => trip.sharedToken === token ? { ...trip, sharedToken: undefined, sharedVersion: undefined, sharedRole: undefined, sharedViewOnly: undefined, ownerSecret: undefined, sharedRemoved: undefined, sharedRemovedNames: undefined } : trip))
          baselineRef.current.delete(token)
          setSharedNotice('分享已停止，行程會保留喺你嘅裝置。')
        } else {
          setStatus(snapshot.id, 'error', '同步失敗，稍後會自動再試')
        }
      } finally {
        pushingRef.current.delete(token)
      }
    }

    const canPush = (trip: Trip) =>
      Boolean(trip.sharedToken) && !trip.sharedRemoved && trip.sharedRole !== 'viewer' && !(trip.sharedViewOnly && trip.sharedRole !== 'owner')

    // Migrate legacy inline reservation PDFs (fileDataUrl, no fileId) to
    // cloud file storage so friends can see them too. Runs when a trip is
    // first shared and whenever a shared trip still has local-only PDFs.
    // Failures keep the local copy and retry with a cooldown, never in a
    // tight loop; after a few attempts we stop and tell the user.
    const migrateLocalPdfs = async (trip: Trip) => {
      const token = trip.sharedToken
      if (!token) return
      const pending = trip.reservations.filter((r) => r.fileDataUrl && !r.fileId)
      for (const reservation of pending) {
        const key = `${token}:${reservation.id}`
        if (migratingPdfsRef.current.has(key)) continue
        const failure = pdfMigrationFailuresRef.current.get(key)
        if (failure && (failure.attempts >= 3 || Date.now() < failure.nextRetryAt)) continue
        const blob = dataUrlToBlob(reservation.fileDataUrl as string)
        if (!blob) continue
        migratingPdfsRef.current.add(key)
        setStatus(trip.id, 'syncing', '同步預約 PDF 中…')
        try {
          const uploaded = await uploadSharedPdf(trip, blob, reservation.fileName || 'reservation.pdf')
          pdfMigrationFailuresRef.current.delete(key)
          setTrips((current) => current.map((item) => item.sharedToken !== token ? item : {
            ...item,
            reservations: item.reservations.map((r) => r.id === reservation.id
              ? { ...r, fileId: uploaded.fileId, fileName: uploaded.fileName, fileSize: uploaded.fileSize, fileDataUrl: undefined }
              : r),
          }))
          // Fingerprint now includes the fileId, so the watch below
          // debounce-pushes the reference to friends automatically.
        } catch {
          const attempts = (failure?.attempts ?? 0) + 1
          pdfMigrationFailuresRef.current.set(key, { attempts, nextRetryAt: Date.now() + 60_000 })
          if (attempts >= 3) {
            setSharedNotice('有預約 PDF 未能同步上雲端，檔案仍保留喺你嘅裝置；檢查網絡後重新整理再試。')
            setStatus(trip.id, 'error', 'PDF 同步失敗')
          }
        } finally {
          migratingPdfsRef.current.delete(key)
        }
      }
    }
    trips.forEach((trip) => {
      if (canPush(trip) && trip.reservations.some((r) => r.fileDataUrl && !r.fileId)) {
        void migrateLocalPdfs(trip)
      }
    })

    // Migrate large inline sticker images (photo stickers, custom
    // uploads) to cloud file storage so friends see the same stickers.
    // Small inline SVGs and public-path presets sync inside the trip
    // JSON and need no upload. Identical images upload once (content
    // hash); failures keep the local copy with a cooldown, like PDFs.
    const stickerImageHash = (src: string) => {
      let hash = 0x811c9dc5
      for (let i = 0; i < src.length; i += 1) {
        hash ^= src.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193)
      }
      return `${src.length}-${(hash >>> 0).toString(36)}`
    }
    const needsStickerUpload = (sticker: Sticker) =>
      sticker.src.startsWith('data:') &&
      sticker.src.length > MAX_INLINE_STICKER_SRC &&
      !sticker.cloudFileId
    const migrateLocalStickers = async (trip: Trip) => {
      const token = trip.sharedToken
      if (!token) return
      const pendingBySrc = new Map<string, Sticker>()
      trip.stickers.filter(needsStickerUpload).forEach((sticker) => {
        if (!pendingBySrc.has(sticker.src)) pendingBySrc.set(sticker.src, sticker)
      })
      for (const [src, sticker] of Array.from(pendingBySrc.entries())) {
        const key = `${token}:${stickerImageHash(src)}`
        const assignFileId = (fileId: string) =>
          setTrips((current) => current.map((item) => item.sharedToken !== token ? item : {
            ...item,
            stickers: item.stickers.map((entry) =>
              entry.src === src && !entry.cloudFileId ? { ...entry, cloudFileId: fileId } : entry),
          }))
        const alreadyUploaded = uploadedStickerImagesRef.current.get(key)
        if (alreadyUploaded) {
          assignFileId(alreadyUploaded)
          continue
        }
        if (migratingStickersRef.current.has(key)) continue
        const failure = stickerMigrationFailuresRef.current.get(key)
        if (failure && (failure.attempts >= 3 || Date.now() < failure.nextRetryAt)) continue
        const blob = dataUrlToBlob(src)
        if (!blob) continue
        migratingStickersRef.current.add(key)
        setStatus(trip.id, 'syncing', '同步貼紙中…')
        try {
          const ext = (blob.type.split('/')[1] || 'png').replace('svg+xml', 'svg').replace('jpeg', 'jpg')
          const uploaded = await uploadSharedStickerImage(trip, blob, `${sticker.name || 'sticker'}.${ext}`)
          uploadedStickerImagesRef.current.set(key, uploaded.fileId)
          stickerMigrationFailuresRef.current.delete(key)
          assignFileId(uploaded.fileId)
          // Fingerprint now includes the cloudFileId, so the watch below
          // debounce-pushes the reference to friends automatically.
        } catch {
          const attempts = (failure?.attempts ?? 0) + 1
          stickerMigrationFailuresRef.current.set(key, { attempts, nextRetryAt: Date.now() + 60_000 })
          if (attempts >= 3) {
            setSharedNotice('有貼紙圖片未能同步上雲端，貼紙仍保留喺你嘅裝置；檢查網絡後重新整理再試。')
            setStatus(trip.id, 'error', '貼紙同步失敗')
          }
        } finally {
          migratingStickersRef.current.delete(key)
        }
      }
    }
    trips.forEach((trip) => {
      if (canPush(trip) && trip.stickers.some(needsStickerUpload)) {
        void migrateLocalStickers(trip)
      }
    })

    // Watch local edits -> debounce push. Viewers get reverted to cloud.
    trips.forEach((trip) => {
      if (!trip.sharedToken) return
      const fingerprint = sharedTripFingerprint(trip)
      const baseline = baselineRef.current.get(trip.sharedToken)
      if (baseline === undefined) {
        baselineRef.current.set(trip.sharedToken, fingerprint)
        return
      }
      if (fingerprint === baseline) return
      if (!canPush(trip)) {
        if (!pushingRef.current.has(trip.sharedToken)) {
          pushingRef.current.add(trip.sharedToken)
          fetchSharedTrip(trip.sharedToken)
            .then((record) => applyRemote(trip, record, trip.sharedRemoved ? '你已被行程主人移出，改動未有儲存。' : '這趟旅程是唯讀，改動未有儲存。'))
            .catch(() => setStatus(trip.id, 'readonly', '唯讀模式'))
            .finally(() => pushingRef.current.delete(trip.sharedToken as string))
        }
        return
      }
      const existing = pushTimersRef.current.get(trip.sharedToken)
      if (existing) window.clearTimeout(existing)
      const token = trip.sharedToken
      pushTimersRef.current.set(token, window.setTimeout(() => {
        const latest = tripsRef.current.find((item) => item.sharedToken === token)
        if (latest) void pushTrip(latest)
      }, 1500))
    })

    // Poll for friends' changes.
    const poll = async () => {
      for (const trip of tripsRef.current) {
        if (!trip.sharedToken) continue
        // Retry any PDF/sticker migration whose cooldown has elapsed.
        if (canPush(trip) && trip.reservations.some((r) => r.fileDataUrl && !r.fileId)) {
          void migrateLocalPdfs(trip)
        }
        if (canPush(trip) && trip.stickers.some(needsStickerUpload)) {
          void migrateLocalStickers(trip)
        }
        if (pushingRef.current.has(trip.sharedToken)) continue
        try {
          const record = await fetchSharedTrip(trip.sharedToken)
          const local = tripsRef.current.find((item) => item.sharedToken === trip.sharedToken)
          if (!local) continue
          if (record.version > (local.sharedVersion ?? 0)) {
            const dirty = sharedTripFingerprint(local) !== baselineRef.current.get(trip.sharedToken)
            if (dirty && canPush(local)) {
              void pushTrip(local) // will 409 and apply latest with a notice
            } else if (!dirty) {
              applyRemote(local, record, '朋友更新咗行程，已同步最新版本。')
            }
          } else {
            const dirty = sharedTripFingerprint(local) !== baselineRef.current.get(trip.sharedToken)
            if (dirty && canPush(local)) void pushTrip(local)
          }
        } catch (error) {
          if (error instanceof SharedSyncError && error.status === 404) {
            setTrips((current) => current.map((item) => item.sharedToken === trip.sharedToken ? { ...item, sharedToken: undefined, sharedVersion: undefined, sharedRole: undefined, sharedViewOnly: undefined, ownerSecret: undefined, sharedRemoved: undefined, sharedRemovedNames: undefined } : item))
            baselineRef.current.delete(trip.sharedToken)
            setSharedNotice('分享已停止，行程會保留喺你嘅裝置。')
          }
        }
      }
    }
    const interval = window.setInterval(() => { void poll() }, 5000)
    return () => window.clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips, hydrated])

  const value = useMemo<TripContextValue>(() => {
    const updateTrip = (id: string, patch: Partial<Trip>) => setTrips((current) => current.map((trip) => trip.id === id ? { ...trip, ...patch } : trip))
    const editNested = (tripId: string, fn: (trip: Trip) => Trip) => setTrips((current) => current.map((trip) => trip.id === tripId ? fn(trip) : trip))
    return {
      trips, settings, updateSettings: (patch) => setSettings((current) => ({ ...current, ...patch })), resetSettings: () => setSettings(defaultSettings), updateTrip, getTrip: (id) => trips.find((trip) => trip.id === id),
      stickerEditOpen, setStickerEditOpen, selectedStickerId, setSelectedStickerId, studioTargetPage, setStudioTargetPage, currentTripDay, setCurrentTripDay, storageWarning, sharedStatus, sharedNotice, deviceSync,
      importSharedTrip: (record, role) => {
        const existing = trips.find((trip) => trip.sharedToken === record.token)
        if (existing) {
          const merged = mergeRemoteTrip(existing, record.trip)
          merged.sharedVersion = record.version
          merged.sharedViewOnly = record.viewOnly
          merged.sharedRemoved = false
          merged.sharedRemovedNames = record.removedNames ?? []
          merged.sharedRole = existing.sharedRole === 'owner' ? 'owner' : role
          baselineRef.current.set(record.token, sharedTripFingerprint(merged))
          setTrips((current) => current.map((trip) => trip.id === existing.id ? merged : trip))
          setSettings((current) => ({ ...current, activeTripId: existing.id }))
          return existing.id
        }
        const idTaken = trips.some((trip) => trip.id === record.trip.id)
        const imported = withDefaults({
          ...record.trip,
          id: idTaken ? makeUniqueId('shared-trip') : record.trip.id,
        })
        imported.sharedToken = record.token
        imported.sharedVersion = record.version
        imported.sharedViewOnly = record.viewOnly
        imported.sharedRemoved = false
        imported.sharedRemovedNames = record.removedNames ?? []
        imported.sharedRole = role
        baselineRef.current.set(record.token, sharedTripFingerprint(imported))
        setTrips((current) => [imported, ...current])
        setSettings((current) => ({ ...current, activeTripId: imported.id }))
        return imported.id
      },
      addTrip: (input) => { const newTrip = withDefaults({ id: makeUniqueId('trip'), ...input, status: 'planning', budget: { total: 200000 }, dailyItinerary: makeDays(input.startDate, input.endDate), checklist: [], countdown: null, shareToken: makeUniqueId('share') }); setTrips((current) => [newTrip, ...current]); return newTrip },
      deleteTrip: (id) => setTrips((current) => current.filter((trip) => trip.id !== id)),
      addActivity: (tripId, day, activity) => editNested(tripId, (trip) => ({ ...trip, dailyItinerary: trip.dailyItinerary.map((plan) => plan.day !== day ? plan : { ...plan, activities: [...plan.activities, { ...activity, id: makeUniqueId('activity') }].sort((a, b) => a.time.localeCompare(b.time)) }) })),
      updateActivity: (tripId, day, activityId, patch) => editNested(tripId, (trip) => ({ ...trip, dailyItinerary: trip.dailyItinerary.map((plan) => plan.day !== day ? plan : { ...plan, activities: plan.activities.map((activity) => activity.id === activityId ? { ...activity, ...patch } : activity).sort((a, b) => a.time.localeCompare(b.time)) }) })),
      deleteActivity: (tripId, day, activityId) => editNested(tripId, (trip) => ({ ...trip, dailyItinerary: trip.dailyItinerary.map((plan) => plan.day !== day ? plan : { ...plan, activities: plan.activities.filter((activity) => activity.id !== activityId) }) })),
      reorderActivities: (tripId, day, sourceIndex, destinationIndex) => editNested(tripId, (trip) => ({ ...trip, dailyItinerary: trip.dailyItinerary.map((plan) => { if (plan.day !== day) return plan; const activities = [...plan.activities]; const [removed] = activities.splice(sourceIndex, 1); activities.splice(destinationIndex, 0, removed); return { ...plan, activities } }) })),
      toggleChecklist: (tripId, itemId) => editNested(tripId, (trip) => ({ ...trip, checklist: trip.checklist.map((item) => item.id === itemId ? { ...item, completed: !item.completed } : item) })),
      addChecklist: (tripId, item) => editNested(tripId, (trip) => ({ ...trip, checklist: [...trip.checklist, { id: makeUniqueId('check'), item, completed: false } as ChecklistItem] })),
      deleteChecklist: (tripId, itemId) => editNested(tripId, (trip) => ({ ...trip, checklist: trip.checklist.filter((item) => item.id !== itemId) })),
      addSticker: (tripId, sticker) => { const id = makeUniqueId('sticker'); editNested(tripId, (trip) => ({ ...trip, stickers: [...trip.stickers, { ...sticker, id }] })); return id },
      updateSticker: (tripId, stickerId, patch) => editNested(tripId, (trip) => ({ ...trip, stickers: trip.stickers.map((item) => item.id === stickerId ? { ...item, ...patch } : item) })),
      deleteSticker: (tripId, stickerId) => {
        const trip = trips.find((item) => item.id === tripId)
        const target = trip?.stickers.find((item) => item.id === stickerId)
        editNested(tripId, (item) => ({ ...item, stickers: item.stickers.filter((entry) => entry.id !== stickerId) }))
        // Best-effort cloud image cleanup, unless another sticker (e.g.
        // the library copy) still references the same image.
        if (trip?.sharedToken && target?.cloudFileId &&
            !trip.stickers.some((item) => item.id !== stickerId && item.cloudFileId === target.cloudFileId)) {
          void deleteSharedFile(trip, target.cloudFileId)
        }
        if (trip && target?.deviceCloudFileId &&
            !trip.stickers.some((item) => item.id !== stickerId && item.deviceCloudFileId === target.deviceCloudFileId)) {
          const meta = loadDeviceMeta()
          if (meta.token && meta.secret) {
            void deleteDeviceFile({ token: meta.token, secret: meta.secret }, target.deviceCloudFileId)
          }
        }
      },
      setStickersLockedForPage: (tripId, pageKey, locked) => editNested(tripId, (trip) => ({ ...trip, stickers: trip.stickers.map((item) => item.kind !== 'library' && stickerPageKeyMatches(item.pageKey, pageKey) ? { ...item, locked } : item) })),
      addReservation: (tripId, reservation) => editNested(tripId, (trip) => ({ ...trip, reservations: [...trip.reservations, { ...reservation, id: makeUniqueId('reservation'), createdAt: new Date().toISOString() }] })),
      updateReservation: (tripId, id, patch) => editNested(tripId, (trip) => ({ ...trip, reservations: trip.reservations.map((item) => item.id === id ? { ...item, ...patch } : item) })),
      deleteReservation: (tripId, id) => {
        const trip = trips.find((item) => item.id === tripId)
        const target = trip?.reservations.find((item) => item.id === id)
        editNested(tripId, (item) => ({ ...item, reservations: item.reservations.filter((entry) => entry.id !== id) }))
        if (target?.deviceFileId) {
          const meta = loadDeviceMeta()
          if (meta.token && meta.secret) {
            void deleteDeviceFile({ token: meta.token, secret: meta.secret }, target.deviceFileId)
          }
        }
      },
      addShopping: (tripId, item) => editNested(tripId, (trip) => ({ ...trip, shopping: [...trip.shopping, { ...item, id: makeUniqueId('shopping') }] })),
      updateShopping: (tripId, id, patch) => editNested(tripId, (trip) => ({ ...trip, shopping: trip.shopping.map((item) => item.id === id ? { ...item, ...patch } : item) })),
      deleteShopping: (tripId, id) => editNested(tripId, (trip) => ({ ...trip, shopping: trip.shopping.filter((item) => item.id !== id) })),
      addMember: (tripId, member) => editNested(tripId, (trip) => ({ ...trip, members: [...trip.members, { ...member, id: makeUniqueId('member') }] })),
      updateMember: (tripId, id, patch) => editNested(tripId, (trip) => ({ ...trip, members: trip.members.map((member) => member.id === id ? { ...member, ...patch } : member) })),
      removeMember: (tripId, id) => editNested(tripId, (trip) => ({ ...trip, members: trip.members.filter((member) => member.id !== id) })),
    }
  }, [trips, settings, stickerEditOpen, selectedStickerId, studioTargetPage, currentTripDay, storageWarning, sharedStatus, sharedNotice, deviceSync])
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>
}
export function useTrips() { const context = useContext(TripContext); if (!context) throw new Error('useTrips must be used inside TripProvider'); return context }
