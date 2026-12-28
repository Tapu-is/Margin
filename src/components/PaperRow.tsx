import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { formatDate } from '../lib/dates'
import { formatDelta, formatMarks } from '../lib/format'
import { getTestStats, type TestDelta } from '../lib/metrics'
import type { Paper } from '../types'

// oxlint-disable-next-line react/only-export-components
export function deltaClass(points: number | undefined): string {
  if (points === undefined || Math.abs(points) < 0.5) return 'delta-flat'
  return points > 0 ? 'delta-up' : 'delta-down'
}

// oxlint-disable-next-line react/only-export-components
export function deltaText(delta: TestDelta | undefined): string {
  if (!delta || delta.deltaPts === undefined) return 'Baseline'
  return formatDelta(delta.deltaPts)
}

export function PaperRow({ paper, delta, compact = false }: { paper: Paper; delta?: TestDelta; compact?: boolean }) {
  const stats = getTestStats(paper)
  const pct = Math.round(stats.pct * 100)
  return (
    <Link
      to={`/papers/${paper.id}`}
      className={compact ? 'paper-row paper-row--compact' : 'paper-row'}
      aria-label={`${paper.title}, ${formatDate(paper.date)}, ${pct} percent`}
    >
      <div className="paper-date" aria-hidden="true">
        {formatDate(paper.date, 'short')}
        <span>{paper.date.slice(0, 4)}</span>
      </div>
      <div className="paper-main">
        <div className="paper-title">{paper.title}</div>
        <div className="paper-meta">
          <span className="paper-mobile-date">{formatDate(paper.date, 'short')} · </span>
          <span>{paper.paperType}</span>
          <span aria-hidden="true">·</span>
          <span>{paper.track}</span>
          <span aria-hidden="true">·</span>
          <span>Class {paper.classLevel}</span>
        </div>
      </div>
      <div className="paper-score">
        <strong>{pct}%</strong>
        <span>
          {formatMarks(stats.totalMarks)}/{formatMarks(stats.totalMax)} marks
        </span>
      </div>
      <div className={`paper-delta ${deltaClass(delta?.deltaPts)}`} title="Change from the average of the previous up to three papers">
        {deltaText(delta)}
      </div>
      <ChevronRight className="paper-chevron" size={18} aria-hidden="true" />
    </Link>
  )
}
