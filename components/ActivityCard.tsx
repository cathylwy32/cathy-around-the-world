'use client'

import { MapPinned } from 'lucide-react'
import type { ReactNode } from 'react'
import { activityMapsUrl, inferTravelMode, travelModeLabel } from '@/lib/map-utils'
import type { Activity } from '@/lib/types'
import { typeMeta } from './WeatherIcon'

/**
 * Shared activity card used by the trip planner (editable, with action
 * buttons passed as children) and the shared-trip view (read-only).
 * Transport activities always get a Google Maps directions link.
 */
export function ActivityCard({
  activity,
  previousLocation,
  actions,
}: {
  activity: Activity
  previousLocation?: string | null
  actions?: ReactNode
}) {
  const mapsUrl = activity.type === 'Transport' ? activityMapsUrl(activity, previousLocation) : null
  return (
    <div className="activity-card-inner">
      <div className="activity-card-top">
        <div className="activity-title">
          <span className={`activity-type ${typeMeta[activity.type].color}`}>
            {typeMeta[activity.type].emoji} {typeMeta[activity.type].label}
          </span>
          <h3>{activity.location}</h3>
        </div>
        {actions}
      </div>
      <p className="activity-note">{activity.note || '還沒有備註，替這一站留下一句話。'}</p>
      <div className="activity-card-footer">
        <span className="activity-cost">
          <strong>¥ {activity.cost.toLocaleString()}</strong> 預計花費
        </span>
        {mapsUrl && (
          <a className="map-route-link" href={mapsUrl} target="_blank" rel="noopener noreferrer">
            <MapPinned size={14} />
            Google Maps 路線（{travelModeLabel(inferTravelMode(activity))}）
          </a>
        )}
      </div>
    </div>
  )
}
