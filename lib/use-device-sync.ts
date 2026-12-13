'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  devicePayloadFingerprint,
  deviceTripFingerprint,
  formatSyncCode,
  mergeDevicePayloads,
  parseSyncCode,
  sanitizeTripForDevice,
  type DeviceSyncPayload,
} from './device-sync'
import {
  DeviceSyncError,
  createDeviceSync,
  deviceSyncLink,
  emptyDeviceMeta,
  fetchDeviceSync,
  loadDeviceMeta,
  pushDeviceSync,
  rotateDeviceSyncSecret,
  saveDeviceMeta,
  stopDeviceSync,
  uploadDeviceFile,
  type DeviceCredentials,
  type DeviceSyncMeta,
} from './device-sync-client'
import { MAX_INLINE_STICKER_SRC } from './shared-trip'
import { dataUrlToBlob } from './shared-sync'
import type { Sticker, Trip } from './types'

/**
 * Personal device-sync engine (phone <-> computer). Local edits stamp
 * the trip, debounce-push the whole payload, and an 8s poll pulls the
 * other device's changes. Merging is by trip id + stamp + tombstones
 * (see lib/device-sync.ts), so linking a new device unions both sides
 * instead of overwriting either. Reservation PDFs and large sticker
 * images upload to device file storage unless they already live in
 * friend-share storage reachable from both devices.
 */

export type DeviceSyncStatus = 'off' | 'syncing' | 'synced' | 'error' | 'revoked'

export type DeviceSyncUi = {
  enabled: boolean
  status: DeviceSyncStatus
  lastSyncedAt: string | null
  notice: string | null
  link: string
  code: string
  enable: () => Promise<void>
  linkDevice: (codeOrLink: string) => Promise<void>
  rotate: () => Promise<void>
  stop: () => Promise<void>
  disconnect: () => void
  syncNow: () => Promise<void>
}

type EngineDeps = {
  hydrated: boolean
  trips: Trip[]
  activeTripId: string
  /** Replace local trips with a merged payload (store handles merging local-only fields). */
  applyRemoteTrips: (payload: DeviceSyncPayload, options: { setActive: boolean }) => void
  patchTrip: (tripId: string, fn: (trip: Trip) => Trip) => void
}

export function useDeviceSync(deps: EngineDeps): DeviceSyncUi {
  const { hydrated, trips, activeTripId } = deps
  const [status, setStatus] = useState<DeviceSyncStatus>('off')
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [creds, setCreds] = useState<DeviceCredentials | null>(null)

  const metaRef = useRef<DeviceSyncMeta>(emptyDeviceMeta())
  const metaLoadedRef = useRef(false)
  const tripsRef = useRef(trips)
  tripsRef.current = trips
  const activeRef = useRef(activeTripId)
  activeRef.current = activeTripId
  const depsRef = useRef(deps)
  depsRef.current = deps
  const pushingRef = useRef(false)
  const pushTimerRef = useRef<number | null>(null)
  const migratingRef = useRef(new Set<string>())
  const migrationFailuresRef = useRef(new Map<string, { attempts: number; nextRetryAt: number }>())

  const saveMeta = useCallback(() => {
    saveDeviceMeta(metaRef.current)
    const meta = metaRef.current
    setCreds(meta.token && meta.secret ? { token: meta.token, secret: meta.secret } : null)
    setLastSyncedAt(meta.lastSyncedAt ?? null)
  }, [])

  const buildPayload = useCallback((): DeviceSyncPayload => {
    const meta = metaRef.current
    const sanitized = tripsRef.current
      .map((trip) => sanitizeTripForDevice(trip))
      .filter((trip): trip is Trip => Boolean(trip))
    const stamps: Record<string, string> = {}
    for (const trip of sanitized) {
      if (meta.stamps[trip.id]) stamps[trip.id] = meta.stamps[trip.id]
    }
    return {
      trips: sanitized,
      stamps,
      tombstones: meta.tombstones,
      activeTripId: activeRef.current,
    }
  }, [])

  const applyPayload = useCallback(
    (payload: DeviceSyncPayload, options: { setActive: boolean }) => {
      const meta = metaRef.current
      meta.stamps = { ...payload.stamps }
      meta.tombstones = payload.tombstones
      meta.knownIds = payload.trips.map((trip) => trip.id)
      meta.fingerprints = Object.fromEntries(
        payload.trips.map((trip) => [trip.id, deviceTripFingerprint(trip)]),
      )
      meta.initialized = true
      saveMeta()
      depsRef.current.applyRemoteTrips(payload, options)
    },
    [saveMeta],
  )

  const clearCredentials = useCallback(
    (message: string) => {
      const meta = metaRef.current
      meta.token = undefined
      meta.secret = undefined
      meta.version = 0
      meta.baseline = ''
      saveMeta()
      setStatus('off')
      setNotice(message)
    },
    [saveMeta],
  )

  const push = useCallback(
    async (retryAfterConflict = true): Promise<void> => {
      const meta = metaRef.current
      if (!meta.token || !meta.secret || pushingRef.current) return
      const payload = buildPayload()
      const fingerprint = devicePayloadFingerprint(payload)
      if (fingerprint === meta.baseline) return
      pushingRef.current = true
      setStatus('syncing')
      try {
        const record = await pushDeviceSync(
          { token: meta.token, secret: meta.secret },
          meta.version,
          payload,
        )
        meta.version = record.version
        meta.baseline = fingerprint
        meta.lastSyncedAt = new Date().toISOString()
        saveMeta()
        setStatus('synced')
      } catch (error) {
        if (error instanceof DeviceSyncError && error.status === 409 && error.record) {
          const remote = error.record.payload
          const merged = mergeDevicePayloads(payload, remote)
          meta.version = error.record.version
          meta.baseline = devicePayloadFingerprint(remote)
          applyPayload(merged, { setActive: false })
          setNotice('另一部裝置剛剛更新咗，已合併兩邊最新版本。')
          pushingRef.current = false
          if (retryAfterConflict) await push(false)
          return
        }
        if (error instanceof DeviceSyncError && error.status === 403) {
          setStatus('revoked')
          setNotice('同步碼已更換，呢部機要重新連結先可以再同步。')
        } else if (error instanceof DeviceSyncError && error.status === 404) {
          clearCredentials('裝置同步已停止，行程會保留喺呢部機。')
        } else {
          setStatus('error')
        }
      } finally {
        pushingRef.current = false
      }
    },
    [applyPayload, buildPayload, clearCredentials, saveMeta],
  )

  const schedulePush = useCallback(() => {
    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current)
    pushTimerRef.current = window.setTimeout(() => void push(), 1500)
  }, [push])

  const pull = useCallback(async (): Promise<void> => {
    const meta = metaRef.current
    if (!meta.token || !meta.secret || pushingRef.current) return
    try {
      const record = await fetchDeviceSync({ token: meta.token, secret: meta.secret })
      if (record.version <= meta.version) {
        // Nothing new; flush any local edits that have not pushed yet.
        if (devicePayloadFingerprint(buildPayload()) !== meta.baseline) await push()
        return
      }
      const local = buildPayload()
      const dirty = devicePayloadFingerprint(local) !== meta.baseline
      const merged = dirty ? mergeDevicePayloads(local, record.payload) : record.payload
      meta.version = record.version
      meta.baseline = devicePayloadFingerprint(record.payload)
      meta.lastSyncedAt = new Date().toISOString()
      applyPayload(merged, { setActive: false })
      setStatus('synced')
      setNotice(
        dirty
          ? '另一部裝置更新咗，已合併兩邊最新版本。'
          : '另一部裝置更新咗行程，已同步最新版本。',
      )
      if (devicePayloadFingerprint(merged) !== meta.baseline) await push()
    } catch (error) {
      if (error instanceof DeviceSyncError && error.status === 403) {
        setStatus('revoked')
        setNotice('同步碼已更換，呢部機要重新連結先可以再同步。')
      } else if (error instanceof DeviceSyncError && error.status === 404) {
        clearCredentials('裝置同步已停止，行程會保留喺呢部機。')
      }
      // Transient network errors: stay quiet, next poll retries.
    }
  }, [applyPayload, buildPayload, clearCredentials, push])

  // Load persisted meta once, then start from a pull so a returning
  // device catches up before pushing anything.
  useEffect(() => {
    if (!hydrated || metaLoadedRef.current) return
    metaLoadedRef.current = true
    metaRef.current = loadDeviceMeta()
    saveMeta()
    if (metaRef.current.token && metaRef.current.secret) {
      setStatus('syncing')
      void pull().then(() => {
        setStatus((current) => (current === 'syncing' ? 'synced' : current))
      })
    }
  }, [hydrated, pull, saveMeta])

  // Stamp local edits / deletions (also before sync is enabled, so
  // linking later merges with honest timestamps and tombstones).
  useEffect(() => {
    if (!hydrated || !metaLoadedRef.current) return
    const timer = window.setTimeout(() => {
      const meta = metaRef.current
      const now = new Date().toISOString()
      if (!meta.initialized) {
        meta.fingerprints = Object.fromEntries(
          tripsRef.current.map((trip) => [trip.id, deviceTripFingerprint(trip)]),
        )
        meta.knownIds = tripsRef.current.map((trip) => trip.id)
        meta.initialized = true
        saveMeta()
        return
      }
      let changed = false
      const presentIds = new Set(tripsRef.current.map((trip) => trip.id))
      for (const trip of tripsRef.current) {
        const fingerprint = deviceTripFingerprint(trip)
        if (meta.fingerprints[trip.id] !== fingerprint) {
          meta.fingerprints[trip.id] = fingerprint
          meta.stamps[trip.id] = now
          // Editing a trip revives it over any older tombstone.
          meta.tombstones = meta.tombstones.filter((t) => t.id !== trip.id)
          changed = true
        }
      }
      for (const id of meta.knownIds) {
        if (!presentIds.has(id)) {
          meta.tombstones = [
            { id, deletedAt: now },
            ...meta.tombstones.filter((t) => t.id !== id),
          ].slice(0, 200)
          delete meta.stamps[id]
          delete meta.fingerprints[id]
          changed = true
        }
      }
      meta.knownIds = Array.from(presentIds)
      if (changed) {
        saveMeta()
        if (meta.token && meta.secret) schedulePush()
      }
    }, 700)
    return () => window.clearTimeout(timer)
  }, [trips, hydrated, saveMeta, schedulePush])

  // Poll for the other device's changes.
  useEffect(() => {
    if (!hydrated || !creds || status === 'revoked') return
    const interval = window.setInterval(() => void pull(), 8000)
    return () => window.clearInterval(interval)
  }, [hydrated, creds, status, pull])

  // Upload local-only PDFs / sticker images to device storage. Files
  // already in friend-share storage (reachable via sharedToken on both
  // devices) are not duplicated.
  useEffect(() => {
    if (!hydrated || !creds) return
    const meta = metaRef.current
    if (!meta.token || !meta.secret) return
    const credentials = { token: meta.token, secret: meta.secret }

    const migrate = async (key: string, run: () => Promise<void>) => {
      if (migratingRef.current.has(key)) return
      const failure = migrationFailuresRef.current.get(key)
      if (failure && (failure.attempts >= 3 || Date.now() < failure.nextRetryAt)) return
      migratingRef.current.add(key)
      try {
        await run()
        migrationFailuresRef.current.delete(key)
      } catch {
        const attempts = (failure?.attempts ?? 0) + 1
        migrationFailuresRef.current.set(key, { attempts, nextRetryAt: Date.now() + 60_000 })
        if (attempts >= 3) {
          setNotice('有檔案未能同步上雲端，檔案仍保留喺呢部機；檢查網絡後重新整理再試。')
        }
      } finally {
        migratingRef.current.delete(key)
      }
    }

    for (const trip of trips) {
      for (const reservation of trip.reservations) {
        if (!reservation.fileDataUrl || reservation.deviceFileId) continue
        if (reservation.fileId && trip.sharedToken) continue
        const blob = dataUrlToBlob(reservation.fileDataUrl)
        if (!blob) continue
        void migrate(`pdf:${trip.id}:${reservation.id}`, async () => {
          const uploaded = await uploadDeviceFile(
            credentials,
            blob,
            reservation.fileName || 'reservation.pdf',
          )
          depsRef.current.patchTrip(trip.id, (current) => ({
            ...current,
            reservations: current.reservations.map((r) =>
              r.id === reservation.id
                ? { ...r, deviceFileId: uploaded.fileId, fileName: r.fileName || uploaded.fileName, fileSize: r.fileSize || uploaded.fileSize }
                : r,
            ),
          }))
        })
      }
      const pendingBySrc = new Map<string, Sticker>()
      for (const sticker of trip.stickers) {
        if (
          sticker.src.startsWith('data:') &&
          sticker.src.length > MAX_INLINE_STICKER_SRC &&
          !sticker.deviceCloudFileId &&
          !(sticker.cloudFileId && trip.sharedToken) &&
          !pendingBySrc.has(sticker.src)
        ) {
          pendingBySrc.set(sticker.src, sticker)
        }
      }
      for (const [src, sticker] of Array.from(pendingBySrc.entries())) {
        const blob = dataUrlToBlob(src)
        if (!blob) continue
        void migrate(`sticker:${trip.id}:${src.length}:${sticker.id}`, async () => {
          const ext = (blob.type.split('/')[1] || 'png').replace('svg+xml', 'svg').replace('jpeg', 'jpg')
          const uploaded = await uploadDeviceFile(credentials, blob, `${sticker.name || 'sticker'}.${ext}`)
          depsRef.current.patchTrip(trip.id, (current) => ({
            ...current,
            stickers: current.stickers.map((entry) =>
              entry.src === src && !entry.deviceCloudFileId
                ? { ...entry, deviceCloudFileId: uploaded.fileId }
                : entry,
            ),
          }))
        })
      }
    }
  }, [trips, hydrated, creds])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 8000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const enable = useCallback(async () => {
    const meta = metaRef.current
    const now = new Date().toISOString()
    // The enabling device asserts its copies are current, so they win
    // ties when the other device links with older local copies.
    for (const trip of tripsRef.current) meta.stamps[trip.id] = now
    const payload = buildPayload()
    setStatus('syncing')
    try {
      const record = await createDeviceSync(payload)
      meta.token = record.token
      meta.secret = record.secret
      meta.version = record.version
      meta.baseline = devicePayloadFingerprint(payload)
      meta.lastSyncedAt = now
      saveMeta()
      setStatus('synced')
      setNotice('裝置同步已開啟。用同步連結或者同步碼連結另一部機，之後就會自動同步。')
    } catch (error) {
      setStatus('error')
      throw error
    }
  }, [buildPayload, saveMeta])

  const linkDevice = useCallback(
    async (codeOrLink: string) => {
      const parsed = parseSyncCode(codeOrLink)
      if (!parsed) {
        throw new Error('同步碼格式唔啱，請貼上完整同步連結或者同步碼。')
      }
      setStatus('syncing')
      try {
        const record = await fetchDeviceSync(parsed)
        const local = buildPayload()
        const merged = mergeDevicePayloads(local, record.payload, true)
        const meta = metaRef.current
        meta.token = parsed.token
        meta.secret = parsed.secret
        meta.version = record.version
        meta.baseline = devicePayloadFingerprint(record.payload)
        meta.lastSyncedAt = new Date().toISOString()
        applyPayload(merged, { setActive: true })
        saveMeta()
        setStatus('synced')
        setNotice('呢部機已連結，行程會自動同另一部裝置同步。')
        if (devicePayloadFingerprint(merged) !== meta.baseline) await push()
      } catch (error) {
        setStatus(metaRef.current.token ? 'error' : 'off')
        throw error
      }
    },
    [applyPayload, buildPayload, push, saveMeta],
  )

  const rotate = useCallback(async () => {
    const meta = metaRef.current
    if (!meta.token || !meta.secret) return
    const record = await rotateDeviceSyncSecret({ token: meta.token, secret: meta.secret })
    meta.secret = record.secret
    meta.version = record.version
    saveMeta()
    setNotice('同步碼已重新產生，舊連結同舊碼即刻失效；另一部機要用新碼重新連結。')
  }, [saveMeta])

  const stop = useCallback(async () => {
    const meta = metaRef.current
    if (!meta.token || !meta.secret) return
    await stopDeviceSync({ token: meta.token, secret: meta.secret })
    clearCredentials('裝置同步已停止，雲端副本已刪除；行程保留喺呢部機。')
  }, [clearCredentials])

  const disconnect = useCallback(() => {
    clearCredentials('呢部機已取消連結，唔會再自動同步；雲端副本同另一部機不受影響。')
  }, [clearCredentials])

  const syncNow = useCallback(async () => {
    setStatus('syncing')
    await pull()
    await push()
    setStatus((current) => (current === 'syncing' ? 'synced' : current))
  }, [pull, push])

  return {
    enabled: Boolean(creds),
    status,
    lastSyncedAt,
    notice,
    link: creds ? deviceSyncLink(creds.token, creds.secret) : '',
    code: creds ? formatSyncCode(creds.token, creds.secret) : '',
    enable,
    linkDevice,
    rotate,
    stop,
    disconnect,
    syncNow,
  }
}
