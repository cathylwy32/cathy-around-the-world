/**
 * Photo sticker maker: turn the user's own photo into a journal-style
 * die-cut sticker, entirely on a client-side canvas (no new deps).
 * Shapes clip the photo, an optional white border gives the die-cut
 * look, washi tape can be stuck across the top, and the Polaroid
 * shape gets a white frame with a handwritten-style caption.
 * Output is a PNG/WebP data URL around 480-640px, kept small enough
 * for localStorage (target < 200KB).
 */

export type PhotoStickerShape = 'circle' | 'rounded' | 'arch' | 'heart' | 'star' | 'polaroid'
export type PhotoStickerTape = 'none' | 'pink-dots' | 'mint-stripes' | 'cream-grid' | 'sky-stars'

export const PHOTO_STICKER_SHAPES: Array<{ id: PhotoStickerShape; label: string }> = [
  { id: 'circle', label: '圓形' },
  { id: 'rounded', label: '圓角方形' },
  { id: 'arch', label: '拱門形' },
  { id: 'heart', label: '心形' },
  { id: 'star', label: '星形' },
  { id: 'polaroid', label: '即影即有' },
]

export const PHOTO_STICKER_TAPES: Array<{ id: PhotoStickerTape; label: string; color: string }> = [
  { id: 'none', label: '無膠帶', color: 'transparent' },
  { id: 'pink-dots', label: '粉紅波點', color: '#ffb7c5' },
  { id: 'mint-stripes', label: '薄荷條紋', color: '#9fe3c0' },
  { id: 'cream-grid', label: '奶油格仔', color: '#ffe9b8' },
  { id: 'sky-stars', label: '天空星星', color: '#b8dcff' },
]

/** Photo area size (before border/tape padding) per shape. */
export function photoAreaSize(shape: PhotoStickerShape): { width: number; height: number } {
  switch (shape) {
    case 'arch':
      return { width: 500, height: 620 }
    case 'polaroid':
      return { width: 500, height: 500 }
    case 'heart':
      return { width: 560, height: 520 }
    default:
      return { width: 560, height: 560 }
  }
}

export type CoverRect = { x: number; y: number; width: number; height: number }

/**
 * Where to draw the photo so it covers the shape box, given zoom
 * (>=1) and pan (-1..1 on each axis, fraction of the overflow).
 * Pure geometry, unit-testable without a canvas.
 */
export function coverRect(
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number,
  zoom: number,
  panX: number,
  panY: number,
): CoverRect {
  const scale = Math.max(boxWidth / imageWidth, boxHeight / imageHeight) * Math.max(1, zoom)
  const width = imageWidth * scale
  const height = imageHeight * scale
  const overflowX = Math.max(0, width - boxWidth)
  const overflowY = Math.max(0, height - boxHeight)
  const clampPan = (value: number) => Math.min(1, Math.max(-1, value))
  return {
    x: -overflowX / 2 + (clampPan(panX) * overflowX) / 2,
    y: -overflowY / 2 + (clampPan(panY) * overflowY) / 2,
    width,
    height,
  }
}

type PathContext = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'bezierCurveTo' | 'quadraticCurveTo' | 'arc' | 'closePath'
>

/** Trace a shape outline inside the given box. */
export function traceShapePath(
  ctx: PathContext,
  shape: PhotoStickerShape,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  ctx.beginPath()
  switch (shape) {
    case 'circle': {
      ctx.arc(x + width / 2, y + height / 2, Math.min(width, height) / 2, 0, Math.PI * 2)
      break
    }
    case 'rounded':
    case 'polaroid': {
      const r = Math.min(width, height) * 0.12
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + width - r, y)
      ctx.quadraticCurveTo(x + width, y, x + width, y + r)
      ctx.lineTo(x + width, y + height - r)
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
      ctx.lineTo(x + r, y + height)
      ctx.quadraticCurveTo(x, y + height, x, y + height - r)
      ctx.lineTo(x, y + r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      break
    }
    case 'arch': {
      const r = width / 2
      ctx.moveTo(x, y + height)
      ctx.lineTo(x, y + r)
      ctx.arc(x + r, y + r, r, Math.PI, 0)
      ctx.lineTo(x + width, y + height)
      ctx.closePath()
      break
    }
    case 'heart': {
      // Classic bezier heart, slightly plump for a sticker feel.
      const top = y + height * 0.28
      ctx.moveTo(x + width / 2, y + height * 0.96)
      ctx.bezierCurveTo(x + width * 0.02, y + height * 0.62, x + width * 0.02, top, x + width * 0.26, y + height * 0.08)
      ctx.bezierCurveTo(x + width * 0.4, y - height * 0.02, x + width / 2, y + height * 0.1, x + width / 2, top)
      ctx.bezierCurveTo(x + width / 2, y + height * 0.1, x + width * 0.6, y - height * 0.02, x + width * 0.74, y + height * 0.08)
      ctx.bezierCurveTo(x + width * 0.98, top, x + width * 0.98, y + height * 0.62, x + width / 2, y + height * 0.96)
      ctx.closePath()
      break
    }
    case 'star': {
      const cx = x + width / 2
      const cy = y + height / 2
      const outer = Math.min(width, height) / 2
      const inner = outer * 0.52
      for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? outer : inner
        const angle = -Math.PI / 2 + (i * Math.PI) / 5
        const px = cx + Math.cos(angle) * radius
        const py = cy + Math.sin(angle) * radius
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
  }
  ctx.closePath()
}

function drawTape(
  ctx: CanvasRenderingContext2D,
  tape: PhotoStickerTape,
  centerX: number,
  topY: number,
  width: number,
) {
  if (tape === 'none') return
  const tapeWidth = width * 0.46
  const tapeHeight = Math.max(34, width * 0.11)
  ctx.save()
  ctx.translate(centerX, topY + tapeHeight / 2)
  ctx.rotate((-4 * Math.PI) / 180)
  ctx.globalAlpha = 0.78
  const colors: Record<Exclude<PhotoStickerTape, 'none'>, string> = {
    'pink-dots': '#ffb7c5',
    'mint-stripes': '#9fe3c0',
    'cream-grid': '#ffe9b8',
    'sky-stars': '#b8dcff',
  }
  ctx.fillStyle = colors[tape]
  ctx.fillRect(-tapeWidth / 2, -tapeHeight / 2, tapeWidth, tapeHeight)
  ctx.beginPath()
  ctx.rect(-tapeWidth / 2, -tapeHeight / 2, tapeWidth, tapeHeight)
  ctx.clip()
  ctx.globalAlpha = 0.55
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#ffffff'
  if (tape === 'pink-dots') {
    for (let px = -tapeWidth / 2 + 14; px < tapeWidth / 2; px += 34) {
      for (let py = -tapeHeight / 2 + 12; py < tapeHeight / 2; py += 26) {
        ctx.beginPath()
        ctx.arc(px + ((py / 26) % 2) * 12, py, 5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (tape === 'mint-stripes') {
    ctx.lineWidth = 7
    for (let px = -tapeWidth / 2 - tapeHeight; px < tapeWidth / 2; px += 30) {
      ctx.beginPath()
      ctx.moveTo(px, tapeHeight / 2)
      ctx.lineTo(px + tapeHeight, -tapeHeight / 2)
      ctx.stroke()
    }
  } else if (tape === 'cream-grid') {
    ctx.lineWidth = 2.5
    for (let px = -tapeWidth / 2; px < tapeWidth / 2; px += 24) {
      ctx.beginPath()
      ctx.moveTo(px, -tapeHeight / 2)
      ctx.lineTo(px, tapeHeight / 2)
      ctx.stroke()
    }
    for (let py = -tapeHeight / 2; py < tapeHeight / 2; py += 24) {
      ctx.beginPath()
      ctx.moveTo(-tapeWidth / 2, py)
      ctx.lineTo(tapeWidth / 2, py)
      ctx.stroke()
    }
  } else {
    for (let px = -tapeWidth / 2 + 18; px < tapeWidth / 2; px += 44) {
      const py = ((px / 44) % 2 === 0 ? -1 : 1) * tapeHeight * 0.18
      ctx.beginPath()
      for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? 9 : 4
        const angle = -Math.PI / 2 + (i * Math.PI) / 5
        const sx = px + Math.cos(angle) * radius
        const sy = py + Math.sin(angle) * radius
        if (i === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      }
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}

export type PhotoStickerOptions = {
  shape: PhotoStickerShape
  zoom: number
  panX: number
  panY: number
  /** White die-cut border width in output pixels (0 = none). */
  borderWidth: number
  tape: PhotoStickerTape
  caption: string
}

export type PhotoStickerOutput = { canvas: HTMLCanvasElement; width: number; height: number }

/** Compose the sticker onto a fresh canvas (also used for preview). */
export function renderPhotoSticker(
  image: CanvasImageSource & { width: number; height: number },
  options: PhotoStickerOptions,
): PhotoStickerOutput {
  const { shape, zoom, panX, panY, borderWidth, tape, caption } = options
  const area = photoAreaSize(shape)
  const isPolaroid = shape === 'polaroid'
  const frameSide = isPolaroid ? 34 : 0
  const frameTop = isPolaroid ? 34 : 0
  const frameBottom = isPolaroid ? 118 : 0
  const pad = Math.max(borderWidth, tape !== 'none' ? 30 : 8) + 6
  const width = area.width + frameSide * 2 + pad * 2
  const height = area.height + frameTop + frameBottom + pad * 2
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return { canvas, width, height }

  const frameX = pad
  const frameY = pad
  const photoX = frameX + frameSide
  const photoY = frameY + frameTop

  if (isPolaroid) {
    // White instant-photo frame with a soft edge.
    ctx.save()
    traceShapePath(ctx, 'rounded', frameX, frameY, area.width + frameSide * 2, area.height + frameTop + frameBottom)
    ctx.fillStyle = '#fffdf9'
    ctx.fill()
    ctx.strokeStyle = 'rgba(37,42,43,0.10)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }

  // Photo clipped to the shape.
  ctx.save()
  traceShapePath(ctx, isPolaroid ? 'rounded' : shape, photoX, photoY, area.width, area.height)
  ctx.clip()
  const rect = coverRect(image.width, image.height, area.width, area.height, zoom, panX, panY)
  ctx.drawImage(image, photoX + rect.x, photoY + rect.y, rect.width, rect.height)
  ctx.restore()

  // Die-cut white border around the shape.
  if (borderWidth > 0 && !isPolaroid) {
    ctx.save()
    traceShapePath(ctx, shape, photoX, photoY, area.width, area.height)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = borderWidth * 2
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.restore()
  }

  if (isPolaroid && caption.trim()) {
    ctx.save()
    ctx.fillStyle = '#4a4238'
    ctx.font = '44px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(caption.trim().slice(0, 24), width / 2, frameY + frameTop + area.height + frameBottom / 2 + 4, area.width)
    ctx.restore()
  }

  drawTape(ctx, tape, width / 2, Math.max(0, frameY - 14), area.width)
  return { canvas, width, height }
}

/**
 * Export as a data URL, preferring WebP and stepping quality/size
 * down until it is comfortably small for localStorage (< ~200KB).
 */
export function photoStickerDataUrl(output: PhotoStickerOutput): { src: string; width: number; height: number } {
  const MAX_BYTES = 200_000
  let { canvas } = output
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const quality = 0.86 - attempt * 0.12
    const webp = canvas.toDataURL('image/webp', quality)
    const src = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
    if (src.length <= MAX_BYTES || attempt === 3) {
      return { src, width: canvas.width, height: canvas.height }
    }
    const scaled = document.createElement('canvas')
    scaled.width = Math.round(canvas.width * 0.82)
    scaled.height = Math.round(canvas.height * 0.82)
    const ctx = scaled.getContext('2d')
    if (!ctx) return { src, width: canvas.width, height: canvas.height }
    ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height)
    canvas = scaled
  }
  return { src: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}
