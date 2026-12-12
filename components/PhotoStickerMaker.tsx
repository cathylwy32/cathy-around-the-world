'use client'

import { Camera, Check, ImagePlus, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  PHOTO_STICKER_SHAPES,
  PHOTO_STICKER_TAPES,
  photoStickerDataUrl,
  renderPhotoSticker,
  type PhotoStickerShape,
  type PhotoStickerTape,
} from '@/lib/photo-sticker'

export type MadePhotoSticker = { src: string; name: string; width: number; height: number }

type PhotoStickerMakerProps = {
  /** Place on the current page (the panel also saves a library copy). */
  onPlace: (sticker: MadePhotoSticker) => void
  /** Save to the sticker library only. */
  onSaveToLibrary: (sticker: MadePhotoSticker) => void
}

const PLACED_WIDTH = 190

export function PhotoStickerMaker({ onPlace, onSaveToLibrary }: PhotoStickerMakerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const objectUrlRef = useRef<string | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null)

  const [hasPhoto, setHasPhoto] = useState(false)
  const [photoName, setPhotoName] = useState('')
  const [shape, setShape] = useState<PhotoStickerShape>('polaroid')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [borderWidth, setBorderWidth] = useState(16)
  const [tape, setTape] = useState<PhotoStickerTape>('pink-dots')
  const [caption, setCaption] = useState('')
  const [feedback, setFeedback] = useState<'placed' | 'saved' | null>(null)
  const [error, setError] = useState('')

  // Redraw the preview with the exact same composition as the output.
  useEffect(() => {
    const preview = previewRef.current
    const image = imageRef.current
    if (!preview || !image || !hasPhoto) return
    const output = renderPhotoSticker(image, { shape, zoom, panX: pan.x, panY: pan.y, borderWidth, tape, caption })
    const maxSide = 300
    const scale = Math.min(1, maxSide / Math.max(output.width, output.height))
    preview.width = Math.round(output.width * scale)
    preview.height = Math.round(output.height * scale)
    const ctx = preview.getContext('2d')
    if (ctx) ctx.drawImage(output.canvas, 0, 0, preview.width, preview.height)
  }, [hasPhoto, shape, zoom, pan, borderWidth, tape, caption])

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
  }, [])

  const loadPhoto = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('請選擇圖片檔案。')
      return
    }
    setError('')
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = url
      imageRef.current = image
      setPhotoName(file.name.replace(/\.[^.]+$/, ''))
      setPan({ x: 0, y: 0 })
      setZoom(1)
      setHasPhoto(true)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      setError('讀不到這張相片，試試另一張。')
    }
    image.src = url
  }

  const makeSticker = (): MadePhotoSticker | null => {
    const image = imageRef.current
    if (!image) return null
    const output = renderPhotoSticker(image, { shape, zoom, panX: pan.x, panY: pan.y, borderWidth, tape, caption })
    const { src, width, height } = photoStickerDataUrl(output)
    const shapeLabel = PHOTO_STICKER_SHAPES.find((item) => item.id === shape)?.label || '相片'
    const placedHeight = Math.round((PLACED_WIDTH * height) / width)
    return {
      src,
      name: caption.trim() || `${photoName || '我的相片'}・${shapeLabel}貼紙`,
      width: PLACED_WIDTH,
      height: placedHeight,
    }
  }

  const showFeedback = (kind: 'placed' | 'saved') => {
    setFeedback(kind)
    window.setTimeout(() => setFeedback((current) => (current === kind ? null : current)), 1600)
  }

  const onPreviewPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y }
  }
  const onPreviewPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const rect = event.currentTarget.getBoundingClientRect()
    const sensitivity = 2.4
    setPan({
      x: Math.min(1, Math.max(-1, drag.panX + ((event.clientX - drag.startX) / rect.width) * sensitivity)),
      y: Math.min(1, Math.max(-1, drag.panY + ((event.clientY - drag.startY) / rect.height) * sensitivity)),
    })
  }
  const endDrag = () => {
    dragRef.current = null
  }

  return (
    <section className="photo-sticker-section" aria-label="相片貼紙製作器">
      <div className="photo-sticker-head">
        <strong><Camera size={14} />用自己的相整貼紙</strong>
        <span>揀相、揀形狀，整成手帳貼紙</span>
      </div>

      <input
        ref={inputRef}
        hidden
        type="file"
        accept="image/*"
        onChange={(event) => {
          loadPhoto(event.target.files?.[0])
          event.currentTarget.value = ''
        }}
      />

      {!hasPhoto ? (
        <button type="button" className="photo-sticker-pick" onClick={() => inputRef.current?.click()}>
          <ImagePlus size={22} />
          <strong>揀一張相</strong>
          <small>手機相簿或電腦檔案都可以</small>
        </button>
      ) : (
        <>
          <div className="photo-sticker-preview-wrap">
            <canvas
              ref={previewRef}
              className="photo-sticker-preview"
              onPointerDown={onPreviewPointerDown}
              onPointerMove={onPreviewPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              aria-label="貼紙預覽，拖動可調整相片位置"
            />
            <span className="photo-sticker-hint">拖動預覽可移動相片取景</span>
          </div>

          <div className="photo-sticker-shapes" role="group" aria-label="貼紙形狀">
            {PHOTO_STICKER_SHAPES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={shape === item.id ? 'active' : ''}
                aria-pressed={shape === item.id}
                onClick={() => setShape(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="photo-sticker-slider">
            <span>縮放</span>
            <input
              type="range"
              min={1}
              max={2.5}
              step={0.01}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              aria-label="相片縮放"
            />
          </label>
          <label className="photo-sticker-slider">
            <span>白邊</span>
            <input
              type="range"
              min={0}
              max={36}
              step={2}
              value={borderWidth}
              disabled={shape === 'polaroid'}
              onChange={(event) => setBorderWidth(Number(event.target.value))}
              aria-label="白邊粗幼"
            />
          </label>

          <div className="photo-sticker-tapes" role="group" aria-label="和紙膠帶">
            {PHOTO_STICKER_TAPES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={tape === item.id ? 'active' : ''}
                aria-pressed={tape === item.id}
                title={item.label}
                onClick={() => setTape(item.id)}
              >
                <i style={{ background: item.color }} aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>

          {shape === 'polaroid' && (
            <input
              className="photo-sticker-caption"
              value={caption}
              maxLength={24}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="寫一句手寫字，例如：東京之旅 ♡"
              aria-label="即影即有 caption"
            />
          )}

          <div className="photo-sticker-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                const sticker = makeSticker()
                if (!sticker) return
                onPlace(sticker)
                showFeedback('placed')
              }}
            >
              {feedback === 'placed' ? <><Check size={15} />已貼上</> : <><Plus size={15} />貼到此頁</>}
            </button>
            <button
              type="button"
              className="button ghost"
              onClick={() => {
                const sticker = makeSticker()
                if (!sticker) return
                onSaveToLibrary(sticker)
                showFeedback('saved')
              }}
            >
              {feedback === 'saved' ? <><Check size={15} />已存入</> : '存入素材庫'}
            </button>
            <button type="button" className="button ghost" onClick={() => inputRef.current?.click()}>
              <RotateCcw size={14} />換相
            </button>
          </div>
        </>
      )}
      {error && <div className="sticker-warning">{error}</div>}
    </section>
  )
}
