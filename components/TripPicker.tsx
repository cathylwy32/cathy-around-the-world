'use client'

import { useTrips } from '@/lib/store'

export function TripPicker({ label = '目前旅程' }: { label?: string }) {
  const { trips, settings, updateSettings } = useTrips(); const selected = trips.some((trip) => trip.id === settings.activeTripId) ? settings.activeTripId : trips[0]?.id || ''
  return <label className="trip-picker"><span>{label}</span><select value={selected} disabled={!trips.length} onChange={(event) => updateSettings({ activeTripId: event.target.value })}>{trips.length ? trips.map((trip) => <option key={trip.id} value={trip.id}>{trip.title}</option>) : <option value="">尚未有旅程</option>}</select></label>
}
