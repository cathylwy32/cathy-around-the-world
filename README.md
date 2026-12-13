# Cathy 漫遊世界

Cathy 的個人旅行規劃 web app：旅程與每日行程、預算、預約（連 PDF）、購物清單、
分享與旅伴名單、貼紙工作室、實時匯率換算，以及目的地天氣同步。
介面為繁體中文，資料主要保存在瀏覽器 `localStorage`。

## 快速開始

需要 Node.js 18.18+（建議 20+）同 pnpm 9。

```bash
corepack enable        # 如未啟用 pnpm
pnpm install --frozen-lockfile
pnpm dev               # http://localhost:3000
```

沒有 pnpm 的環境亦可用：

```bash
npx -y pnpm@9 install --frozen-lockfile
npx -y pnpm@9 dev
```

## 常用指令

```bash
pnpm dev          # 開發伺服器（port 3000）
pnpm typecheck    # tsc --noEmit
pnpm build        # production build
pnpm start        # 以 production 模式啟動（需先 build）
```

Docker：

```bash
docker build -t cathy-around-the-world .
docker run --rm -p 3000:3000 cathy-around-the-world
```

## 功能

- **我的旅程**：新增／刪除旅程、可編輯首頁句子、旅行倒數。首頁頂係
  旅行手帖風動畫主卡（原創 SVG 場景：飛機沿虛線飛、太陽光線轉、雲飄、
  中央雪山、紅色火車駛過、豆豆追住火車跑、雪花飄落，1200×520 闊幅完整顯示唔裁切；transform/opacity 動畫、
  手機減雪、prefers-reduced-motion 停動畫、唔擋點擊），顯示目前旅程名、
  真實日期範圍、黃色「X 天後出發」倒數卡（按 startDate 真計，今日出發/
  旅途中/已完成各有文案）同按旅程資料生成嘅標籤 chips（如白川鄉點燈、
  朋友一齊 plan、天數、已 plan 行程數）；成張卡即「繼續你嘅行程」捷徑，
  一撳直達最後睇緊嗰一日。行程頁頂有同一場景嘅橫額，插畫下面
  有資訊列（旅程名 + 日期範圍 + 黃色倒數卡），唔壓住幅圖。
- **手機安裝（PWA）**：可加到手機主畫面（manifest + icons + 保守 service
  worker：`/api/*` 永遠 network、頁面 network-first、靜態資產 cache-first），
  之後一撳圖示就入 app，唔使再搵連結。手機首頁有安裝入口卡
  （Android 一撳安裝、iOS 分享→加到主畫面步驟），桌面唔顯示。
- **手機效能/貼紙**：窄屏自動減少天氣背景粒子並停用 backdrop blur 等
  昂貴 filter（桌面效果不變）；貼紙顯示大小按螢幕闊度等比縮放
  （1100px 基準、手機約一半）並 clamp 喺畫面內，儲存/同步數據不變，
  朋友各自裝置按自己螢幕顯示。
- **行程規劃**（`/trip/[id]`）：每日時間線、活動新增／編輯／刪除／拖曳排序、
  當日預約提示；「交通」活動附 Google Maps 路線連結（自動推斷起點與交通方式）。
- **目的地天氣同步**（行程頁）：輸入城市即可同步目前天氣與未來 7 日預報；
  按目的地國家自動選用當地官方氣象模型（例如日本 JMA、韓國 KMA、英國 Met Office），
  沒有專屬模型或模型暫無數據時改用 Open-Meteo 綜合模型並清楚標示。自訂城市按旅程保存。
- **天氣動態背景**：全站背景動畫（落雪／陽光／彩虹／落雨／多雲／北極光），
  側欄底部或工具箱「背景天氣動畫」卡切換，記在 settings。預設「自動」跟目前
  旅程目的地現時天氣（陣雨出彩虹）；北極光為手動專屬，亦可完全關閉。
- **預算追蹤**（`/budget`）：按活動類型統計預計花費，可編輯總預算，跟隨目前所選旅程。
- **預約管理**（`/reservations`）：類型／日期／備註／PDF（上限約 2.5 MB），
  支援排序、PDF 下載與內嵌預覽。已雲端分享的旅程，PDF 會上傳到雲端
  同步俾朋友預覽/下載（唯讀朋友都睇到）；分享前已存在的本機 PDF
  會自動遷移上雲端，唔使重新上傳。
- **購物清單**（`/shopping`）：商品名稱與數量，待購／已購切換。
- **朋友一齊 plan**（`/share`、`/join/<token>`）：主人建立邀請連結，朋友唔使登入、
  入名加入後一齊編輯同一趟行程，改動自動同步（debounce 推送 + 每 5 秒拉取，
  同時改同一處會載入最新版本並提示）。主人可改為唯讀、移出朋友
  （被移出嘅朋友即刻變唯讀、用同一個名唔可以再編輯/上傳 PDF/重新加入，
  主人可隨時允許佢重新加入）或停止分享。
  `/share/[token]` 唯讀檢視頁顯示完整行程，交通活動同樣附 Google Maps 路線連結。
- **旅行工具**（`/toolbox`）：出發前檢查清單；**實時匯率換算**支援 15 種幣別
  （HKD、USD、CNY、JPY、KRW、TWD、THB、SGD、MYR、VND、PHP、EUR、GBP、AUD、CAD），
  載入自動同步、每 60 秒自動刷新、可手動刷新與一按交換幣別，並顯示匯率、來源與更新時間。
- **貼紙工作室**（`/trip/[id]/studio` 及各頁心心入口）：上傳貼紙素材、
  拖放／縮放／旋轉／固定，按旅程與頁面保存。行程規劃貼紙按日子分開
  （pageKey `/trip/<id>#day-<n>`）：Day 1/2/3 各有自己嘅貼紙，工作室
  目標頁面下拉分「行程規劃 Day 1、Day 2…」；分日之前貼落嘅舊貼紙
  （pageKey 無日子）當 Day 1。行程頁日子同步去 URL `?day=<n>`，
  開連結可直達嗰一日。

## 資料保存（重要）

- 旅程、行程、預算、預約（含 PDF data URL）、購物、貼紙、成員與分享設定
  保存在瀏覽器 `localStorage` 的 `japantrip-trips-v1`；設定在 `japantrip-settings-v1`；
  首頁句子在 `cathy-world-note-v1` / `cathy-world-subnote-v1`；
  天氣自訂城市按旅程保存在 `cathy-world-weather-city-<tripId>`；
  匯率幣別選擇在 `cathy-world-fx-selection-v1`。
- 未分享的旅程**只存在該瀏覽器／裝置**：清除瀏覽器資料會遺失。
- **手機電腦自動同步（裝置同步）**：「分享與角色」頁或者「旅行工具」頁
  開啟後產生同步連結（`/sync/<token>#<secret>`）同同步碼，喺另一部機開
  連結或貼碼即連結，全部個人行程（行程、預算、清單、購物、預約連 PDF、
  貼紙連手機/電腦分開位置）自動雙向同步：本機改動 debounce 上傳、8 秒
  poll 拉取、version 衝突合併兩邊。連結新裝置時以 trip id 合併（較新
  stamp 勝出、本機獨有行程保留、刪除用 tombstone 同步，唔會彈返出嚟）。
  雲端副本存 private Blob `device-sync/<token>.json`（本機 fallback
  `.data/device-sync/`），server 只存 secret hash；檔案存
  `shared-files/<deviceToken>/`。同步碼等於鎖匙唔好外洩；可重新產生
  同步碼（舊碼即刻失效）、呢部機取消連結、或者停止同步（刪雲端副本，
  本機行程保留）。已分享俾朋友嘅行程會帶埋分享 token 去另一部機以
  editor 身份加入（owner secret 永遠唔同步，主人操作留喺開分享嗰部機），
  已喺朋友雲端嘅 PDF/貼紙圖唔會重複上傳。
- 已雲端分享的旅程會另存一份到 private Vercel Blob（`shared/<token>.json`，
  需要 `BLOB_READ_WRITE_TOKEN`；本機開發無 token 時改存 `.data/shared/`）。
  同步內容包括行程、預算、購物、檢查清單、預約（連 PDF）、貼紙與成員；
  預約 PDF 與貼紙圖片存於同一 Blob store 的 `shared-files/<token>/`
  （PDF 為 `<fileId>.pdf`、貼紙圖片為 `<fileId>.img`；本機 fallback
  `.data/shared-files/`），旅程資料只同步檔案參照。貼紙（已貼上 +
  素材庫）會同步位置/大小/旋轉/鎖定狀態同所屬日子，朋友喺同一日同一頁見到同一張貼紙；
  preset 路徑與細 inline SVG 跟旅程 JSON 同步，相貼紙/自訂大圖自動
  上傳雲端換 `cloudFileId` 參照。任何人持有邀請連結都可以
  加入編輯（唯讀模式除外）並預覽/下載預約 PDF 與貼紙圖片，
  請只分享給信任的朋友；
  主人可隨時停止分享，雲端旅程副本與所有 PDF/貼紙圖片會一併刪除。身份靠名字＋連結
  （無登入），移出朋友係封鎖該名字，唔係帳戶級封鎖。
- 貼紙圖片本機副本與未分享旅程的預約 PDF 會佔用 `localStorage` 空間（一般約 5 MB）；
  空間不足時 app 會顯示警告。

## 外部資料來源

- 匯率：`GET /api/fx?from=JPY&to=HKD`，server-side proxy 至
  [ExchangeRate-API](https://www.exchangerate-api.com/docs/free) 免 key 公開端點
  （`open.er-api.com`），15 種幣別齊全；伺服器 cache 5 分鐘。
- 天氣：`GET /api/weather?city=東京`（或 `?lat=&lon=&countryCode=`），
  經 [Open-Meteo](https://open-meteo.com/) geocoding + forecast API；
  官方模型經 Open-Meteo 的 `models` 參數選用（JMA / KMA / CMA / Met Office /
  Météo-France / DWD ICON / GEM / BOM / NOAA GFS / KNMI / DMI），
  其餘國家用 `best_match` 並在回應與介面標示；伺服器 cache 15 分鐘，
  `&refresh=1` 可強制重新同步。
- Google Maps 路線連結使用官方 Maps URLs 格式
  （`https://www.google.com/maps/dir/?api=1&origin=…&destination=…&travelmode=…`），不需要 API key。
- 封面圖預設使用 Unsplash 圖片 URL，可在新增旅程時自行更改。

## 專案結構

```text
app/            頁面與 API routes（app/api/fx、app/api/weather）
components/     共用元件（AppShell、活動卡、天氣卡、貼紙、modal…）
lib/            store（localStorage）、types、fx / map-utils / weather-utils
public/         靜態檔案
```

- **貼紙位置分裝置**：手機版（闊度 ≤700px）同電腦版貼紙位置／大小分開儲存（`positions.mobile` / `positions.desktop`），一邊拖啱位唔影響另一邊；舊貼紙兩邊共用原位置做起點，雲端分享會同步兩邊版面。
