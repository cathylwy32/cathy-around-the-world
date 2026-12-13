# Cathy 漫遊世界 Web App

- [x] 品牌由日本旅遊改為「Cathy 漫遊世界」，並更新網站 metadata、側邊欄、手機版 Header 與分享頁品牌文字。
- [x] 首頁 A LITTLE NOTE FOR YOU 下的主句，以及「把想去的地方寫下來，剩下的交給旅途發生。」副句都可直接編輯，按 Enter 或保存按鈕後保存至此瀏覽器，重新整理仍會保留。
- [x] 購物清單精簡為商品名稱與數量，保留待購／已購狀態切換、編輯及刪除。
- [x] 移除顯示設定功能、設定入口與設定路由；保留既有網站內部樣式基礎，避免破壞原有版面。
- [x] 預約管理精簡為預約類型、日期、備註、相關 PDF 檔案四項資料，支援新增、編輯、刪除、日期／類型排序、PDF 下載及內嵌預覽。
- [x] 預約按目前選定旅程保存，行程時間線會顯示當日預約類型與備註。
- [x] 建立共用心心「貼貼紙」入口；每個頁面右上角都顯示心心按鈕，按下後會開啟目前旅程的貼貼紙工作室；行程規劃標題操作列另外顯示 inline 心心按鈕。
- [x] 貼貼紙工作室支援電腦／手機多張圖片上傳、拖曳到畫布、調整大小、旋轉、刪除與 touch pointer 操作，並按旅程自動保存。
- [x] 重構貼紙為全頁 fixed overlay；overlay 使用 `pointer-events: none`，只有貼紙本身接收操作，貼紙可跨越標題、卡片與其他容器移動。
- [x] 貼紙拖曳／放開與縮放事件綁定在 `window`，位置以 viewport 像素 `x`／`y` 保存並按旅程獨立持久化，重新整理後可還原。
- [x] 分離貼紙素材庫與已加入頁面的貼紙：只有貼紙工作室可以上傳、刪除素材及按「加入此頁」放置貼紙；一般頁面只渲染該頁已保存的 `kind: placed` 貼紙。
- [x] 一般頁面的貼紙完全鎖定，不渲染控制框、旋轉按鈕或縮放手把，也不接收拖曳／觸控編輯事件；工作室內才可完成位置、尺寸及旋轉後保存。

## 資料保存

首頁句子保存於 `localStorage` 的 `cathy-world-note-v1` 與 `cathy-world-subnote-v1`。預約資料繼續保存於每趟旅程的 `reservations` 陣列，購物資料保存於各趟旅程的 `shopping` 陣列；整體旅程資料保存於 `japantrip-trips-v1`。

## 測試

已通過 `pnpm exec tsc --noEmit`、`pnpm run build`、主要路由 HTTP 200 檢查，以及 Desktop／iPhone 預覽確認心心入口與貼紙工作室版面。

## 2026-12-12 完成項目

- [x] 實時外匯換算：`app/api/fx/route.ts` server-side proxy（ExchangeRate-API `open.er-api.com`，免 key，15 種幣別齊全；Frankfurter 缺 TWD/VND 故不用），參數驗證、5 分鐘 cache、上游失敗回 502。工具頁載入自動同步、每 60 秒自動刷新、手動刷新、15 種幣別切換與一按交換、顯示 1 X = Y 匯率／來源／更新時間；刷新失敗保留上次匯率並提示。
- [x] 交通 Google Maps 路線連結：`lib/map-utils.ts` 產生 Maps URLs（encodeURIComponent、起點/終點拆解「A → B」、單一地點用同日上一活動做起點、travelmode 推斷 transit/walking/driving/bicycling）；行程頁與分享檢視頁共用 `components/ActivityCard.tsx`，所有交通活動均有新分頁連結。分享檢視頁補上完整行程列表。
- [x] 目的地天氣同步：`app/api/weather/route.ts` 經 Open-Meteo geocoding + forecast，按國家選官方氣象模型（JP JMA、KR KMA、CN CMA、GB Met Office、FR Météo-France、DE DWD ICON、CA GEM、AU BOM、US NOAA GFS、NL KNMI、DK DMI），無專屬模型或模型暫無數據（如實測 KMA/BOM 回傳 null）時 fallback `best_match` 並誠實標示。行程頁顯示目前天氣 + 7 日預報（溫度、降雨機會/降雨量、狀況）、模型/來源/同步時間、手動重新同步；自訂城市按旅程保存於 localStorage，找不到城市有清楚提示。
- [x] 補齊預約／購物／分享／成員／toggle／表單等之前完全缺失的 CSS，及新功能（匯率、天氣、Maps 連結、分享行程）樣式與手機版版面。
- [x] 修正：預算與工具頁跟隨所選旅程（之前固定顯示第一趟）；總預算可編輯；檢查清單刪除掣之前無作用；倒數編輯掣之前會誤刪倒數；無旅程時側欄連結去 404；分享頁複製相對路徑而非完整 URL、Email/重複成員驗證；預約 PDF 大小上限與錯誤提示、可移除 PDF；切換旅程時編輯表單殘留；新增旅程日期驗證；活動編輯後按時間重排；旅程卡寫死「Tokyo · Japan」；localStorage 損壞資料防護與儲存空間警告全站顯示。
- [x] 新增 `README.md`、`.gitignore`、`.dockerignore`；`package.json` 改名、加 `typecheck` script 與 `packageManager`。
- [x] 手帳貼紙庫：`lib/preset-stickers.ts` 內置 70 張現成手帳風貼紙（旅行 14、和紙膠帶 12、印章標籤 18、可愛圖案 14、美食 12），全部 inline SVG data URL、白邊 die-cut 感、無外部圖片；貼紙工作室加分類 tab + 搜尋 + grid，撳一下即貼到目前頁面（隨機偏移/旋轉、可即刻拖曳縮放旋轉），只有貼咗嗰張先存入 localStorage。
- [x] 景點之間自動路線 + 預計時間：`app/api/route/route.ts` 地點名經 Nominatim 轉座標（server cache、串行限速、城市 context 消歧義），路線時間/距離經 FOSSGIS OSRM（routing.openstreetmap.de，駕車/步行真 profile；公開 OSRM demo 步行回傳駕車時間故只作駕車 fallback），免 API key。行程頁與分享頁每日時間線在連續景點之間自動插入路線段（中間已有交通活動或相同地點則不顯示），預設自動模式（直線 ≤1.5 公里步行、否則駕車），可切換駕車/步行，附 Google Maps 路線連結；查不到地點時保留 Maps 連結不顯示假時間。結果快取於瀏覽器 localStorage 7 日。
- [x] 貼紙移位 fix：貼紙改 document-anchored 座標（overlay `position:absolute` 覆蓋全文件、`y` 為文件像素跟頁面捲動、`xRatio` 橫向比例 responsive），舊 `viewport` 貼紙自動一次性遷移（x 換比例、y 保留、唔重複遷移）；放置/拖放/拖曳全部換算新座標，固定語意不變。

- [x] 路線地點解析加強（用戶回報「無整到」：一蘭拉麵 淺草店計唔到時間）：`app/api/route/route.ts` 改查詢變體階梯（去分店/類別/動作後綴如拉麵・餐廳・居酒屋・寄放行李、繁簡日漢字變體、地區羅馬字如 Shibuya PARCO、機場同義詞中部國際機場、英文名去 Hotel/逐詞丟棄、城市 context、地區級近似），候選以名稱吻合（品牌詞必須吻合）+ 距離旅程城市評分並拒絕錯城市結果（如淺草旅館查到秋田、一蘭查到福岡），Photon 作後備（同樣把關）；近似解析（如 Hotel Forza Nagoya Sakae 以榮區位置估算）會喺 UI 誠實標示。種子行程每段 + 名古屋中部機場→Hotel Forza Nagoya Sakae 全部實測計到。
- [x] 路線段顯示邏輯改版：連續活動卡之間一律顯示路線段（交通→住宿如機場去酒店、中間有交通活動都顯示），只有通票/車票類交通卡（東京地鐵一日券等）唔當節點、路段跨過佢連接前後真地點；「A → B」交通卡以 B 為節點；相同地點不顯示。
- [x] 相片貼紙製作器：貼紙工作室頂部「用自己的相整貼紙」（`components/PhotoStickerMaker.tsx` + `lib/photo-sticker.ts`，純 client canvas、無新 dependency）：揀相後即時預覽，6 款形狀（圓形/圓角方形/拱門/心形/星形/即影即有）、拖動取景 + 縮放 slider、白邊粗幼、4 款半透明和紙膠帶、即影即有手寫 caption；輸出 WebP/PNG 約 480-640px、目標 <200KB，「貼到此頁」同時存入素材庫，手機觸控可用。

- [x] 朋友一齊 plan 同一趟行程（雲端分享編輯）：邀請連結 `/join/<token>`，朋友唔使登入、入名加入後一齊編輯，改動 debounce 自動同步 + 5 秒 poll 拉取，version 衝突 409 套用最新版並提示（唔靜靜覆蓋）。Server `app/api/shared` 用 private Vercel Blob（`cathy-shared-trips`，`BLOB_READ_WRITE_TOKEN`）儲存，本機無 token 時 fallback `.data/shared/` 檔案；token 192-bit 隨機、owner 密鑰只存 hash、主人可改唯讀/停止分享（刪雲端副本）。同步行程/預算/購物/檢查清單/預約 metadata/成員（貼紙其後亦已同步，見下）。唯讀模式行程頁擋增刪改拖曳，server 403 做後盾。
- [x] 預約 PDF 雲端同步（Cathy 要求全部同步到）：`POST/GET/DELETE /api/shared/[token]/files[/fileId]`，PDF 存入同一 private Blob store `shared-files/<token>/<fileId>.pdf`（+ filename sidecar；本機 fallback `.data/shared-files/`），fileId 144-bit 隨機、magic bytes 驗證真 PDF、2.5MB 上限 server 把關；reservation 同步 `fileId/fileName/fileSize` 參照，inline `fileDataUrl` 永不上雲端。共享旅程上傳 PDF 即上雲端，朋友可預覽/下載（唯讀都得）；唯讀時只有主人可上傳/刪除；既有本機 PDF 喺建立分享/同步時自動遷移上雲端（失敗保留本機、冷卻重試、唔無限 loop）；刪除/更換預約 PDF 同步刪雲端檔；停止分享一併刪晒該 token 所有 PDF。非共享旅程維持本機 data URL 行為。
- [x] 貼紙雲端同步（Cathy 要求朋友都睇到佢啲貼圖）：stickers（placed + library）入同步 JSON（上限 300 張、欄位 whitelist + 數值 clamp）；preset public 路徑同 ≤8KB inline SVG 直接跟 JSON（inline 總預算 320KB 保 payload 唔爆 512KB 上限），相貼紙/自訂大圖自動遷移上傳到同一 `shared-files/<token>/<fileId>.img`（files endpoint generalize：magic bytes 驗 PNG/JPEG/GIF/WebP/SVG/PDF、2.5MB 上限、SVG 回 sandbox CSP 防 XSS、圖片 private cache 一日），旅程只同步 `cloudFileId` 參照；同一張圖用內容 hash 去重只上傳一次，失敗保留本機 + 冷卻重試；朋友 poll 到喺同一頁同一位置見到貼紙（xRatio/y/大小/旋轉/鎖定跟足），素材庫自訂貼紙朋友都用到；刪貼紙（refcount 保護共用圖）同步清雲端圖；唯讀/被移出者睇到貼紙但 overlay/panel/studio 全部擋編輯，server 上傳/刪除 403；停止分享一併刪圖片。
- [x] 貼紙按日子分開（Cathy 回報 Day 1/2/3 貼紙全部同一個位）：行程頁貼紙 pageKey 改帶日子 `/trip/<id>#day-<n>`，每個人日獨立顯示/鎖定/刪除；selectedDay 同步入 store context（overlay/drawer 知道而家邊日）兼 URL `?day=<n>`（開連結直達嗰日、無參數預設 Day 1，join 流程不變）；舊貼紙（pageKey `/trip/<id>` 無日子）一律當 Day 1（matcher 統一處理 overlay/studio 畫布/素材庫清單/全部鎖定，唔會唔見或每頁都出）；工作室下拉分「行程規劃 Day 1、Day 2…」按實際日數，由行程頁 Day N 開工作室/drawer 預設對應嗰日，返回行程頁返去啱嗰一日（`pageKeyToRoute`）；雲端 sanitize 保留新格式、舊格式 normalize 做 `#day-1`、危險 pageKey 剝走，merge 保留日子，朋友同步後每人日貼紙正確；其他頁面貼紙行為不變。
- [x] 主人移出朋友（Cathy 要求）：record 加 `removedNames`；`POST /api/shared/[token]/members/remove|restore` 只有主人（owner secret）可呼叫、唔可以刪主人自己；被移出者由 members 移除兼名字封鎖——同名再 join 403、PUT 同步（`x-member-name` header）403、PDF 上傳/刪除 403，stale client 推送唔可以復活已移出成員。Client：分享 panel 主人撳朋友 chip ✕ 移出、已移出名單可「允許重新加入」（朋友再開連結返嚟）；被移出者 poll 到即變唯讀、停止 push、本機副本保留，join 頁顯示已被移出唔會 auto-join 重試。身份靠名字＋連結，改名理論上入得返，屬無登入設計固有限制，UI 無誇大。

- [x] 天氣動態背景（Cathy 要求落雪/陽光/彩虹，追加北極光）：全站 fixed 背景層（`components/WeatherBackground.tsx` + `lib/background-weather.ts`，純 CSS 粒子、pointer-events none、內容 z-index 之下唔擋貼紙/drawer/modal、prefers-reduced-motion 停動畫、print 隱藏）。效果：落雪（雪花飄落+左右搖）、陽光（暖色光暈+慢轉光線+漂浮光塵）、彩虹（柔和彩虹弧+雲+陽光）、落雨（斜雨絲）、多雲（飄雲）、北極光（深藍綠夜空漸變集中頂部、綠/紫光帶波動、閃爍星星；手動專屬）。模式存 settings localStorage（`backgroundWeather`，預設 auto）：auto 跟目前旅程目的地現時天氣（自訂天氣城市優先，否則行程 weather.location/標題城市推斷，推斷唔到或 API 失敗靜靜 fallback 陽光唔報錯；sunny→陽光、snowy→落雪、rainy→落雨、cloudy/overcast→多雲、WMO 80/81 陣雨→彩虹；15 分鐘刷新、背景 tab 唔 fetch）；手動可揀自動/陽光/落雪/彩虹/落雨/多雲/北極光/關閉，即刻生效。選擇器喺側欄底部（手機 drawer 都有）同工具箱「背景天氣動畫」卡，狀態同步。

- [x] 手機版慢 + 貼紙亂（Cathy 回報）+ 手機入唔到啱連結：主因係白川鄉背景 150 粒雪+26 bokeh 連 drop-shadow/blur、手機 header/drawer/modal backdrop blur 全屏重繪、拖貼紙每 pointermove 全 app re-render + localStorage 全量 stringify、overlay ResizeObserver 跟 trip 變；貼紙 width 固定桌面 px 喺手機變半屏大兼飛出邊。修法：窄屏/coarse pointer 背景粒子減半以上（白川鄉雪 150→56、bokeh 26→10，桌面密度不變）、手機停 backdrop blur/粒子 filter、tab 隱藏暫停動畫、貼紙庫/素材/工作室圖片 lazy+async decoding+content-visibility、拖曳更新 rAF 合併、localStorage 持久化 debounce 400ms（hide/pagehide flush）、overlay 移除 ResizeObserver 改 height:100%；貼紙顯示 scale=clamp(屏闊/1100, 0.45, 1)（390px 約 72px）、left clamp 完全入畫面、拖曳/縮放/放置全部用顯示尺寸換算（控制掣手機加大觸控面積），儲存/同步數據不變、桌面顯示不變。PWA：manifest（Cathy 漫遊世界、品牌紅 theme、standalone）+ 192/512/maskable/apple icons（紅底紙飛機）+ iOS meta + 保守 service worker（/api 永遠 network、導航 network-first、靜態 cache-first）；手機首頁「加到手機主畫面」卡（Android beforeinstallprompt 一撳安裝、iOS 分享步驟、可關閉、已安裝唔再顯示，桌面隱藏）；首頁頂「繼續你嘅行程」捷徑直達目前旅程最後睇緊嗰日（last-day 存 localStorage）；分享面板加原生分享掣 + 複製 fallback（舊手機瀏覽器都複製到）。

- [x] 會郁嘅旅行手帖插畫（Cathy 俾參考截圖要求網頁入面有動畫，原創設計用返名古屋+白川鄉點燈主題，唔抄截圖構圖）：`components/AnimatedTripScene.tsx` 純 SVG+CSS 場景（飛機沿虛線軌跡循環飛+上下搖、太陽光線慢轉、3 朵雲飄移、雪頂合掌屋暖黃窗燈閃爍、綠色山丘+雪地、紅色火車底部駛過、雪花飄落；全部 transform/opacity、pointer-events none、prefers-reduced-motion 停動畫兼靜態構圖、手機雪花減半）。首頁「繼續你嘅行程」捷徑升級做旅行手帖主卡（`components/TripHero.tsx` + `lib/trip-hero.ts`）：動畫場景+旅程名+真實日期範圍（星期幾+天數夜數）+黃色倒數卡（startDate 真計：X 天後出發/今日出發/Day N 旅途中/已完成）+標籤 chips 按資料生成（行程/預約提及白川鄉點燈先出該 chip、已分享或有朋友加入先出「朋友一齊 plan」、天數、已 plan 行程數，上限 4 個唔寫死錯資料）；成卡一撳直達最後睇緊嗰日，安裝卡/新增旅程/編輯筆記/自訂倒數入口全部保留。行程頁頂加 compact 動畫橫額（旅程名+日期+倒數，唔遮操作掣）。手機主卡倒數卡改橫排全闊、文字唔溢出。驗證：tsc+build 通過、倒數/chips unit test 全 PASS（未來 40 日/今日/旅途中 Day 2/已完成/壞日期、名古屋白川鄉 chips、無資料唔出假 chip）、本機 production smoke 首頁/行程頁/工具箱 200 且 HTML 有 hero/scene/banner。 **2026-12-13 構圖修訂（Cathy 批准預覽圖）**：橫額唔再裁切（viewBox 1200×520、preserveAspectRatio meet、首頁/行程頁容器同比例）、移除合掌屋、改中央雪山+松樹+雪地、豆豆（扁面虎紋、奶油口鼻、琥珀嬲眼）追住紅色火車跑（同循環、上下彈跳、塵土速度線）、太陽/雲/飛機完整入鏡。

## 尚待 Cathy 決定／未做

- [ ] 是否 commit 並 push 上 GitHub（目前只留在本機 working tree）。
- [ ] 是否部署上線（例如 Vercel / Docker 主機）；部署後分享連結才可給其他裝置開啟。
- [ ] 登入帳戶、真正寄出邀請電郵：未做（雲端分享用邀請連結，唔使登入）。
- [ ] 每日行程側欄的天氣圖示/溫度仍是建立旅程時的示意值；真實天氣以行程頁上方「目的地天氣同步」為準。
- [x] 行程頁橫額下面加資訊列（旅程名 + 日期範圍 + 黃色倒數卡），唔壓住插畫；貼紙位置／大小手機版（≤700px）同電腦版分開儲存（positions.mobile/desktop，舊資料 fallback、雲端 sanitize 同步保留）。
- [x] 手機電腦自動同步（裝置同步）：「分享與角色」/「旅行工具」開啟後用同步連結（/sync/<token>#<secret>）或同步碼連結另一部機，全部個人行程自動雙向同步（debounce 上傳、8 秒 poll、trip id+stamp+tombstone 合併、預約 PDF/相片貼紙經 device 檔案儲存跟埋、已分享行程以 editor 身份帶過去且唔重複上傳檔案）；可重新產生同步碼/取消連結/停止同步刪雲端。
