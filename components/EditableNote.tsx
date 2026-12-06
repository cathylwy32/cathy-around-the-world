'use client'

import { Check, Pencil, X } from 'lucide-react'
import { useEffect, useState } from 'react'

const DEFAULT_NOTE = '慢慢來，風景一直都在。'

type EditableNoteProps = { storageKey?: string; defaultValue?: string; className?: string }

export function EditableNote({ storageKey = 'cathy-world-note-v1', defaultValue = DEFAULT_NOTE, className = '' }: EditableNoteProps) {
  const [note, setNote] = useState(defaultValue)
  const [draft, setDraft] = useState(defaultValue)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey)
    if (saved) { setNote(saved); setDraft(saved) }
  }, [storageKey])

  const save = () => {
    const next = draft.trim() || defaultValue
    setNote(next); setDraft(next); setEditing(false); window.localStorage.setItem(storageKey, next)
  }

  if (!editing) return <div className={`editable-note ${className}`}><span className="editable-note-text">{note}</span><button className="note-edit-button" onClick={() => setEditing(true)} aria-label="編輯首頁提示句子"><Pencil size={14} /></button></div>
  return <div className={`editable-note editing ${className}`}><input autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') save(); if (event.key === 'Escape') { setDraft(note); setEditing(false) } }} aria-label="首頁提示句子" /><div className="note-edit-actions"><button onClick={save} aria-label="保存句子"><Check size={14} /></button><button onClick={() => { setDraft(note); setEditing(false) }} aria-label="取消編輯"><X size={14} /></button></div></div>
}
