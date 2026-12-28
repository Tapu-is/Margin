import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../components/Dialog'
import { deltaClass } from '../components/PaperRow'
import { useToast } from '../components/Toast'
import { formatDate } from '../lib/dates'
import {
  formatDelta,
  formatMarks,
  formatPct,
  formatSeconds,
  MISTAKE_COLORS,
  pluralize,
} from '../lib/format'
import {
  getDeltasById,
  getMistakeTotals,
  getSectionAccuracy,
  getSectionPct,
  getTestStats,
  sectionHasCounts,
} from '../lib/metrics'
import { sectionLabel } from '../lib/subjects'
import { useApp } from '../state/AppContext'
import { MISTAKE_KEYS, MISTAKE_LABELS, type PaperSection } from '../types'

export function PaperDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { papers, chapters, subjects, deletePaper } = useApp()
  const { notify } = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const paper = papers.find((entry) => entry.id === id)

  if (!paper) {
    return (
      <>
        <div className="page-head">
          <div className="page-head-main">
            <p className="eyebrow">Paper record</p>
            <h1 className="page-title">Paper not found</h1>
          </div>
        </div>
        <div className="empty-state">
          <strong>That paper is not in this record</strong>
          <span>It may have been deleted, or the link may be from a different browser.</span>
          <Link to="/papers" className="btn btn--primary">
            Back to all papers
          </Link>
        </div>
      </>
    )
  }

  const stats = getTestStats(paper)
  const delta = getDeltasById(papers)[paper.id]
  const chapterMap = new Map(chapters.map((chapter) => [chapter.id, chapter]))
  const sectionName = (section: PaperSection) =>
    sectionLabel(
      subjects.find((subject) => subject.id === section.subjectId),
      section.part,
    )

  const chapterRows = paper.sections.flatMap((section) =>
    section.chapterResults.map((result) => ({
      result,
      section,
      chapter: chapterMap.get(result.chapterId),
    })),
  )
  const mistakeTotals = getMistakeTotals([paper])
  const maxMistake = Math.max(1, ...MISTAKE_KEYS.map((key) => mistakeTotals[key]))
  const totalMistakes = MISTAKE_KEYS.reduce((sum, key) => sum + mistakeTotals[key], 0)

  async function handleDelete() {
    if (!paper) return
    await deletePaper(paper.id)
    setConfirmDelete(false)
    notify(`“${paper.title}” deleted. Automatic chapter suggestions were recalculated.`)
    navigate('/papers')
  }

  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <Link to="/papers" className="text-link">
          <ArrowLeft size={15} aria-hidden="true" />
          All papers
        </Link>
      </div>

      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">
            {paper.paperType} · {formatDate(paper.date, 'long')}
          </p>
          <h1 className="page-title">{paper.title}</h1>
          <p className="page-sub">
            {paper.track}, Class {paper.classLevel}, {pluralize(paper.sections.length, 'section')}
          </p>
        </div>
        <div className="page-head-actions">
          <Link to={`/papers/${paper.id}/edit`} className="btn">
            <Pencil size={16} aria-hidden="true" />
            Edit paper
          </Link>
          <button type="button" className="btn btn--danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>

      <div className="stack">
        <section className="panel" aria-label="Score summary">
          <div className="row-wrap" style={{ marginBottom: 18 }}>
            <span className="tag">{paper.paperType}</span>
            <span className="tag">{paper.track}</span>
            <span className="tag">Class {paper.classLevel}</span>
            {typeof paper.durationMin === 'number' && <span className="tag">{paper.durationMin} min</span>}
          </div>

          <div className="score-hero">
            <div className="score-big">
              {formatMarks(stats.totalMarks)}
              <small> / {formatMarks(stats.totalMax)}</small>
            </div>
            <div className="score-side">
              <strong>{formatPct(stats.pct, 1)}</strong>
              <span className={deltaClass(delta?.deltaPts)} style={{ fontWeight: 700, fontSize: 14 }}>
                {delta?.deltaPts !== undefined
                  ? `${formatDelta(delta.deltaPts)} vs previous average`
                  : 'Baseline: no earlier paper to compare'}
              </span>
            </div>
          </div>

          {stats.hasCounts ? (
            <div className="mini-stats">
              <div>
                <div className="mini-stat-label">Accuracy</div>
                <div className="mini-stat-value">{formatPct(stats.accuracy ?? 0)}</div>
                <div className="mini-stat-meta">
                  {stats.correct} correct of {stats.attempted} attempted
                </div>
              </div>
              <div>
                <div className="mini-stat-label">Attempt rate</div>
                <div className="mini-stat-value">{formatPct(stats.attemptRate ?? 0)}</div>
                <div className="mini-stat-meta">
                  {stats.attempted} of {stats.questions} questions
                </div>
              </div>
              <div>
                <div className="mini-stat-label">Time per question</div>
                <div className="mini-stat-value">
                  {stats.timePerQuestion !== undefined ? formatSeconds(stats.timePerQuestion * 60) : '—'}
                </div>
                <div className="mini-stat-meta">
                  {paper.durationMin
                    ? `${paper.durationMin} min paper, ${stats.attempted} attempted`
                    : 'Add the paper duration to compute'}
                </div>
              </div>
            </div>
          ) : (
            <p className="chart-note" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--rule-soft)' }}>
              No question counts on this paper, so accuracy, attempt rate and time per question are left blank.{' '}
              <Link to={`/papers/${paper.id}/edit`} className="text-link" style={{ fontSize: 'inherit' }}>
                Add counts
              </Link>
            </p>
          )}

          {paper.notes && (
            <div style={{ marginTop: 20 }}>
              <div className="mini-stat-label" style={{ marginBottom: 8 }}>
                Your notes
              </div>
              <div className="notes-block">{paper.notes}</div>
            </div>
          )}
        </section>

        <section className="panel" aria-labelledby="sections-title">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" id="sections-title">
                Subject breakdown
              </h2>
              <p className="panel-sub">Marks, attempt and accuracy by section.</p>
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Section</th>
                  <th scope="col" className="align-right">
                    Marks
                  </th>
                  <th scope="col" className="align-right">
                    Score
                  </th>
                  <th scope="col" className="align-right">
                    Attempted
                  </th>
                  <th scope="col" className="align-right">
                    Accuracy
                  </th>
                </tr>
              </thead>
              <tbody>
                {paper.sections.map((section) => {
                  const accuracy = getSectionAccuracy(section)
                  const hasCounts = sectionHasCounts(section)
                  const subject = subjects.find((entry) => entry.id === section.subjectId)
                  return (
                    <tr key={section.id}>
                      <td>
                        <span className="cell-strong">{sectionName(section)}</span>
                        {section.part && subject && <div className="ruled-meta">{subject.name} · {section.part}</div>}
                      </td>
                      <td className="align-right">
                        {formatMarks(section.marksObtained)} / {formatMarks(section.maxMarks)}
                      </td>
                      <td className="align-right cell-strong">{formatPct(getSectionPct(section))}</td>
                      <td className="align-right">
                        {hasCounts ? `${section.attempted} of ${section.totalQuestions}` : '—'}
                      </td>
                      <td className="align-right">{accuracy !== undefined ? formatPct(accuracy) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid-2">
          <section className="panel" aria-labelledby="chapter-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="chapter-title">
                  Chapter results
                </h2>
                <p className="panel-sub">The topics this paper tested, with the marks you lost or kept.</p>
              </div>
            </div>
            {chapterRows.length === 0 ? (
              <div className="chart-empty">
                <strong>No chapter scores on this paper</strong>
                <span>
                  Subject totals show where marks went. Chapter scores tell Margin which topic to reopen, so re-learning
                  suggestions get specific.
                </span>
                <Link to={`/papers/${paper.id}/edit`} className="btn btn--sm" style={{ marginTop: 6 }}>
                  Add chapter results
                </Link>
              </div>
            ) : (
              <>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Chapter</th>
                        <th scope="col" className="align-right">
                          Marks
                        </th>
                        <th scope="col" className="align-right">
                          Score
                        </th>
                        <th scope="col">Logged cause</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chapterRows.map(({ result, section, chapter }) => {
                        const pct = Math.max(0, Math.min(1, result.marksObtained / result.maxMarks))
                        return (
                          <tr key={result.id}>
                            <td>
                              <span className="cell-strong">{chapter?.title ?? 'Removed chapter'}</span>
                              <div className="ruled-meta">
                                {sectionName(section)} · Class {chapter?.classLevel ?? paper.classLevel}
                                {chapter?.unit ? ` · ${chapter.unit}` : ''}
                              </div>
                            </td>
                            <td className="align-right">
                              {formatMarks(result.marksObtained)} / {formatMarks(result.maxMarks)}
                            </td>
                            <td className="align-right cell-strong">{formatPct(pct)}</td>
                            <td>{result.mistake ? MISTAKE_LABELS[result.mistake] : '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="chart-note">
                  These results feed automatic coverage and retention in Syllabus. Chapters you have rated by hand are
                  left alone.
                </p>
              </>
            )}
          </section>

          <section className="panel" aria-labelledby="mistakes-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="mistakes-title">
                  Mistake log
                </h2>
                <p className="panel-sub">What kind of errors cost marks on this paper.</p>
              </div>
            </div>
            {totalMistakes === 0 ? (
              <div className="chart-empty">
                <strong>No mistakes logged</strong>
                <span>
                  Count the errors you made in each section when editing the paper. Five short numbers are enough to
                  reveal a pattern across papers.
                </span>
                <Link to={`/papers/${paper.id}/edit`} className="btn btn--sm" style={{ marginTop: 6 }}>
                  Add mistakes
                </Link>
              </div>
            ) : (
              <>
                <div className="bar-list">
                  {MISTAKE_KEYS.map((key) => {
                    const count = mistakeTotals[key]
                    return (
                      <div className="bar-row" key={key}>
                        <div className="bar-row-head">
                          <span className="bar-row-name">{MISTAKE_LABELS[key]}</span>
                          <span className="bar-row-val">{count}</span>
                        </div>
                        <div
                          className="bar-track"
                          role="img"
                          aria-label={`${MISTAKE_LABELS[key]}: ${count} of ${totalMistakes} logged mistakes`}
                        >
                          <div
                            className={count === 0 ? 'bar-fill bar-fill--empty' : 'bar-fill'}
                            style={{ width: `${(count / maxMistake) * 100}%`, background: MISTAKE_COLORS[key] }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="chart-note">
                  {totalMistakes} {totalMistakes === 1 ? 'mistake' : 'mistakes'} logged on this paper. Bars are scaled to
                  the largest cause.
                </p>
              </>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this paper?"
        confirmLabel="Delete paper"
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      >
        <p>
          <strong>“{paper.title}”</strong> and its subject, chapter and mistake entries will be removed from this
          browser. Automatic chapter suggestions are recalculated without it.
        </p>
        <p style={{ marginTop: 10 }}>This cannot be undone. Export a backup first if you might want it back.</p>
      </ConfirmDialog>
    </>
  )
}
