'use client'

import { ArrowLeft, Check, ExternalLink, ImagePlus, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { StickerLibraryPanel } from '@/components/StickerLibraryPanel'
import { getStickerPages, normalizeStudioTargetPage } from '@/lib/sticker-utils'
import { useTrips } from '@/lib/store'

export default function StudioPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const { getTrip, setStudioTargetPage, setStickerEditOpen, setStickersLockedForPage, setSelectedStickerId } = useTrips()
  const trip = getTrip(params.id)
  const [targetPage, setTargetPage] = useState(`/trip/${params.id}`)

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('page')
    const initialPage = normalizeStudioTargetPage(param, params.id)
    setTargetPage(initialPage)
    setStudioTargetPage(initialPage)
    return () => {
      setStudioTargetPage(null)
    }
  }, [params.id, setStudioTargetPage])

  if (!trip) {
    return (
      <div className="page-wrap">
        <div className="empty-state"><h3>找不到這趟旅程</h3></div>
      </div>
    )
  }

  const pageOptions = getStickerPages(trip.id)
  const currentOptionExists = pageOptions.some((item) => item.path === targetPage)
  const placed = trip.stickers.filter((sticker) => sticker.kind !== 'library' && sticker.pageKey === targetPage)

  const handlePageChange = (nextPage: string) => {
    setTargetPage(nextPage)
    setStudioTargetPage(nextPage)
    setSelectedStickerId(null)
  }

  const lockAndReturn = () => {
    setStickersLockedForPage(trip.id, targetPage, true)
    setSelectedStickerId(null)
    router.push(targetPage)
  }

  const openLivePageEditor = () => {
    setSelectedStickerId(null)
    setStickerEditOpen(true)
    router.push(targetPage)
  }

  return (
    <div className="page-wrap">
      <div className="detail-top">
        <button type="button" className="back-link" onClick={() => router.push(targetPage)}>
          <ArrowLeft size={15} />回到目前頁面
        </button>
      </div>

      <header className="page-header">
        <div>
          <span className="eyebrow">TRIP STUDIO</span>
          <h1>旅程貼貼紙</h1>
          <p>從右側拖曳或點「貼到此頁」自由擺放、縮放與旋轉；完成後按「固定貼圖並返回」即可鎖定保存。</p>
        </div>
        <div className="header-actions">
          <button type="button" className="button ghost" onClick={openLivePageEditor}>
            <ExternalLink size={15} />去該頁直接對位
          </button>
          <button type="button" className="button primary" onClick={lockAndReturn}>
            <Lock size={15} />固定貼圖並返回
          </button>
        </div>
      </header>

      <div className="global-studio-layout">
        <section className="panel studio-instructions">
          <div className="studio-target-bar">
            <label className="studio-page-select">
              <span>裝飾目標頁面</span>
              <select value={targetPage} onChange={(event) => handlePageChange(event.target.value)}>
                {pageOptions.map((option) => (
                  <option key={option.path} value={option.path}>{option.label}（{option.path}）</option>
                ))}
                {!currentOptionExists && <option value={targetPage}>{targetPage}</option>}
              </select>
            </label>
            <div className="studio-placement-count">
              <Check size={15} />此頁已加入 {placed.length} 張貼紙
            </div>
          </div>

          <div className="global-sticker-empty">
            <ImagePlus size={28} />
            <h2>自由貼貼紙畫布</h2>
            <p>
              你可以把右側素材直接拖曳到這片畫布任意位置，或點「貼到此頁」放到畫面中央。
              點一下貼紙可顯示縮放手把與旋轉／固定／刪除按鈕；想看著實際頁面排版，按右上角「去該頁直接對位」即可！
            </p>
          </div>
        </section>

        <aside className="studio-sidebar panel">
          <div className="panel-heading">
            <div>
              <h2>貼紙素材庫</h2>
              <p>管理素材並放置到「{pageOptions.find((item) => item.path === targetPage)?.label || targetPage}」</p>
            </div>
          </div>
          <StickerLibraryPanel trip={trip} targetPage={targetPage} />
        </aside>
      </div>
    </div>
  )
}
