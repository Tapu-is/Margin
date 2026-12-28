import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, PenLine, Plus } from 'lucide-react'
import { ChartFrame, ScoreChart, legendDotStyle } from '../components/Charts'
import { PaperRow } from '../components/PaperRow'
import { RevisionRow } from '../components/RevisionRow'
import { daysBetween, formatDate, startOfWeekISO, todayISO, todayLong } from '../lib/dates'
import { generateFeedback, getProgressSnapshot } from '../lib/feedback'
import {
  formatDelta,
  formatPct,
  GOAL_LABELS,
  goalRelevantSubjectIds,
  greetingForHour,
  pluralize,
} from '../lib/format'
import {
  buildScoreSeries,
  getDeltasById,
  getLatestTrend,
  getOrderedTests,
  getTestsNewestFirst,
} from '../lib/metrics'
import { getRevisionQueue } from '../lib/progress'
import { useApp } from '../state/AppContext'
import type { Subject } from '../types'

export function Dashboard() {
  const { papers, profile, chapters, subjects, progress, settings, toggleFocusAction } = useApp()
  const today = todayISO()
  const ordered = getOrderedTests(papers)
  const latestTrend = getLatestTrend(papers)
  const snapshot = getProgressSnapshot(progress, chapters, profile, today)
  const queue = getRevisionQueue(progress, chapters, today)
  const report = generateFeedback({ tests: papers, profile, chapters, subjects, progress, today, mode: 'full' })

  const week = startOfWeekISO(today)
  const doneIds = new Set(settings.focusCompletions[week] ?? [])
  const doneCount = report.focus.filter((action) => doneIds.has(action.id)).length

  const recentPapers = getTestsNewestFirst(papers).slice(0, 4)
  const deltas = getDeltasById(papers)
  const series = buildScoreSeries(papers)
  const recentSeries = series.slice(-10)

  const loggedLast30 = ordered.filter((paper) => {
    const age = daysBetween(paper.date, today)
    return age >= 0 && age < 30
  }).length

  const firstName = profile.name.trim().split(/\s+/)[0]
  const [greeting] = useState(() => greetingForHour(new Date().getHours()))
  const goalSubjectIds = goalRelevantSubjectIds(profile.goal)
  const goalSubjects = goalSubjectIds
    .map((id) => subjects.find((subject) => subject.id === id))
    .filter((subject): subject is Subject => Boolean(subject))

  const subCopy =
    papers.length === 0
      ? 'Nothing to read yet. One paper is enough to start, and marks alone are enough for the first entry.'
      : `What your ${pluralize(papers.length, 'paper')}, ${pluralize(snapshot.completed, 'completed chapter')} and revision queue say today.`

  const revisionMeta =
    queue.items.length === 0
      ? 'No revisions scheduled'
      : queue.overdue.length > 0
        ? `${pluralize(queue.overdue.length, 'chapter')} overdue · ${snapshot.relearn} to re-learn`
        : `${snapshot.relearn} to re-learn · ${snapshot.revise} for revision`

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">{todayLong()}</p>
          <h1 className="page-title">
            {greeting}
            {firstName ? `, ${firstName}` : ''}.
          </h1>
          <p className="page-sub">{subCopy}</p>
        </div>
        <div className="page-head-actions">
          <Link to="/papers/new" className="btn btn--primary">
            <Plus size={18} aria-hidden="true" />
            Log a paper
          </Link>
        </div>
      </div>

      <article className="lead-note" data-tone={report.lead.tone} aria-labelledby="lead-title">
        <div className="lead-kicker">
          <PenLine size={14} aria-hidden="true" />
          Examiner’s note
        </div>
        <h2 className="lead-title" id="lead-title">
          {report.lead.title}
        </h2>
        <p className="lead-body">{report.lead.body}</p>
        {report.lead.evidence && (
          <p className="evidence">
            <strong>Evidence</strong>
            {report.lead.evidence}
          </p>
        )}
        <div className="lead-actions">
          {report.lead.ctaPath && report.lead.ctaLabel && (
            <Link to={report.lead.ctaPath} className="text-link">
              {report.lead.ctaLabel}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          {!report.hasTests && (
            <Link to="/syllabus" className="text-link">
              Open the syllabus
            </Link>
          )}
        </div>
      </article>

      <div className="stat-strip">
        <div className="stat">
          <div className="stat-label">Latest paper</div>
          <div className="stat-value">{latestTrend ? formatPct(latestTrend.latestPct) : '—'}</div>
          <div className="stat-meta">
            {latestTrend
              ? `${latestTrend.latest.title} · ${formatDate(latestTrend.latest.date, 'short')}${
                  latestTrend.deltaPts !== undefined ? ` · ${formatDelta(latestTrend.deltaPts)} vs prior average` : ''
                }`
              : 'No papers yet'}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Papers logged</div>
          <div className="stat-value">{papers.length}</div>
          <div className="stat-meta">
            {papers.length > 0 ? `${loggedLast30} in the last 30 days` : 'Your first one starts the record'}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Syllabus done</div>
          <div className="stat-value">
            {Math.round(snapshot.coveragePct * 100)}% <small>{GOAL_LABELS[profile.goal]}</small>
          </div>
          <div className="stat-meta">
            {snapshot.completed} of {snapshot.total} chapters completed
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Due for revision</div>
          <div className="stat-value">{snapshot.dueNow}</div>
          <div className="stat-meta">{revisionMeta}</div>
        </div>
      </div>

      <div className="stack">
        <div className="grid-2">
          <ChartFrame
            title="Score trail"
            subtitle={
              recentSeries.length > 0
                ? series.length > recentSeries.length
                  ? `Last 10 of ${series.length} papers, as a share of maximum marks.`
                  : `${pluralize(series.length, 'paper')}, as a share of maximum marks.`
                : undefined
            }
            legend={
              recentSeries.length > 1 ? (
                <>
                  <span className="legend-item">
                    <span className="legend-line" style={legendDotStyle('#7AA7FF')} />
                    Paper score
                  </span>
                  <span className="legend-item">
                    <span className="legend-line legend-line--dashed" style={legendDotStyle('#F4D35E')} />
                    3-paper average
                  </span>
                </>
              ) : undefined
            }
            table={
              recentSeries.length > 0
                ? {
                    columns: ['Date', 'Paper', 'Score', '3-paper average'],
                    rows: [...recentSeries].reverse().map((point) => [
                      point.label,
                      point.title,
                      `${point.pct.toFixed(1)}%`,
                      `${point.rolling.toFixed(1)}%`,
                    ]),
                  }
                : undefined
            }
          >
            {recentSeries.length > 0 ? (
              <ScoreChart data={recentSeries} showRolling={recentSeries.length > 1} />
            ) : (
              <div className="chart-empty">
                <strong>No line yet</strong>
                <span>
                  Log a paper and its score is plotted as a percentage of the maximum. Two papers add a rolling average.
                </span>
                <Link to="/papers/new" className="btn btn--sm" style={{ marginTop: 6 }}>
                  Log a paper
                </Link>
              </div>
            )}
          </ChartFrame>

          <section className="panel" aria-labelledby="focus-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="focus-title">
                  This week’s focus
                </h2>
                <p className="panel-sub">Tick a move when it is done. Ticks start fresh each Monday.</p>
              </div>
              {report.focus.length > 0 && (
                <span className="tag" aria-label={`${doneCount} of ${report.focus.length} focus actions done this week`}>
                  {doneCount} of {report.focus.length} done
                </span>
              )}
            </div>
            {report.focus.length === 0 ? (
              <p className="focus-empty">
                No action is asking for attention yet. Log your next paper and Margin will pick up the thread.
              </p>
            ) : (
              <ul className="focus-list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {report.focus.map((action) => {
                  const checked = doneIds.has(action.id)
                  return (
                    <li className="focus-item" key={action.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        className="focus-toggle"
                        onClick={() => void toggleFocusAction(action.id)}
                      >
                        <span className="focus-bubble" aria-hidden="true">
                          <Check size={14} strokeWidth={3.2} />
                        </span>
                        <span>
                          <span className="focus-text">{action.text}</span>
                          {action.evidence && <span className="focus-evidence">{action.evidence}</span>}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="grid-2">
          <section className="panel" aria-labelledby="revision-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="revision-title">
                  Revision queue
                </h2>
                <p className="panel-sub">Re-learn and revision chapters, earliest due first.</p>
              </div>
              <Link to="/syllabus?tab=revision" className="text-link">
                Full queue
              </Link>
            </div>
            {queue.items.length === 0 ? (
              <div className="chart-empty">
                <strong>Nothing due.</strong>
                <span>
                  Finish a chapter in Syllabus and its first revision date is set. Weak chapter results from papers land
                  here automatically too.
                </span>
                <Link to="/syllabus" className="btn btn--sm" style={{ marginTop: 6 }}>
                  Open syllabus
                </Link>
              </div>
            ) : (
              <div>
                {queue.items.slice(0, 4).map((item) => (
                  <RevisionRow key={item.chapter.id} item={item} />
                ))}
                {queue.items.length > 4 && (
                  <p className="chart-note">
                    {queue.items.length - 4} more waiting.{' '}
                    <Link to="/syllabus?tab=revision" className="text-link" style={{ fontSize: 'inherit' }}>
                      Open the full queue
                    </Link>
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="coverage-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="coverage-title">
                  Syllabus coverage
                </h2>
                <p className="panel-sub">{GOAL_LABELS[profile.goal]} subjects · Class 11 and 12</p>
              </div>
              <Link to="/syllabus" className="text-link">
                Open syllabus
              </Link>
            </div>
            <div className="bar-list">
              {goalSubjects.map((subject) => {
                const subjectChapters = chapters.filter((chapter) => chapter.subjectId === subject.id)
                const completed = subjectChapters.filter(
                  (chapter) => progress[chapter.id]?.coverage === 'completed',
                ).length
                const pct = subjectChapters.length > 0 ? completed / subjectChapters.length : 0
                const relearn = subjectChapters.filter(
                  (chapter) => progress[chapter.id]?.retention === 'relearn',
                ).length
                const revise = subjectChapters.filter(
                  (chapter) => progress[chapter.id]?.retention === 'revise',
                ).length
                return (
                  <div className="bar-row" key={subject.id}>
                    <div className="bar-row-head">
                      <span className="bar-row-name">
                        <span className="chip-dot" style={{ background: subject.color }} aria-hidden="true" />
                        {subject.name}
                      </span>
                      <span className="bar-row-val">
                        {Math.round(pct * 100)}%
                        <small>
                          {completed}/{subjectChapters.length}
                        </small>
                      </span>
                    </div>
                    <div
                      className="bar-track"
                      role="img"
                      aria-label={`${subject.name}: ${completed} of ${subjectChapters.length} chapters completed`}
                    >
                      <div
                        className={completed === 0 ? 'bar-fill bar-fill--empty' : 'bar-fill'}
                        style={{ width: `${Math.round(pct * 100)}%`, background: subject.color }}
                      />
                    </div>
                    <div className="bar-row-sub">
                      {completed === subjectChapters.length
                        ? 'All chapters completed'
                        : `${subjectChapters.length - completed} chapters still open`}
                      {relearn > 0 ? ` · ${relearn} to re-learn` : ''}
                      {revise > 0 ? ` · ${revise} for revision` : ''}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        <section aria-labelledby="recent-title">
          <div className="section-head">
            <div>
              <h2 className="section-title" id="recent-title">
                Recent papers
              </h2>
              <p className="section-sub">Newest first. The arrow column compares each paper with the up-to-three before it.</p>
            </div>
            <Link to="/papers" className="text-link">
              All papers
            </Link>
          </div>
          {recentPapers.length === 0 ? (
            <div className="empty-state">
              <strong>No papers logged</strong>
              <span>
                Start with the last test you got back. Marks alone are enough for the first entry; question counts and
                chapter results can come later.
              </span>
              <Link to="/papers/new" className="btn btn--primary">
                Log your first paper
              </Link>
            </div>
          ) : (
            <div className="panel panel--flush">
              <div className="panel-pad-x" style={{ paddingTop: 4, paddingBottom: 4 }}>
                <div className="paper-list" style={{ borderTop: 0 }}>
                  {recentPapers.map((paper) => (
                    <PaperRow key={paper.id} paper={paper} delta={deltas[paper.id]} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
