'use client'

import { Check, Lock, Plus, Trash2, Unlock, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { readStickerImage } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'
import { Sticker, Trip } from '@/lib/types'

type StickerLibraryPanelProps = {
  trip: Trip
  targetPage: string
  compact?: boolean
}

export function StickerLibraryPanel({ trip, targetPage, compact = false }: StickerLibraryPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [addedAssetId, setAddedAssetId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [dropActive, setDropActive] = useState(false)
  const { addSticker, updateSticker, deleteSticker, setSelectedStickerId, setStickersLockedForPage, storageWarning } = useTrips()

  const library = trip.stickers.filter((sticker) => sticker.kind === 'library')
  const placed = trip.stickers.filter((sticker) => sticker.kind !== 'library' && sticker.pageKey === targetPage)
  const unlockedCount = placed.filter((sticker) => !sticker.locked).length

  const uploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      const processed = await Promise.all(Array.from(files).map((file) => readStickerImage(file)))
      processed.forEach((item) => {
        if (!item) return
        addSticker(trip.id, {
          src: item.src,
          name: item.name,
          x: 0,
          y: 0,
          width: item.width,
          height: item.height,
          rotation: 0,
          zIndex: 1,
          coordinateSpace: 'viewport',
          kind: 'library',
        })
      })
    } finally {
      setUploading(false)
    }
  }

  const placeSticker = (asset: Sticker) => {
    const { id: assetId, kind: _kind, pageKey: _pageKey, locked: _locked, ...assetData } = asset
    const highest = Math.max(0, ...trip.stickers.map((item) => item.zIndex))
    const offset = (placed.length % 5) * 18 - 36
    const centerX = Math.max(18, Math.round(window.innerWidth / 2 - asset.width / 2 + offset))
    const centerY = Math.max(84, Math.round(window.innerHeight / 2 - asset.height / 2 + offset))
    const createdId = addSticker(trip.id, {
      ...assetData,
      x: centerX,
      y: centerY,
      zIndex: highest + 1,
      kind: 'placed',
      pageKey: targetPage,
      coordinateSpace: 'viewport',
      locked: false,
    })
    setSelectedStickerId(createdId)
    setAddedAssetId(assetId)
    window.setTimeout(() => setAddedAssetId((current) => (current === assetId ? null : current)), 1400)
  }

  return (
    <div className={`sticker-library-panel ${compact ? 'compact' : ''}`}>
      <div
        className={`sticker-upload-zone ${dropActive ? 'active' : ''}`}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) {
            event.preventDefault()
            setDropActive(true)
          }
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(event) => {
          if (!event.dataTransfer.files?.length) return
          event.preventDefault()
          setDropActive(false)
          void uploadFiles(event.dataTransfer.files)
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
        }}
      >
        <Upload size={16} />
        <div>
          <strong>{uploading ? '處理圖片中...' : '上傳貼紙圖片（支援多選或拖放）'}</strong>
          <small>PNG 透明圖、WebP、JPG、GIF 皆可</small>
        </div>
        <input
          ref={inputRef}
          hidden
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            void uploadFiles(event.target.files)
            event.currentTarget.value = ''
          }}
        />
      </div>

      {storageWarning && <div className="sticker-warning">{storageWarning}</div>}

      <div className="sticker-library-list">
        {library.length ? (
          library.map((sticker) => (
            <div
              key={sticker.id}
              className="sticker-library-row"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-cathy-sticker', sticker.id)
                event.dataTransfer.effectAllowed = 'copy'
              }}
              title="拖曳到畫面任意位置，或按右方加入"
            >
              <img src={sticker.src} alt={sticker.name} draggable={false} />
              <span title={sticker.name}>{sticker.name}</span>
              <button
                type="button"
                className={`sticker-add-button ${addedAssetId === sticker.id ? 'added' : ''}`}
                onClick={() => placeSticker(sticker)}
              >
                {addedAssetId === sticker.id ? <><Check size={14} />已貼上</> : <><Plus size={14} />貼到此頁</>}
              </button>
              <button
                type="button"
                className="mini-action danger"
                onClick={() => deleteSticker(trip.id, sticker.id)}
                aria-label={`刪除素材 ${sticker.name}`}
                title="刪除素材"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        ) : (
          <div className="empty-mini">尚未上傳貼紙素材，點上方即可上傳</div>
        )}
      </div>

      {placed.length > 0 && (
        <div className="placed-stickers-section">
          <div className="placed-stickers-head">
            <span>此頁已放置 {placed.length} 張貼紙</span>
            <div className="placed-stickers-bulk">
              {unlockedCount > 0 ? (
                <button
                  type="button"
                  className="mini-pill-btn primary"
                  onClick={() => {
                    setStickersLockedForPage(trip.id, targetPage, true)
                    setSelectedStickerId(null)
                  }}
                >
                  <Lock size={12} />全部固定
                </button>
              ) : (
                <button
                  type="button"
                  className="mini-pill-btn"
                  onClick={() => setStickersLockedForPage(trip.id, targetPage, false)}
                >
                  <Unlock size={12} />全部解鎖
                </button>
              )}
            </div>
          </div>
          <div className="placed-stickers-list">
            {placed.map((sticker) => (
              <div key={sticker.id} className={`placed-sticker-chip ${sticker.locked ? 'is-locked' : ''}`}>
                <img src={sticker.src} alt={sticker.name} onClick={() => setSelectedStickerId(sticker.id)} />
                <button
                  type="button"
                  className="chip-name"
                  onClick={() => setSelectedStickerId(sticker.id)}
                  title="選取貼紙"
                >
                  {sticker.name}
                </button>
                <button
                  type="button"
                  className="mini-action"
                  onClick={() => updateSticker(trip.id, sticker.id, { locked: !sticker.locked })}
                  title={sticker.locked ? '解鎖移動' : '固定此貼紙'}
                  aria-label={sticker.locked ? '解鎖移動' : '固定此貼紙'}
                >
                  {sticker.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </button>
                <button
                  type="button"
                  className="mini-action danger"
                  onClick={() => deleteSticker(trip.id, sticker.id)}
                  title="從此頁移除"
                  aria-label="從此頁移除"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
