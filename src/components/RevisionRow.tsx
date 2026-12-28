import { useState } from 'react'
import { dueLabel, todayISO } from '../lib/dates'
import { pluralize, RETENTION_LABELS } from '../lib/format'
import type { RevisionQueueItem } from '../lib/progress'
import { useApp } from '../state/AppContext'
import { useToast } from './Toast'

export function RevisionRow({ item, showSubject = true }: { item: RevisionQueueItem; showSubject?: boolean }) {
  const { markRevised, setSolid, subjects } = useApp()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const title = item.chapter.title
  const subject = subjects.find((entry) => entry.id === item.chapter.subjectId)
  const isRelearn = item.progress.retention === 'relearn'
  const dueTone = item.bucket === 'overdue' ? 'due-overdue' : item.bucket === 'today' ? 'due-today' : 'due-soon'

  async function handleRevised() {
    if (busy) return
    setBusy(true)
    try {
      const next = await markRevised(item.chapter.id)
      notify(
        next.nextRevisionAt
          ? `“${title}” revised. Next check ${dueLabel(next.nextRevisionAt, todayISO()).toLowerCase()}.`
          : `“${title}” marked revised.`,
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleSolid() {
    if (busy) return
    setBusy(true)
    try {
      await setSolid(item.chapter.id)
      notify(`“${title}” marked solid. No revision due while it stays solid.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="queue-row">
      <div className="queue-main">
        <div className="queue-title">{title}</div>
        <div className="queue-meta">
          <span className={isRelearn ? 'tag tag--coral' : 'tag tag--amber'}>{RETENTION_LABELS[item.progress.retention]}</span>
          {showSubject && (
            <span>
              {subject?.name ?? item.chapter.subjectId} · Class {item.chapter.classLevel}
            </span>
          )}
          <span className={dueTone}>{dueLabel(item.dueISO, todayISO())}</span>
          {item.progress.revisionCount > 0 && <span>· {pluralize(item.progress.revisionCount, 'revision')} done</span>}
        </div>
      </div>
      <div className="queue-actions">
        <button type="button" className="btn btn--sm" onClick={handleRevised} disabled={busy}>
          Revised today
        </button>
        <button type="button" className="btn btn--sm btn--ghost" onClick={handleSolid} disabled={busy}>
          Mark solid
        </button>
      </div>
    </div>
  )
}
