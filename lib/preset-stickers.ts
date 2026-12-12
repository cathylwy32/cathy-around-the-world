// 內置手帳貼紙庫：大部分以 inline SVG 生成 data URL，唔需要外部圖片；
// 「豆豆」「潮偉」「豆豆×潮偉」同「日系插畫」分類係插畫圖檔，分別放喺
// public/stickers/cat/、chiuwai/、duo/ 同 japan/（WebP 內容包喺 SVG
// 檔入面，方便經 GitHub
// connector 以文字檔推送），
// src 用公開路徑引用（貼上頁面時 store 只保存路徑字串，一樣細）。
// 每張都係細檔案，貼好多張都唔會輕易爆 localStorage；
// 只有真正貼咗上頁面嗰張先會經 store 保存，成個庫唔會塞入 localStorage。

export type PresetStickerCategory = 'cat' | 'chiuwai' | 'duo' | 'japan' | 'travel' | 'tape' | 'stamp' | 'cute' | 'food'

export type PresetSticker = {
  id: string
  name: string
  category: PresetStickerCategory
  src: string
  width: number
  height: number
}

export const PRESET_STICKER_CATEGORIES: { id: PresetStickerCategory; label: string }[] = [
  { id: 'cat', label: '豆豆' },
  { id: 'chiuwai', label: '潮偉' },
  { id: 'duo', label: '豆豆×潮偉' },
  { id: 'japan', label: '日系插畫' },
  { id: 'travel', label: '旅行' },
  { id: 'tape', label: '和紙膠帶' },
  { id: 'stamp', label: '印章標籤' },
  { id: 'cute', label: '可愛圖案' },
  { id: 'food', label: '美食' },
]

// 配合現有 palette 嘅柔和手帳配色
const RED = '#bc002d'
const PINK = '#ffb7c5'
const PINK_D = '#f27d9d'
const MINT = '#7fd1ae'
const MINT_D = '#00a86b'
const CREAM = '#fff6e8'
const ORANGE = '#ee8b42'
const BLUE = '#7db3e8'
const PURPLE = '#b79ce0'
const YELLOW = '#ffd66e'
const INK = '#3a4145'
const BROWN = '#a9744f'

// 白邊（die-cut 貼紙感）：粗白描邊 + paint-order，令描邊喺填色後面
const O = 'stroke="#ffffff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"'
const FONT = "'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif"

function svg(width: number, height: number, body: string): string {
  // 陰影交俾 CSS drop-shadow（見 .global-sticker img），SVG 本身唔用 filter，
  // 避免部分渲染器對 filter + 描邊/文字出怪影，亦令檔案更細。
  const markup =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
}

function preset(
  id: string,
  name: string,
  category: PresetStickerCategory,
  width: number,
  height: number,
  body: string,
  viewWidth = width,
  viewHeight = height,
): PresetSticker {
  return { id: `preset-${id}`, name, category, src: svg(viewWidth, viewHeight, body), width, height }
}

// ---- 共用小圖形 -----------------------------------------------------------

function heart(cx: number, cy: number, scale: number, fill: string, outline = true): string {
  return `<path transform="translate(${cx} ${cy}) scale(${scale})" d="M0 30 C-40 -2 -24 -36 0 -17 C24 -36 40 -2 0 30 Z" fill="${fill}" ${outline ? O : ''}/>`
}

function star(cx: number, cy: number, r: number, fill: string, outline = true): string {
  const points: string[] = []
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.48
    const angle = (Math.PI / 5) * i - Math.PI / 2
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`)
  }
  return `<polygon points="${points.join(' ')}" fill="${fill}" ${outline ? O : ''}/>`
}

function sparkle(cx: number, cy: number, s: number, fill: string): string {
  return `<path transform="translate(${cx} ${cy})" d="M0 ${-s} Q${s * 0.18} ${-s * 0.18} ${s} 0 Q${s * 0.18} ${s * 0.18} 0 ${s} Q${-s * 0.18} ${s * 0.18} ${-s} 0 Q${-s * 0.18} ${-s * 0.18} 0 ${-s} Z" fill="${fill}"/>`
}

function flower(cx: number, cy: number, r: number, petal: string, center: string, petals = 5, outline = true): string {
  let body = ''
  for (let i = 0; i < petals; i += 1) {
    const angle = (360 / petals) * i
    body += `<ellipse cx="${cx}" cy="${cy - r * 0.62}" rx="${r * 0.42}" ry="${r * 0.66}" fill="${petal}" ${outline ? O : ''} transform="rotate(${angle} ${cx} ${cy})"/>`
  }
  return body + `<circle cx="${cx}" cy="${cy}" r="${r * 0.34}" fill="${center}"/>`
}

function face(cx: number, cy: number, gap = 11, color = INK): string {
  return (
    `<circle cx="${cx - gap}" cy="${cy}" r="3" fill="${color}"/><circle cx="${cx + gap}" cy="${cy}" r="3" fill="${color}"/>` +
    `<path d="M${cx - 6} ${cy + 6} Q${cx} ${cy + 12} ${cx + 6} ${cy + 6}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>`
  )
}

function blush(cx: number, cy: number, gap = 19): string {
  return `<ellipse cx="${cx - gap}" cy="${cy}" rx="6" ry="3.6" fill="${PINK_D}" opacity="0.55"/><ellipse cx="${cx + gap}" cy="${cy}" rx="6" ry="3.6" fill="${PINK_D}" opacity="0.55"/>`
}

function text(x: number, y: number, value: string, size: number, fill: string, weight = 700, spacing = 0): string {
  return `<text x="${x}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}" fill="${fill}">${value}</text>`
}

// ---- 和紙膠帶 -------------------------------------------------------------

function tapePattern(kind: string, color: string): string {
  let body = ''
  if (kind === 'dots') {
    for (let x = 18; x < 240; x += 34) for (let y = 14; y < 64; y += 22) body += `<circle cx="${x + (y > 30 ? 14 : 0)}" cy="${y}" r="5" fill="${color}" opacity="0.75"/>`
  } else if (kind === 'stripes') {
    for (let x = -40; x < 260; x += 30) body += `<path d="M${x} 66 L${x + 34} -2 L${x + 48} -2 L${x + 14} 66 Z" fill="${color}" opacity="0.55"/>`
  } else if (kind === 'checks') {
    for (let x = 0; x < 240; x += 24) body += `<rect x="${x}" y="0" width="12" height="64" fill="${color}" opacity="0.35"/>`
    for (let y = 0; y < 64; y += 24) body += `<rect x="0" y="${y}" width="240" height="12" fill="${color}" opacity="0.35"/>`
  } else if (kind === 'stars') {
    for (let x = 26; x < 240; x += 48) body += star(x, 20, 9, color, false) + star(x + 22, 46, 7, color, false)
  } else if (kind === 'hearts') {
    for (let x = 28; x < 240; x += 50) body += heart(x, 20, 0.34, color, false) + heart(x + 24, 46, 0.26, color, false)
  } else if (kind === 'sakura') {
    // 用 <use> 重用同一朵花，唔使每朵重複寫五塊花瓣，檔案細好多
    body += `<defs><g id="sf">${flower(0, 0, 13, color, '#fff', 5, false)}</g></defs>`
    for (let x = 30; x < 240; x += 56) {
      body += `<use href="#sf" transform="translate(${x} 22)"/><use href="#sf" transform="translate(${x + 28} 46) scale(0.75)"/>`
    }
  } else if (kind === 'zigzag') {
    for (const y of [16, 34, 52]) {
      let points = ''
      for (let x = 0; x <= 240; x += 20) points += `${x},${y + ((x / 20) % 2 === 0 ? -6 : 6)} `
      body += `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" opacity="0.7"/>`
    }
  } else if (kind === 'grid') {
    for (let x = 0; x <= 240; x += 18) body += `<line x1="${x}" y1="0" x2="${x}" y2="64" stroke="${color}" stroke-width="1.6" opacity="0.55"/>`
    for (let y = 0; y <= 64; y += 18) body += `<line x1="0" y1="${y}" x2="240" y2="${y}" stroke="${color}" stroke-width="1.6" opacity="0.55"/>`
  } else if (kind === 'rainbow') {
    const colors = [RED, ORANGE, YELLOW, MINT_D, BLUE, PURPLE]
    colors.forEach((c, i) => {
      body += `<rect x="0" y="${4 + i * 9.4}" width="240" height="9.4" fill="${c}" opacity="0.75"/>`
    })
  }
  return body
}

function tape(id: string, name: string, bg: string, kind: string, patternColor: string): PresetSticker {
  const shape = 'M10 5 L230 5 L224 17 L233 29 L224 41 L230 59 L10 59 L16 45 L7 32 L16 19 Z'
  const body =
    `<defs><clipPath id="c"><path d="${shape}"/></clipPath></defs>` +
    `<path d="${shape}" fill="${bg}" opacity="0.94" ${O}/>` +
    `<g clip-path="url(#c)">${tapePattern(kind, patternColor)}</g>`
  return preset(id, name, 'tape', 190, 52, body, 240, 64)
}

// ---- 郵戳 / 文字標籤 ------------------------------------------------------

function cityStamp(id: string, city: string, name: string, color: string, square = false): PresetSticker {
  const ring = square
    ? `<rect x="14" y="14" width="92" height="92" rx="10" fill="none" stroke="${color}" stroke-width="3.4"/><rect x="22" y="22" width="76" height="76" rx="7" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="4 4"/>`
    : `<circle cx="60" cy="60" r="47" fill="none" stroke="${color}" stroke-width="3.4"/><circle cx="60" cy="60" r="39" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="4 4"/>`
  const body =
    `<g transform="rotate(-8 60 60)" opacity="0.92">${ring}` +
    star(60, 38, 7, color, false) +
    text(60, 66, city, city.length > 7 ? 12 : 17, color, 800, city.length > 7 ? 0.4 : 1.5) +
    `<line x1="36" y1="74" x2="84" y2="74" stroke="${color}" stroke-width="1.6"/>` +
    text(60, 88, 'TRAVEL LOG', 8.5, color, 600, 2.4) +
    `</g>`
  return preset(id, name, 'stamp', 112, 112, body, 120, 120)
}

function label(id: string, name: string, value: string, bg: string, fg: string, kind: 'pill' | 'ribbon' | 'bubble' | 'tag' = 'pill'): PresetSticker {
  let shape = ''
  if (kind === 'ribbon') {
    shape = `<path d="M14 22 L166 22 L156 45 L166 68 L14 68 L24 45 Z" fill="${bg}" ${O}/>`
  } else if (kind === 'bubble') {
    shape = `<path d="M18 14 L162 14 Q172 14 172 26 L172 58 Q172 70 160 70 L78 70 L58 86 L60 70 L18 70 Q8 70 8 58 L8 26 Q8 14 18 14 Z" fill="${bg}" ${O}/>`
  } else if (kind === 'tag') {
    shape = `<path d="M34 16 L164 16 Q172 16 172 26 L172 64 Q172 74 162 74 L34 74 L12 45 Z" fill="${bg}" ${O}/><circle cx="36" cy="45" r="6" fill="#ffffff"/>`
  } else {
    shape = `<rect x="10" y="18" width="160" height="54" rx="27" fill="${bg}" ${O}/>`
  }
  const size = value.length > 6 ? 21 : value.length > 4 ? 25 : 29
  const body = shape + text(kind === 'tag' ? 102 : 90, 56, value, size, fg, 800, 1)
  return preset(id, name, 'stamp', 152, 76, body, 180, 90)
}

// ---- 豆豆（Cathy 隻貓，塗鴉風圖檔） -----------------------------------------

function catSticker(slug: string, name: string, width: number, height: number): PresetSticker {
  return { id: `preset-cat-${slug}`, name, category: 'cat', src: `/stickers/cat/${slug}.svg`, width, height }
}

// ---- 潮偉（男朋友隻貓，惡版塗鴉風圖檔） -------------------------------------

function chiuwaiSticker(slug: string, name: string, width: number, height: number): PresetSticker {
  return { id: `preset-chiuwai-${slug}`, name, category: 'chiuwai', src: `/stickers/chiuwai/${slug}.svg`, width, height }
}

// ---- 豆豆×潮偉合體篇 ---------------------------------------------------------

function duoSticker(slug: string, name: string, width: number, height: number): PresetSticker {
  return { id: `preset-duo-${slug}`, name, category: 'duo', src: `/stickers/duo/${slug}.svg`, width, height }
}

// ---- 日系插畫（水彩圖檔） ---------------------------------------------------

function japanSticker(slug: string, name: string, width: number, height: number): PresetSticker {
  return { id: `preset-${slug}`, name, category: 'japan', src: `/stickers/japan/${slug}.svg`, width, height }
}

// ---- 貼紙清單 -------------------------------------------------------------

export const PRESET_STICKERS: PresetSticker[] = [
  // 豆豆・旅行篇
  catSticker('depart', '豆豆・旅行・出發啦', 160, 137),
  catSticker('photo', '豆豆・旅行・影相啦', 160, 180),
  catSticker('shinkansen', '豆豆・旅行・坐新幹線', 160, 160),
  catSticker('yummy', '豆豆・旅行・好好味', 160, 165),
  catSticker('shopping', '豆豆・旅行・買買買', 160, 142),
  catSticker('lost', '豆豆・旅行・迷路喇', 160, 163),
  catSticker('onsen', '豆豆・旅行・浸溫泉', 160, 164),
  catSticker('tired', '豆豆・旅行・攰死喇', 160, 117),
  catSticker('sakura', '豆豆・旅行・櫻花', 160, 175),
  catSticker('boarding', '豆豆・旅行・登機啦', 160, 156),
  catSticker('takoyaki', '豆豆・旅行・章魚燒', 160, 158),
  catSticker('home-sleep', '豆豆・旅行・返屋企瞓', 160, 140),

  // 豆豆・日常篇
  catSticker('daily-morning', '豆豆・日常・早晨', 160, 156),
  catSticker('daily-goodnight', '豆豆・日常・晚安', 160, 160),
  catSticker('daily-hungry', '豆豆・日常・肚餓', 160, 170),
  catSticker('daily-belly', '豆豆・日常・摸摸', 160, 158),
  catSticker('daily-ignore', '豆豆・日常・唔理你', 160, 186),
  catSticker('daily-what', '豆豆・日常・咩事', 160, 193),
  catSticker('daily-let-me-out', '豆豆・日常・放我出去', 160, 163),
  catSticker('daily-box', '豆豆・日常・啱啱好', 160, 165),
  catSticker('daily-not-me', '豆豆・日常・唔關我事', 160, 142),
  catSticker('daily-love', '豆豆・日常・愛你', 160, 209),
  catSticker('daily-laugh', '豆豆・日常・哈哈哈', 160, 179),
  catSticker('daily-bye', '豆豆・日常・拜拜', 160, 190),

  // 潮偉・旅行篇（惡版）
  chiuwaiSticker('depart', '潮偉・旅行・出發啦', 160, 143),
  chiuwaiSticker('photo', '潮偉・旅行・影相啦', 160, 176),
  chiuwaiSticker('shinkansen', '潮偉・旅行・坐新幹線', 160, 156),
  chiuwaiSticker('yummy', '潮偉・旅行・好好味', 160, 162),
  chiuwaiSticker('shopping', '潮偉・旅行・買買買', 160, 154),
  chiuwaiSticker('lost', '潮偉・旅行・迷路喇', 160, 173),
  chiuwaiSticker('onsen', '潮偉・旅行・浸溫泉', 160, 163),
  chiuwaiSticker('tired', '潮偉・旅行・攰死喇', 160, 125),
  chiuwaiSticker('sakura', '潮偉・旅行・櫻花', 160, 174),
  chiuwaiSticker('boarding', '潮偉・旅行・登機啦', 160, 146),
  chiuwaiSticker('takoyaki', '潮偉・旅行・章魚燒', 160, 159),
  chiuwaiSticker('home-sleep', '潮偉・旅行・返屋企瞓', 160, 138),

  // 豆豆×潮偉合體篇
  duoSticker('depart', '豆豆×潮偉・一齊出發', 160, 150),
  duoSticker('photo', '豆豆×潮偉・影相啦', 160, 149),
  duoSticker('nap', '豆豆×潮偉・瞓陣先', 160, 158),
  duoSticker('yummy', '豆豆×潮偉・好好味', 160, 151),
  duoSticker('sakura', '豆豆×潮偉・櫻花', 160, 155),
  duoSticker('onsen', '豆豆×潮偉・浸溫泉', 160, 154),
  duoSticker('ignore', '豆豆×潮偉・唔理你', 160, 150),
  duoSticker('mine', '豆豆×潮偉・我嘅', 160, 155),
  duoSticker('dinner', '豆豆×潮偉・開飯', 160, 155),
  duoSticker('love', '豆豆×潮偉・愛你', 160, 142),
  duoSticker('laugh', '豆豆×潮偉・哈哈哈', 160, 137),
  duoSticker('bye', '豆豆×潮偉・拜拜', 160, 138),

  // 日系插畫
  japanSticker('maneki-neko', '招財貓', 136, 170),
  japanSticker('mt-fuji', '富士山櫻花', 144, 170),
  japanSticker('torii', '鳥居', 152, 167),
  japanSticker('daruma', '達摩', 132, 171),
  japanSticker('dango', '三色糰子', 126, 178),
  japanSticker('matcha-icecream', '抹茶雪糕', 122, 178),
  japanSticker('taiyaki', '鯛魚燒', 160, 152),
  japanSticker('onigiri', '飯糰', 152, 158),
  japanSticker('shinkansen', '新幹線', 160, 149),
  japanSticker('onsen', '溫泉木桶', 146, 169),
  japanSticker('shiba', '柴犬', 136, 169),
  japanSticker('omamori', '開運御守', 142, 167),

  // 旅行
  preset('plane', '飛機', 'travel', 128, 104,
    `<path d="M12 78 Q56 42 102 28 Q116 24 111 36 Q88 62 46 84 L32 100 L25 84 L11 88 Z" fill="#ffffff" ${O}/>` +
    `<path d="M52 62 L34 88 L50 86 L66 66 Z" fill="${PINK}"/><path d="M18 76 L6 62 L20 60 L30 72 Z" fill="${RED}"/>` +
    `<circle cx="86" cy="42" r="4" fill="${BLUE}"/><circle cx="72" cy="50" r="4" fill="${BLUE}"/><circle cx="58" cy="58" r="4" fill="${BLUE}"/>` +
    sparkle(104, 78, 9, YELLOW), 120, 108),
  preset('camera', '相機', 'travel', 122, 104,
    `<rect x="38" y="18" width="44" height="18" rx="7" fill="${INK}" ${O}/>` +
    `<rect x="12" y="32" width="96" height="66" rx="14" fill="${PINK}" ${O}/>` +
    `<rect x="12" y="32" width="96" height="16" rx="8" fill="${CREAM}"/>` +
    `<circle cx="60" cy="68" r="21" fill="#ffffff"/><circle cx="60" cy="68" r="15" fill="${INK}"/><circle cx="60" cy="68" r="8" fill="${BLUE}"/><circle cx="55" cy="63" r="3" fill="#ffffff"/>` +
    `<circle cx="94" cy="56" r="5" fill="${YELLOW}"/>` + heart(26, 82, 0.3, RED, false), 120, 112),
  preset('suitcase', '行李箱', 'travel', 104, 122,
    `<path d="M42 30 L42 16 Q42 8 52 8 L68 8 Q78 8 78 16 L78 30" fill="none" stroke="${BROWN}" stroke-width="7" stroke-linecap="round"/>` +
    `<rect x="22" y="28" width="76" height="78" rx="14" fill="${MINT}" ${O}/>` +
    `<rect x="22" y="56" width="76" height="10" fill="#ffffff" opacity="0.65"/>` +
    `<line x1="42" y1="28" x2="42" y2="106" stroke="${MINT_D}" stroke-width="5"/><line x1="78" y1="28" x2="78" y2="106" stroke="${MINT_D}" stroke-width="5"/>` +
    star(60, 84, 11, YELLOW, false) + `<circle cx="36" cy="112" r="6" fill="${INK}"/><circle cx="84" cy="112" r="6" fill="${INK}"/>`, 120, 122),
  preset('pin', '地圖圖釘', 'travel', 92, 118,
    `<path d="M60 112 C60 112 20 72 20 44 A40 40 0 1 1 100 44 C100 72 60 112 60 112 Z" fill="${RED}" ${O}/>` +
    `<circle cx="60" cy="45" r="22" fill="#ffffff"/>` + heart(60, 46, 0.52, PINK_D, false), 120, 120),
  preset('passport', '護照', 'travel', 96, 122,
    `<rect x="24" y="8" width="72" height="104" rx="10" fill="#35507a" ${O}/>` +
    `<rect x="24" y="8" width="12" height="104" rx="6" fill="#2a4066"/>` +
    `<circle cx="64" cy="46" r="17" fill="none" stroke="${YELLOW}" stroke-width="3"/>` +
    `<ellipse cx="64" cy="46" rx="8" ry="17" fill="none" stroke="${YELLOW}" stroke-width="2"/><line x1="47" y1="46" x2="81" y2="46" stroke="${YELLOW}" stroke-width="2"/>` +
    text(63, 84, 'PASSPORT', 10, YELLOW, 700, 0.8) +
    `<line x1="46" y1="94" x2="82" y2="94" stroke="${YELLOW}" stroke-width="2.4"/>`, 120, 120),
  preset('boarding', '登機證', 'travel', 168, 92,
    `<rect x="8" y="14" width="164" height="72" rx="12" fill="#ffffff" ${O}/>` +
    `<path d="M8 26 Q8 14 20 14 L118 14 L118 86 L20 86 Q8 86 8 74 Z" fill="${CREAM}"/>` +
    `<line x1="118" y1="16" x2="118" y2="84" stroke="#d8c9ae" stroke-width="2.4" stroke-dasharray="5 5"/>` +
    text(38, 42, 'HKG', 19, RED, 800) + text(88, 42, 'TYO', 19, INK, 800) +
    `<path d="M52 36 L74 36" stroke="${PINK_D}" stroke-width="2.6" stroke-dasharray="4 4" stroke-linecap="round"/>` +
    `<rect x="24" y="56" width="76" height="7" rx="3.5" fill="#e3d9c8"/><rect x="24" y="69" width="52" height="7" rx="3.5" fill="#e3d9c8"/>` +
    [130, 138, 144, 154, 160].map((x) => `<rect x="${x}" y="30" width="3.4" height="40" fill="${INK}"/>`).join(''), 180, 100),
  preset('globe', '地球', 'travel', 112, 122,
    `<circle cx="60" cy="54" r="42" fill="${BLUE}" ${O}/>` +
    `<path d="M30 38 Q46 24 58 34 Q50 48 36 50 Q26 48 30 38 Z" fill="${MINT}"/>` +
    `<path d="M66 58 Q84 50 92 64 Q86 80 70 78 Q60 70 66 58 Z" fill="${MINT}"/>` +
    `<path d="M44 72 Q56 68 58 78 Q50 88 42 82 Q38 76 44 72 Z" fill="${MINT}"/>` +
    `<path d="M28 102 Q60 90 92 102" fill="none" stroke="${BROWN}" stroke-width="6" stroke-linecap="round"/>` +
    `<line x1="60" y1="96" x2="60" y2="106" stroke="${BROWN}" stroke-width="6" stroke-linecap="round"/>` +
    `<rect x="40" y="106" width="40" height="7" rx="3.5" fill="${BROWN}"/>`, 120, 120),
  preset('compass', '指南針', 'travel', 112, 112,
    `<circle cx="60" cy="60" r="48" fill="${CREAM}" ${O}/>` +
    `<circle cx="60" cy="60" r="40" fill="none" stroke="#e0cfa8" stroke-width="2.4"/>` +
    text(60, 30, 'N', 15, RED, 800) +
    `<polygon points="60,30 70,60 60,70 50,60" fill="${RED}"/><polygon points="60,90 50,60 60,50 70,60" fill="#b9c4c2"/>` +
    `<circle cx="60" cy="60" r="6" fill="${INK}"/>`, 120, 120),
  preset('sunglasses', '太陽眼鏡', 'travel', 150, 84,
    `<path d="M14 34 L40 26 M106 26 L132 34" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `<rect x="16" y="28" width="48" height="40" rx="16" fill="${INK}" ${O}/>` +
    `<rect x="82" y="28" width="48" height="40" rx="16" fill="${INK}" ${O}/>` +
    `<path d="M64 38 Q73 30 82 38" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M26 58 L42 36 M92 58 L108 36" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.75"/>`, 146, 84),
  preset('hat', '旅行帽', 'travel', 136, 92,
    `<ellipse cx="66" cy="76" rx="58" ry="15" fill="${YELLOW}" ${O}/>` +
    `<path d="M34 74 Q36 30 66 28 Q96 30 98 74 Q66 84 34 74 Z" fill="#ffe29a" ${O}/>` +
    `<path d="M35 64 Q66 74 97 64 L98 74 Q66 84 34 74 Z" fill="${PINK_D}"/>` +
    flower(96, 58, 13, PINK, '#ffffff'), 132, 96),
  preset('train', '火車', 'travel', 112, 118,
    `<rect x="24" y="12" width="72" height="82" rx="18" fill="${BLUE}" ${O}/>` +
    `<rect x="34" y="24" width="52" height="30" rx="9" fill="#eaf5ff"/>` +
    `<line x1="60" y1="24" x2="60" y2="54" stroke="${BLUE}" stroke-width="4"/>` +
    `<rect x="24" y="62" width="72" height="10" fill="#ffffff" opacity="0.8"/>` +
    `<circle cx="40" cy="84" r="6" fill="${YELLOW}"/><circle cx="80" cy="84" r="6" fill="${YELLOW}"/>` +
    `<path d="M36 94 L24 112 M84 94 L96 112 M30 104 L90 104" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`, 120, 120),
  preset('backpack', '背囊', 'travel', 104, 118,
    `<path d="M44 22 Q60 6 76 22" fill="none" stroke="${BROWN}" stroke-width="7" stroke-linecap="round"/>` +
    `<rect x="26" y="20" width="68" height="88" rx="24" fill="${ORANGE}" ${O}/>` +
    `<path d="M26 48 Q60 36 94 48 L94 34 Q94 20 80 20 L40 20 Q26 20 26 34 Z" fill="#f6a55c"/>` +
    `<rect x="42" y="62" width="36" height="32" rx="12" fill="${CREAM}"/>` +
    heart(60, 79, 0.42, RED, false), 120, 118),
  preset('map', '地圖', 'travel', 132, 104,
    `<path d="M14 24 L46 14 L78 24 L110 14 L110 92 L78 102 L46 92 L14 102 Z" fill="${CREAM}" ${O}/>` +
    `<path d="M46 14 L46 92 M78 24 L78 102" stroke="#e0cfa8" stroke-width="3"/>` +
    `<path d="M26 82 Q44 58 58 64 Q76 72 88 40" fill="none" stroke="${RED}" stroke-width="3.4" stroke-dasharray="6 6" stroke-linecap="round"/>` +
    `<path d="M88 52 C88 52 74 38 74 29 A14 14 0 1 1 102 29 C102 38 88 52 88 52 Z" fill="${RED}"/><circle cx="88" cy="29" r="6" fill="#ffffff"/>` +
    `<circle cx="26" cy="82" r="6" fill="${MINT_D}"/>`, 124, 114),
  preset('ticket', '門票', 'travel', 160, 88,
    `<path d="M14 22 L146 22 Q154 22 154 32 L154 44 A10 10 0 0 0 154 64 L154 76 Q154 86 144 86 L14 86 Q6 86 6 76 L6 64 A10 10 0 0 0 6 44 L6 32 Q6 22 14 22 Z" fill="${PURPLE}" ${O}/>` +
    star(42, 54, 17, YELLOW, false) +
    text(102, 50, 'TICKET', 17, '#ffffff', 800, 2) +
    `<rect x="76" y="60" width="54" height="7" rx="3.5" fill="#ffffff" opacity="0.65"/>`, 160, 108),

  // 和紙膠帶
  tape('tape-pink-dots', '粉紅波點膠帶', PINK, 'dots', '#ffffff'),
  tape('tape-mint-stripes', '薄荷條紋膠帶', '#c9ecd9', 'stripes', MINT_D),
  tape('tape-cream-checks', '奶油格仔膠帶', '#ffe9bd', 'checks', ORANGE),
  tape('tape-blue-stars', '藍色星星膠帶', '#cfe6fb', 'stars', '#ffffff'),
  tape('tape-red-hearts', '紅色心心膠帶', '#ffd9e1', 'hearts', RED),
  tape('tape-sakura', '櫻花膠帶', '#fff0f4', 'sakura', PINK),
  tape('tape-purple-zigzag', '紫色鋸齒膠帶', '#e6dcfa', 'zigzag', PURPLE),
  tape('tape-grid', '方格紙膠帶', '#ffffff', 'grid', '#b9c4c2'),
  tape('tape-rainbow', '彩虹膠帶', '#ffffff', 'rainbow', '#ffffff'),
  tape('tape-yellow-dots', '黃色波點膠帶', YELLOW, 'dots', '#ffffff'),
  tape('tape-gingham', '粉紅格仔膠帶', '#ffe3ea', 'checks', PINK_D),
  tape('tape-mint-hearts', '薄荷心心膠帶', '#d9f4e7', 'hearts', MINT_D),

  // 印章標籤：城市郵戳
  cityStamp('stamp-tokyo', 'TOKYO', '東京郵戳', RED),
  cityStamp('stamp-seoul', 'SEOUL', '首爾郵戳', '#3a7bd5'),
  cityStamp('stamp-taipei', 'TAIPEI', '台北郵戳', MINT_D),
  cityStamp('stamp-paris', 'PARIS', '巴黎郵戳', PURPLE),
  cityStamp('stamp-hongkong', 'HONG KONG', '香港郵戳', '#c05621', true),
  cityStamp('stamp-osaka', 'OSAKA', '大阪郵戳', ORANGE),
  cityStamp('stamp-bangkok', 'BANGKOK', '曼谷郵戳', '#0e9594', true),
  cityStamp('stamp-london', 'LONDON', '倫敦郵戳', '#35507a'),
  // 印章標籤：手帳字句
  label('label-bestday', 'BEST DAY 標籤', 'BEST DAY', YELLOW, INK),
  label('label-happy', '好開心標籤', '好開心', PINK, '#8b2841', 'bubble'),
  label('label-yummy', '好好味標籤', '好好味', '#ffe0b8', '#9a5a12', 'ribbon'),
  label('label-mustgo', '必去標籤', '必去！', RED, '#ffffff'),
  label('label-checkin', '打卡標籤', '打卡', BLUE, '#ffffff', 'tag'),
  label('label-memory', '回憶標籤', '回憶', PURPLE, '#ffffff', 'bubble'),
  label('label-day1', 'DAY 1 標籤', 'DAY 1', MINT, '#0d5c3f', 'ribbon'),
  label('label-love', '最愛標籤', '最愛', '#ffd9e1', RED),
  label('label-photo', '影相標籤', '影相啦', CREAM, BROWN, 'tag'),
  label('label-date', '日期標籤', '日期：', '#ffffff', INK, 'ribbon'),

  // 可愛圖案
  preset('heart-pink', '粉紅心心', 'cute', 108, 100, heart(60, 58, 1.25, PINK) + face(60, 54, 12) + blush(60, 64, 22), 120, 112),
  preset('heart-red', '紅心', 'cute', 104, 96, heart(60, 58, 1.25, RED) + sparkle(88, 30, 10, '#ffffff'), 120, 112),
  preset('star-cute', '星星', 'cute', 110, 108, star(60, 60, 46, YELLOW) + face(60, 58, 11) + blush(60, 68, 20), 120, 120),
  preset('sakura', '櫻花', 'cute', 108, 108, flower(60, 60, 42, PINK, '#fff3f6') + face(60, 58, 9), 120, 120),
  preset('sunflower', '小花', 'cute', 108, 108, flower(60, 60, 42, '#ffb84d', BROWN, 8), 120, 120),
  preset('cloud', '雲朵', 'cute', 132, 88,
    `<path d="M34 78 Q14 78 14 60 Q14 46 30 42 Q36 24 56 24 Q72 24 80 38 Q104 36 106 56 Q108 78 86 78 Z" fill="#ffffff" ${O}/>` +
    face(60, 56, 11) + blush(60, 66, 20), 120, 92),
  preset('rainbow', '彩虹', 'cute', 132, 96,
    `<path d="M18 84 A42 42 0 0 1 102 84" fill="none" stroke="${RED}" stroke-width="11"/>` +
    `<path d="M29 84 A31 31 0 0 1 91 84" fill="none" stroke="${ORANGE}" stroke-width="11"/>` +
    `<path d="M40 84 A20 20 0 0 1 80 84" fill="none" stroke="${YELLOW}" stroke-width="11"/>` +
    `<path d="M51 84 A9 9 0 0 1 69 84" fill="none" stroke="${MINT}" stroke-width="10"/>` +
    `<ellipse cx="18" cy="86" rx="17" ry="12" fill="#ffffff" ${O}/><ellipse cx="102" cy="86" rx="17" ry="12" fill="#ffffff" ${O}/>`, 120, 100),
  preset('bow', '蝴蝶結', 'cute', 128, 92,
    `<path d="M58 48 L18 24 Q8 20 10 34 L14 66 Q16 78 28 72 L58 56 Z" fill="${PINK_D}" ${O}/>` +
    `<path d="M62 48 L102 24 Q112 20 110 34 L106 66 Q104 78 92 72 L62 56 Z" fill="${PINK_D}" ${O}/>` +
    `<path d="M52 62 L42 88 L56 84 L60 70 L64 84 L78 88 L68 62 Z" fill="${PINK}" ${O}/>` +
    `<circle cx="60" cy="52" r="12" fill="${RED}" ${O}/>`, 120, 96),
  preset('paw', '貓掌', 'cute', 106, 100,
    `<ellipse cx="60" cy="74" rx="27" ry="21" fill="${PINK}" ${O}/>` +
    `<ellipse cx="26" cy="48" rx="11" ry="15" fill="${PINK}" ${O} transform="rotate(-18 26 48)"/>` +
    `<ellipse cx="47" cy="34" rx="11" ry="16" fill="${PINK}" ${O} transform="rotate(-6 47 34)"/>` +
    `<ellipse cx="73" cy="34" rx="11" ry="16" fill="${PINK}" ${O} transform="rotate(6 73 34)"/>` +
    `<ellipse cx="94" cy="48" rx="11" ry="15" fill="${PINK}" ${O} transform="rotate(18 94 48)"/>`, 120, 108),
  preset('smiley', '笑臉', 'cute', 108, 108,
    `<circle cx="60" cy="60" r="46" fill="${YELLOW}" ${O}/>` + face(60, 54, 15) + blush(60, 68, 26), 120, 120),
  preset('sparkles', '閃閃', 'cute', 112, 104,
    sparkle(44, 52, 34, YELLOW) + sparkle(86, 34, 20, PINK_D) + sparkle(88, 78, 15, BLUE) + sparkle(24, 88, 12, MINT), 120, 112),
  preset('moon', '月亮', 'cute', 104, 112,
    `<path d="M82 14 A46 46 0 1 0 82 106 A36 36 0 1 1 82 14 Z" fill="${YELLOW}" ${O}/>` +
    star(88, 34, 12, PINK_D) + star(96, 66, 8, BLUE, false), 120, 120),
  preset('cherry', '車厘子', 'cute', 110, 112,
    `<path d="M58 52 Q64 26 88 16 M84 62 Q80 34 88 16" fill="none" stroke="${MINT_D}" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M88 16 Q106 6 112 20 Q100 34 86 26 Z" fill="${MINT}" ${O}/>` +
    `<circle cx="44" cy="80" r="26" fill="${RED}" ${O}/><circle cx="84" cy="86" r="23" fill="#d81b4c" ${O}/>` +
    `<circle cx="35" cy="70" r="7" fill="#ffffff" opacity="0.8"/><circle cx="76" cy="77" r="6" fill="#ffffff" opacity="0.8"/>`, 120, 118),
  preset('butterfly', '蝴蝶', 'cute', 120, 100,
    `<ellipse cx="36" cy="42" rx="26" ry="19" fill="${PURPLE}" ${O} transform="rotate(-28 36 42)"/>` +
    `<ellipse cx="84" cy="42" rx="26" ry="19" fill="${PURPLE}" ${O} transform="rotate(28 84 42)"/>` +
    `<ellipse cx="40" cy="74" rx="20" ry="15" fill="${PINK}" ${O} transform="rotate(24 40 74)"/>` +
    `<ellipse cx="80" cy="74" rx="20" ry="15" fill="${PINK}" ${O} transform="rotate(-24 80 74)"/>` +
    `<ellipse cx="60" cy="58" rx="8" ry="26" fill="${INK}"/>` +
    `<path d="M56 34 Q46 18 36 16 M64 34 Q74 18 84 16" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`, 120, 104),

  // 美食
  preset('ramen', '拉麵', 'food', 130, 104,
    `<path d="M70 30 Q78 16 68 6 M90 30 Q98 16 88 6" fill="none" stroke="#cfd8d5" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M78 34 L112 10 M86 40 L116 22" stroke="${BROWN}" stroke-width="5" stroke-linecap="round"/>` +
    `<ellipse cx="60" cy="44" rx="48" ry="13" fill="#f7c873"/>` +
    `<path d="M12 44 L108 44 Q102 88 60 88 Q18 88 12 44 Z" fill="${RED}" ${O}/>` +
    `<path d="M30 66 Q60 76 90 66" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.8"/>` +
    `<circle cx="42" cy="42" r="10" fill="#ffffff"/><circle cx="42" cy="42" r="5" fill="${ORANGE}"/>` +
    `<circle cx="72" cy="40" r="8" fill="${PINK}"/>`, 124, 100),
  preset('sushi', '壽司', 'food', 132, 92,
    `<g transform="rotate(-8 42 56)"><rect x="14" y="52" width="56" height="34" rx="15" fill="#ffffff" ${O}/><rect x="10" y="38" width="64" height="24" rx="12" fill="#ff9d76" ${O}/><path d="M24 40 L32 60 M42 40 L50 60 M60 40 L68 60" stroke="#ffffff" stroke-width="4" opacity="0.7"/></g>` +
    `<g transform="rotate(7 92 62)"><rect x="66" y="58" width="50" height="30" rx="14" fill="#ffffff" ${O}/><rect x="62" y="46" width="58" height="21" rx="10" fill="${RED}" ${O}/></g>`, 128, 96),
  preset('coffee', '咖啡', 'food', 100, 118,
    `<path d="M48 26 Q56 14 48 4 M70 26 Q78 14 70 4" fill="none" stroke="#cfd8d5" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M28 34 L92 34 L86 104 Q85 112 76 112 L44 112 Q35 112 34 104 Z" fill="#ffffff" ${O}/>` +
    `<rect x="24" y="24" width="72" height="12" rx="6" fill="${BROWN}" ${O}/>` +
    `<path d="M31 58 L89 58 L86 92 L34 92 Z" fill="${PINK}"/>` +
    heart(60, 76, 0.5, '#ffffff', false), 120, 120),
  preset('croissant', '牛角包', 'food', 132, 92,
    `<path d="M14 66 Q8 44 30 40 Q34 22 56 26 Q66 14 80 24 Q102 18 104 38 Q120 46 110 66 Q96 82 78 72 Q62 86 46 72 Q26 84 14 66 Z" fill="#e8a558" ${O}/>` +
    `<path d="M40 34 Q46 52 42 70 M66 28 Q70 50 66 74 M90 34 Q88 54 92 68" fill="none" stroke="#c47f35" stroke-width="4" stroke-linecap="round"/>`, 124, 96),
  preset('boba', '珍珠奶茶', 'food', 98, 124,
    `<path d="M72 34 L88 6" stroke="${PINK_D}" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M30 32 L90 32 L84 108 Q83 116 74 116 L46 116 Q37 116 36 108 Z" fill="#f3d9b8" ${O}/>` +
    `<rect x="26" y="24" width="68" height="11" rx="5.5" fill="#ffffff" ${O}/>` +
    `<circle cx="46" cy="102" r="7" fill="${INK}"/><circle cx="62" cy="106" r="7" fill="${INK}"/><circle cx="76" cy="100" r="7" fill="${INK}"/><circle cx="54" cy="92" r="6" fill="${INK}"/><circle cx="70" cy="90" r="6" fill="${INK}"/>` +
    face(60, 62, 11) + blush(60, 72, 20), 120, 124),
  preset('icecream', '雪糕', 'food', 96, 124,
    `<path d="M34 58 L86 58 L60 116 Z" fill="#e8b06a" ${O}/>` +
    `<path d="M42 72 L74 72 M48 88 L68 88" stroke="#c47f35" stroke-width="3.4" stroke-linecap="round"/>` +
    `<circle cx="42" cy="46" r="19" fill="${PINK}" ${O}/><circle cx="78" cy="46" r="19" fill="#bfe9d6" ${O}/><circle cx="60" cy="32" r="21" fill="#fff3f6" ${O}/>` +
    `<circle cx="60" cy="12" r="8" fill="${RED}" ${O}/>`, 120, 124),
  preset('cake', '蛋糕', 'food', 124, 106,
    `<path d="M20 96 L104 96 L104 52 L20 76 Z" fill="#ffe3ec" ${O}/>` +
    `<path d="M20 76 L104 52 L104 66 L20 90 Z" fill="${PINK}"/>` +
    `<path d="M20 76 Q34 88 46 74 Q58 88 70 68 Q84 80 104 60 L104 52 L20 76 Z" fill="#ffffff"/>` +
    `<circle cx="88" cy="44" r="11" fill="${RED}" ${O}/><path d="M88 34 Q94 24 102 24" fill="none" stroke="${MINT_D}" stroke-width="4" stroke-linecap="round"/>` +
    `<ellipse cx="62" cy="102" rx="50" ry="7" fill="#e8efed"/>`, 124, 112),
  preset('beer', '啤酒', 'food', 108, 114,
    `<path d="M82 44 Q104 46 102 66 Q100 84 80 84" fill="none" stroke="#e8b06a" stroke-width="10"/>` +
    `<path d="M28 34 L84 34 L80 106 Q79 112 72 112 L40 112 Q33 112 32 106 Z" fill="#f7b731" ${O}/>` +
    `<path d="M42 48 L44 98 M60 48 L60 100 M74 48 L72 98" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity="0.55"/>` +
    `<circle cx="36" cy="32" r="14" fill="#ffffff" ${O}/><circle cx="58" cy="26" r="16" fill="#ffffff" ${O}/><circle cx="78" cy="32" r="13" fill="#ffffff" ${O}/>`, 116, 120),
  preset('onigiri', '飯糰', 'food', 112, 108,
    `<path d="M60 14 Q68 14 74 24 L102 82 Q108 96 92 96 L28 96 Q12 96 18 82 L46 24 Q52 14 60 14 Z" fill="#ffffff" ${O}/>` +
    `<rect x="44" y="62" width="32" height="34" rx="5" fill="#2f4f43"/>` +
    face(60, 46, 11) + blush(60, 56, 20), 120, 108),
  preset('donut', '冬甩', 'food', 112, 112,
    `<circle cx="60" cy="60" r="46" fill="#e8b06a" ${O}/>` +
    `<path d="M60 16 Q92 14 102 42 Q112 66 92 74 Q84 96 60 90 Q38 100 26 78 Q8 66 18 44 Q26 18 60 16 Z" fill="${PINK}"/>` +
    `<circle cx="60" cy="60" r="16" fill="#ffffff" ${O}/>` +
    [[38, 38, RED], [80, 34, BLUE], [92, 62, YELLOW], [34, 76, MINT_D], [62, 86, PURPLE], [48, 26, '#ffffff']]
      .map(([x, y, c]) => `<rect x="${Number(x) - 6}" y="${Number(y) - 2}" width="12" height="4.4" rx="2.2" fill="${c}" transform="rotate(30 ${x} ${y})"/>`)
      .join(''), 120, 120),
  preset('matcha', '抹茶', 'food', 112, 104,
    `<path d="M22 44 L98 44 Q96 88 60 88 Q24 88 22 44 Z" fill="#ffffff" ${O}/>` +
    `<ellipse cx="60" cy="44" rx="38" ry="10" fill="#7fb069"/>` +
    `<path d="M46 42 Q60 34 74 42 Q60 50 46 42 Z" fill="#a7c98b"/>` +
    `<path d="M38 68 Q60 78 82 68" fill="none" stroke="${MINT}" stroke-width="4" stroke-linecap="round"/>` +
    `<ellipse cx="60" cy="96" rx="42" ry="7" fill="#e8efed"/>` +
    `<path d="M48 30 Q56 18 48 8 M70 30 Q78 18 70 8" fill="none" stroke="#cfd8d5" stroke-width="5" stroke-linecap="round"/>`, 120, 108),
  preset('strawberry', '士多啤梨', 'food', 104, 118,
    `<path d="M60 112 C34 88 22 66 28 48 Q34 30 60 34 Q86 30 92 48 Q98 66 60 112 Z" fill="#ef476f" ${O}/>` +
    `<path d="M60 36 Q48 18 30 22 Q40 38 54 40 Q52 22 60 12 Q68 22 66 40 Q80 38 90 22 Q72 18 60 36 Z" fill="${MINT_D}" ${O}/>` +
    [[44, 58], [60, 54], [76, 58], [50, 76], [70, 76], [60, 92]]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="5" fill="#ffd9e1"/>`)
      .join(''), 120, 120),
]
