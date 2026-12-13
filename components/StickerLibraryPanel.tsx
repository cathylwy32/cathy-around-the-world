'use client'

import { Check, Lock, Plus, Search, Sparkles, Trash2, Unlock, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { PRESET_STICKER_CATEGORIES, PRESET_STICKERS, PresetSticker, PresetStickerCategory } from '@/lib/preset-stickers'
import { initialStickerPositions, placementFromClientPoint, readStickerImage, stickerDeviceForWidth, stickerDisplayScale, stickerPageKeyMatches } from '@/lib/sticker-utils'
import { isSharedReadOnly } from '@/lib/shared-trip'
import { stickerImageSrc } from '@/lib/shared-sync'
import { PhotoStickerMaker, type MadePhotoSticker } from './PhotoStickerMaker'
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
  const [presetCategory, setPresetCategory] = useState<PresetStickerCategory>('cat')
  const [presetSearch, setPresetSearch] = useState('')
  const [uploading, setUploading] = useState(false)
  const [dropActive, setDropActive] = useState(false)
  const { addSticker, updateSticker, deleteSticker, setSelectedStickerId, setStickersLockedForPage, storageWarning } = useTrips()

  // View-only / removed friends see the stickers but cannot add, place,
  // lock or delete them.
  const readOnly = isSharedReadOnly(trip)
  const library = trip.stickers.filter((sticker) => sticker.kind === 'library')
  const placed = trip.stickers.filter((sticker) => sticker.kind !== 'library' && stickerPageKeyMatches(sticker.pageKey, targetPage))
  const unlockedCount = placed.filter((sticker) => !sticker.locked).length

  const uploadFiles = async (files: FileList | null) => {
    if (readOnly || !files || files.length === 0) return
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
          coordinateSpace: 'document',
          kind: 'library',
        })
      })
    } finally {
      setUploading(false)
    }
  }

  const visiblePresets = useMemo(() => {
    const query = presetSearch.trim()
    if (query) return PRESET_STICKERS.filter((sticker) => sticker.name.includes(query))
    return PRESET_STICKERS.filter((sticker) => sticker.category === presetCategory)
  }, [presetCategory, presetSearch])

  const placeOnPage = (data: { src: string; name: string; width: number; height: number; rotation: number; cloudFileId?: string }, feedbackId: string, jitter = false) => {
    if (readOnly) return
    const highest = Math.max(0, ...trip.stickers.map((item) => item.zIndex))
    const offset = jitter ? Math.round((Math.random() - 0.5) * 140) : (placed.length % 5) * 18 - 36
    const offsetY = jitter ? Math.round((Math.random() - 0.5) * 110) : offset
    // Stick near the centre of what the user is currently looking at,
    // in document coordinates so it stays with that part of the page.
    const pageWidth = document.documentElement.clientWidth || window.innerWidth
    const displayScale = stickerDisplayScale(pageWidth)
    const placement = placementFromClientPoint({
      clientX: window.innerWidth / 2 + offset,
      clientY: window.innerHeight / 2 + offsetY,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      pageWidth,
      // Centre/clamp by the size it will actually render at on this
      // screen; stored width stays the desktop value.
      width: data.width * displayScale,
      height: data.height * displayScale,
      clampInside: displayScale < 1,
    })
    const createdId = addSticker(trip.id, {
      src: data.src,
      cloudFileId: data.cloudFileId,
      name: data.name,
      width: data.width,
      height: data.height,
      rotation: data.rotation,
      ...placement,
      // Placed from this device: save its layout for this device only;
      // the other device falls back to the shared base until arranged.
      positions: initialStickerPositions(stickerDeviceForWidth(pageWidth), {
        xRatio: placement.xRatio,
        y: placement.y,
        width: data.width,
        height: data.height,
      }),
      zIndex: highest + 1,
      kind: 'placed',
      pageKey: targetPage,
      coordinateSpace: 'document',
      locked: false,
    })
    setSelectedStickerId(createdId)
    setAddedAssetId(feedbackId)
    window.setTimeout(() => setAddedAssetId((current) => (current === feedbackId ? null : current)), 1400)
  }

  const placeSticker = (asset: Sticker) => {
    placeOnPage(
      { src: asset.src, cloudFileId: asset.cloudFileId, name: asset.name, width: asset.width, height: asset.height, rotation: asset.rotation },
      asset.id,
    )
  }

  const savePhotoStickerToLibrary = (sticker: MadePhotoSticker) => {
    addSticker(trip.id, {
      src: sticker.src,
      name: sticker.name,
      x: 0,
      y: 0,
      width: sticker.width,
      height: sticker.height,
      rotation: 0,
      zIndex: 1,
      coordinateSpace: 'document',
      kind: 'library',
    })
  }

  const placePhotoSticker = (sticker: MadePhotoSticker) => {
    // Keep a library copy for reuse, then stick it on the page with a
    // slight journal-style tilt like the preset stickers.
    savePhotoStickerToLibrary(sticker)
    const rotation = Math.round((Math.random() * 10 - 5) * 10) / 10
    placeOnPage({ ...sticker, rotation }, 'photo-sticker', true)
  }

  const placePreset = (presetSticker: PresetSticker) => {
    // 手帳感：每次貼都帶少少隨機旋轉（膠帶尤其明顯），位置喺畫面中央附近散開
    const rotation = Math.round((Math.random() * 16 - 8) * 10) / 10
    placeOnPage(
      { src: presetSticker.src, name: presetSticker.name, width: presetSticker.width, height: presetSticker.height, rotation },
      presetSticker.id,
      true,
    )
  }

  return (
    <div className={`sticker-library-panel ${compact ? 'compact' : ''}`}>
      {readOnly ? (
        <p className="sticker-warning">唯讀模式：你可以睇到朋友貼嘅貼紙，但唔可以加、郁或者刪除。</p>
      ) : (
        <PhotoStickerMaker onPlace={placePhotoSticker} onSaveToLibrary={savePhotoStickerToLibrary} />
      )}

      <section className="preset-sticker-section" aria-label="手帳貼紙庫">
        <div className="preset-sticker-head">
          <strong><Sparkles size={14} />手帳貼紙庫</strong>
          <span>{PRESET_STICKERS.length} 張現成貼紙，撳一下即貼到此頁</span>
        </div>
        <label className="preset-sticker-search">
          <Search size={13} />
          <input
            value={presetSearch}
            onChange={(event) => setPresetSearch(event.target.value)}
            placeholder="搜尋貼紙，例如：櫻花、郵戳、膠帶"
            aria-label="搜尋手帳貼紙"
          />
        </label>
        <div className="preset-sticker-tabs" role="tablist" aria-label="貼紙分類">
          {PRESET_STICKER_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={!presetSearch && presetCategory === category.id}
              className={`preset-sticker-tab ${!presetSearch && presetCategory === category.id ? 'active' : ''}`}
              onClick={() => {
                setPresetCategory(category.id)
                setPresetSearch('')
              }}
            >
              {category.label}
            </button>
          ))}
        </div>
        {visiblePresets.length ? (
          <div className={`preset-sticker-grid ${!presetSearch && presetCategory === 'tape' ? 'is-tape' : ''} ${!presetSearch && presetCategory === 'stamp' ? 'is-stamp' : ''}`}>
            {visiblePresets.map((presetSticker) => (
              <button
                key={presetSticker.id}
                type="button"
                disabled={readOnly}
                className={`preset-sticker-item ${addedAssetId === presetSticker.id ? 'added' : ''}`}
                onClick={() => placePreset(presetSticker)}
                title={`貼「${presetSticker.name}」到此頁`}
              >
                <img src={presetSticker.src} alt={presetSticker.name} draggable={false} loading="lazy" decoding="async" />
                <span>{presetSticker.name}</span>
                {addedAssetId === presetSticker.id && (
                  <em className="preset-sticker-added"><Check size={11} />已貼上</em>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-mini">搵唔到「{presetSearch}」相關貼紙，試下其他關鍵字</div>
        )}
      </section>

      {!readOnly && (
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
      )}

      {storageWarning && <div className="sticker-warning">{storageWarning}</div>}

      <div className="sticker-library-list">
        {library.length ? (
          library.map((sticker) => (
            <div
              key={sticker.id}
              className="sticker-library-row"
              draggable={!readOnly}
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-cathy-sticker', sticker.id)
                event.dataTransfer.effectAllowed = 'copy'
              }}
              title="拖曳到畫面任意位置，或按右方加入"
            >
              <img src={stickerImageSrc(trip, sticker)} alt={sticker.name} draggable={false} loading="lazy" decoding="async" />
              <span title={sticker.name}>{sticker.name}</span>
              {!readOnly && (
                <>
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
                </>
              )}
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
            {!readOnly && (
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
            )}
          </div>
          <div className="placed-stickers-list">
            {placed.map((sticker) => (
              <div key={sticker.id} className={`placed-sticker-chip ${sticker.locked ? 'is-locked' : ''}`}>
                <img src={stickerImageSrc(trip, sticker)} alt={sticker.name} loading="lazy" decoding="async" onClick={() => setSelectedStickerId(sticker.id)} />
                <button
                  type="button"
                  className="chip-name"
                  onClick={() => setSelectedStickerId(sticker.id)}
                  title="選取貼紙"
                >
                  {sticker.name}
                </button>
                {!readOnly && (
                  <>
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
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
