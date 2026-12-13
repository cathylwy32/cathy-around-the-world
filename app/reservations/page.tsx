'use client'

import { ClipboardList, Download, FileText, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { TripPicker } from '@/components/TripPicker'
import { deleteSharedPdf, sharedPdfUrl, uploadSharedPdf } from '@/lib/shared-sync'
import { deviceFileUrl } from '@/lib/device-sync-client'
import { useTrips } from '@/lib/store'
import { Reservation, ReservationType } from '@/lib/types'

const types: ReservationType[] = ['Boarding pass', 'Flight', 'Hotel', 'Car rental', 'Train', 'Restaurant', 'Attraction', 'Other']

type ReservationForm = {
  type: ReservationType
  date: string
  note: string
  fileName: string
  fileDataUrl: string
  fileId: string
  fileSize: number
}

const blank: ReservationForm = {
  type: 'Flight',
  date: '',
  note: '',
  fileName: '',
  fileDataUrl: '',
  fileId: '',
  fileSize: 0,
}

const formatFileSize = (bytes?: number) =>
  bytes ? ` · ${(bytes / 1024 / 1024).toFixed(1)} MB` : ''

export default function ReservationsPage() {
  const { trips, settings, addReservation, updateReservation, deleteReservation } = useTrips()
  const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]
  const [form, setForm] = useState<ReservationForm>(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [originalFileId, setOriginalFileId] = useState('')
  const [sort, setSort] = useState<'date' | 'type'>('date')
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    setEditing(null)
    setForm(blank)
    setOriginalFileId('')
    setError(null)
  }, [trip?.id])

  const reservations = useMemo(
    () =>
      [...(trip?.reservations || [])].sort((a, b) =>
        sort === 'date' ? a.date.localeCompare(b.date) : a.type.localeCompare(b.type),
      ),
    [trip, sort],
  )

  if (!trip) {
    return (
      <div className="page-wrap">
        <div className="empty-state"><h3>請先建立旅程</h3></div>
      </div>
    )
  }

  const isShared = Boolean(trip.sharedToken)
  const isViewer = trip.sharedRole === 'viewer' || (Boolean(trip.sharedViewOnly) && trip.sharedRole !== 'owner')
  const hasFormFile = Boolean(form.fileDataUrl || form.fileId)

  const set = <K extends keyof ReservationForm>(key: K, value: ReservationForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const resetForm = () => {
    setForm(blank)
    setEditing(null)
    setOriginalFileId('')
    setError(null)
  }

  const save = () => {
    if (isViewer) return
    if (!form.date && !form.note.trim() && !hasFormFile) {
      setError('請至少填寫日期、備註，或上傳 PDF 檔案。')
      return
    }
    setError(null)
    const payload = {
      type: form.type,
      date: form.date,
      note: form.note,
      fileName: form.fileName || undefined,
      // Shared trips reference the cloud file; inline copies stay local-only.
      fileDataUrl: isShared ? undefined : form.fileDataUrl || undefined,
      fileId: form.fileId || undefined,
      fileSize: form.fileId ? form.fileSize || undefined : undefined,
    }
    if (editing) updateReservation(trip.id, editing, payload)
    else addReservation(trip.id, payload)
    // Replaced or removed the PDF: clean up the old cloud file.
    if (isShared && originalFileId && originalFileId !== form.fileId) {
      void deleteSharedPdf(trip, originalFileId)
    }
    resetForm()
  }

  const edit = (item: Reservation) => {
    if (isViewer) return
    setEditing(item.id)
    setOriginalFileId(item.fileId || '')
    setForm({
      type: item.type,
      date: item.date,
      note: item.note || '',
      fileName: item.fileName || '',
      fileDataUrl: item.fileDataUrl || '',
      fileId: item.fileId || '',
      fileSize: item.fileSize || 0,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const removeFormFile = () => {
    // A just-uploaded cloud file that was never saved can go straight away;
    // the reservation's original file is deleted on save instead.
    if (isShared && form.fileId && form.fileId !== originalFileId) {
      void deleteSharedPdf(trip, form.fileId)
    }
    setForm((current) => ({ ...current, fileName: '', fileDataUrl: '', fileId: '', fileSize: 0 }))
  }

  const upload = async (file: File | undefined) => {
    if (!file || isViewer) return
    if (file.type !== 'application/pdf') {
      setError('只支援 PDF 檔案。')
      return
    }
    if (file.size > 2_500_000) {
      setError(
        isShared
          ? 'PDF 太大（上限約 2.5 MB），請壓縮後再上傳。'
          : 'PDF 太大（上限約 2.5 MB），因為檔案會保存在此瀏覽器。請壓縮後再上傳。',
      )
      return
    }
    setError(null)
    if (isShared) {
      // Upload straight to cloud storage so friends can open it too.
      setUploading(true)
      try {
        const uploaded = await uploadSharedPdf(trip, file, file.name)
        if (form.fileId && form.fileId !== originalFileId) {
          void deleteSharedPdf(trip, form.fileId)
        }
        setForm((current) => ({
          ...current,
          fileName: uploaded.fileName,
          fileDataUrl: '',
          fileId: uploaded.fileId,
          fileSize: uploaded.fileSize,
        }))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'PDF 上傳失敗，請稍後再試。')
      } finally {
        setUploading(false)
      }
      return
    }
    const reader = new FileReader()
    reader.onload = () =>
      setForm((current) => ({ ...current, fileName: file.name, fileDataUrl: String(reader.result), fileId: '', fileSize: file.size }))
    reader.onerror = () => setError('讀取 PDF 失敗，請再試一次。')
    reader.readAsDataURL(file)
  }

  const removeReservation = (item: Reservation) => {
    if (isViewer) return
    if (!window.confirm('確定要刪除這項預約嗎？')) return
    if (isShared && item.fileId) void deleteSharedPdf(trip, item.fileId)
    deleteReservation(trip.id, item.id)
    if (editing === item.id) resetForm()
  }

  const fileUrlOf = (item: Reservation) =>
    isShared && item.fileId && trip.sharedToken
      ? sharedPdfUrl(trip.sharedToken, item.fileId)
      : item.fileDataUrl ||
        (item.deviceFileId ? deviceFileUrl(item.deviceFileId) : undefined)

  return (
    <div className="page-wrap">
      <header className="page-header">
        <div>
          <span className="eyebrow">KEEP EVERY CONFIRMATION CLOSE</span>
          <h1>預約管理</h1>
          <p>
            {isShared
              ? '預約連 PDF 會同步俾一齊 plan 嘅朋友，邊個都開到嚟睇。'
              : '用最簡單的方式保存預約日期、備註與相關檔案。'}
          </p>
        </div>
        <div className="header-actions">
          <TripPicker label="旅程" />
          <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="date">按日期排序</option>
            <option value="type">按類型排序</option>
          </select>
        </div>
      </header>

      <div className="reservation-layout">
        <section className="panel reservation-form">
          <div className="panel-heading">
            <div>
              <h2>{editing ? '編輯預約' : '新增預約'}</h2>
              <p>只需要記錄類型、日期、備註及相關檔案。</p>
            </div>
            {editing && (
              <button className="mini-action" aria-label="取消編輯" onClick={resetForm}>
                <X size={16} />
              </button>
            )}
          </div>

          {isViewer && (
            <div className="form-error" role="status">
              這趟旅程目前是唯讀，你可以預覽同下載 PDF，但唔可以新增或修改預約。
            </div>
          )}

          <label>
            預約類型
            <select disabled={isViewer} value={form.type} onChange={(e) => set('type', e.target.value as ReservationType)}>
              {types.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </label>
          <label>
            日期
            <input disabled={isViewer} type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
          </label>
          <label>
            備註
            <textarea
              disabled={isViewer}
              rows={5}
              value={form.note}
              onChange={(e) => set('note', e.target.value)}
              placeholder="記下預約重點、聯絡人或其他提醒"
            />
          </label>

          <div className="file-upload">
            <Upload size={17} />
            <div>
              <strong>{uploading ? '上傳 PDF 中…' : form.fileName || '上傳 PDF 檔案'}</strong>
              <small>
                {isShared
                  ? '上傳後會同步俾朋友，喺預約卡片內預覽及下載'
                  : '上傳後可直接在預約卡片內預覽及下載'}
              </small>
            </div>
            <label className="button ghost" aria-disabled={isViewer || uploading}>
              {uploading ? '上傳中…' : '選擇檔案'}
              <input
                hidden
                type="file"
                accept="application/pdf"
                disabled={isViewer || uploading}
                onChange={(e) => {
                  void upload(e.target.files?.[0])
                  e.currentTarget.value = ''
                }}
              />
            </label>
          </div>

          {error && <div className="form-error" role="alert">{error}</div>}
          {hasFormFile && !isViewer && (
            <button type="button" className="button ghost full-button" onClick={removeFormFile}>
              移除已上傳的 PDF
            </button>
          )}
          <button className="button primary full-button" disabled={isViewer || uploading} onClick={save}>
            <Plus size={16} />
            {editing ? '保存變更' : '加入預約'}
          </button>
        </section>

        <section className="reservation-list">
          <div className="section-title-row">
            <h2>我的預約</h2>
            <span>{reservations.length} items</span>
          </div>
          {reservations.length ? (
            reservations.map((item) => {
              const fileUrl = fileUrlOf(item)
              return (
                <article className="reservation-card" key={item.id}>
                  <div className="reservation-date">
                    <strong>
                      {item.date
                        ? new Date(`${item.date}T12:00:00`).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' })
                        : '待定'}
                    </strong>
                    <small>{item.date || '未設定日期'}</small>
                  </div>
                  <div className="reservation-main">
                    <div className="reservation-title">
                      <span className="reservation-badge">{item.type}</span>
                      <h3>{item.type}</h3>
                    </div>
                    {item.note && <p className="reservation-note">{item.note}</p>}
                    {fileUrl && (
                      <div className="reservation-file">
                        <FileText size={15} />
                        <span>{item.fileName || '預約 PDF'}{formatFileSize(item.fileSize)}</span>
                        <a href={fileUrl} download={item.fileName || 'reservation.pdf'}>
                          下載 <Download size={13} />
                        </a>
                      </div>
                    )}
                    {fileUrl && (
                      <details className="pdf-preview">
                        <summary>直接檢視 PDF</summary>
                        <iframe src={fileUrl} title={item.fileName || '預約 PDF'} />
                      </details>
                    )}
                  </div>
                  {!isViewer && (
                    <div className="card-actions">
                      <button className="mini-action" aria-label="編輯預約" onClick={() => edit(item)}>
                        <Pencil size={14} />
                      </button>
                      <button className="mini-action" aria-label="刪除預約" onClick={() => removeReservation(item)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </article>
              )
            })
          ) : (
            <div className="empty-state">
              <ClipboardList size={27} />
              <h3>還沒有預約</h3>
              <p>保存一項預約，讓重要資料隨時都在。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
