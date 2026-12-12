'use client'

import { Check, Copy, Link2, MailPlus, ShieldCheck, Trash2, UserRound, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useTrips } from '@/lib/store'
import { MemberRole } from '@/lib/types'
import { TripPicker } from '@/components/TripPicker'

export default function SharePage() {
  const { trips, settings, updateTrip, addMember, updateMember, removeMember } = useTrips(); const trip = trips.find((item) => item.id === settings.activeTripId) || trips[0]; const [email, setEmail] = useState(''); const [name, setName] = useState(''); const [role, setRole] = useState<MemberRole>('companion'); const [copied, setCopied] = useState(false); const [error, setError] = useState<string | null>(null)
  if (!trip) return <div className="page-wrap"><div className="empty-state"><h3>請先建立旅程</h3></div></div>
  const link = typeof window !== 'undefined' ? `${window.location.origin}/share/${trip.shareToken}` : `/share/${trip.shareToken}`
  const invite = () => {
    const cleanEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) { setError('請輸入正確的 Email。'); return }
    if (trip.members.some((member) => member.email.toLowerCase() === cleanEmail)) { setError('這位旅伴已經在名單內。'); return }
    setError(null)
    addMember(trip.id, { name: name.trim() || cleanEmail.split('@')[0], email: cleanEmail, role, status: 'invited' })
    setEmail(''); setName('')
  }
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(link)
      setCopied(true); setError(null); window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('未能自動複製，請手動複製上方連結。')
    }
  }
  return <div className="page-wrap"><header className="page-header"><div><span className="eyebrow">TRAVEL TOGETHER</span><h1>分享與角色</h1><p>邀請旅伴一起看見旅程，並清楚管理每個人的編輯權限。</p></div><div className="header-actions"><TripPicker label="旅程" /><span className={`status-pill ${trip.shareEnabled ? 'share-on' : ''}`}><span className="status-dot" />{trip.shareEnabled ? '分享中' : '尚未分享'}</span></div></header><div className="share-grid"><section className="panel"><div className="panel-heading"><div><h2>分享這趟旅程</h2><p>開啟後會產生一條可撤銷的邀請連結。</p></div><button type="button" className={`toggle ${trip.shareEnabled ? 'on' : ''}`} aria-pressed={trip.shareEnabled} aria-label={trip.shareEnabled ? '停止分享' : '開啟分享'} onClick={() => updateTrip(trip.id, { shareEnabled: !trip.shareEnabled })}><span /></button></div><div className="share-link-box"><Link2 size={17} /><span>{link}</span><button onClick={copy} aria-label="複製分享連結">{copied ? <Check size={16} /> : <Copy size={16} />}</button></div><div className="toolbox-note"><ShieldCheck size={15} /><span>目前為 LocalStorage 示範模式：角色與分享設定會保存於此瀏覽器。要讓不同裝置真正安全同步，需要接上登入、資料庫與伺服器權限檢查。</span></div><div className="invite-form"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="旅伴姓名" /><input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="朋友或家人的 Email" type="email" /><select value={role} onChange={(e) => setRole(e.target.value as MemberRole)}><option value="companion">旅伴：可查看／參與編輯</option><option value="planner">策劃人：可管理全部內容</option></select><button className="button primary" onClick={invite}><MailPlus size={16} />保存邀請</button></div>{error && <div className="form-error" role="alert">{error}</div>}<p className="muted-small">邀請只會保存在此瀏覽器，不會寄出電郵；請自行把上方分享連結傳給旅伴。</p></section><section className="panel"><div className="panel-heading"><div><h2>旅伴名單</h2><p>策劃人可以調整角色或移除成員。</p></div><UsersRound size={18} /></div><div className="member-list">{trip.members.map((member) => <div className="member-row" key={member.id}><span className="member-avatar"><UserRound size={16} /></span><div><strong>{member.name}</strong><small>{member.email}</small></div>{member.status === 'owner' ? <span className="role-badge owner">擁有者</span> : <><select className="member-role" value={member.role} onChange={(e) => updateMember(trip.id, member.id, { role: e.target.value as MemberRole })}><option value="planner">策劃人</option><option value="companion">旅伴</option></select><button className="mini-action" aria-label={`移除${member.name}`} onClick={() => { if (window.confirm(`確定要移除「${member.name}」嗎？`)) removeMember(trip.id, member.id) }}><Trash2 size={14} /></button></>}</div>)}</div></section></div></div>
}
