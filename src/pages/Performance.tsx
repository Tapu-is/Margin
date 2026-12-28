import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, Filter, PenLine, RotateCcw } from 'lucide-react'
import { AccuracyScatter, ChartFrame, ScoreChart, SubjectProgressionChart, legendDotStyle } from '../components/Charts'
import { todayISO } from '../lib/dates'
import { generateFeedback } from '../lib/feedback'
import { formatMarks, formatPct, formatSeconds, GOAL_LABELS, MISTAKE_COLORS, pluralize } from '../lib/format'
import {
  buildAccuracySeries,
  buildScoreSeries,
  buildSubjectProgression,
  buildTimeSeries,
  filterTests,
  getChapterStats,
  getMistakeEntries,
  getMistakeTotals,
  getOrderedTests,
  getSubjectGroupStats,
  type PerformanceFilters,
} from '../lib/metrics'
import { useApp } from '../state/AppContext'
import { CLASS_LEVELS, EXAM_TRACKS, MISTAKE_LABELS, type ClassLevel, type ExamTrack, type Paper } from '../types'

function narrowToSubject(tests: Paper[], subjectKey: string | undefined): Paper[] {
  if (!subjectKey) return tests
  return tests.flatMap((paper) => {
    const sections = paper.sections.filter((section) => section.subjectId === subjectKey)
    if (sections.length === 0) return []
    return [{ ...paper, sections }]
  })
}

export function Performance() {
  const { papers, chapters, subjects, progress, profile } = useApp()
  const [subjectKey, setSubjectKey] = useState<string>('')
  const [classLevel, setClassLevel] = useState<ClassLevel | 'all'>('all')
  const [track, setTrack] = useState<ExamTrack | 'all'>('all')

  const today = todayISO()
  const hasFilters = subjectKey !== '' || classLevel !== 'all' || track !== 'all'

  const filters: PerformanceFilters = {
    ...(subjectKey ? { subjectKey } : {}),
    ...(classLevel !== 'all' ? { classLevel } : {}),
    ...(track !== 'all' ? { track } : {}),
  }

  const filtered = filterTests(papers, filters)
  const scoped = narrowToSubject(filtered, subjectKey || undefined)

  const ordered = getOrderedTests(scoped)
  const scoreSeries = buildScoreSeries(scoped)
  const subjectProgression = buildSubjectProgression(scoped, subjects)
  const subjectStats = getSubjectGroupStats(scoped, subjects)
  const accuracySeries = buildAccuracySeries(scoped)
  const timeSeries = buildTimeSeries(scoped)
  const mistakeTotals = getMistakeTotals(scoped)
  const mistakeTotal = getMistakeEntries(mistakeTotals).reduce((sum, entry) => sum + entry.count, 0)
  const maxMistake = Math.max(1, ...getMistakeEntries(mistakeTotals).map((entry) => entry.count))
  const chapterStats = getChapterStats(ordered, chapters, subjects)
  const report = generateFeedback({
    tests: scoped,
    profile,
    chapters,
    subjects,
    progress,
    today,
    mode: 'papers',
  })

  const subjectOptions = subjects.filter(
    (subject) =>
      papers.some((paper) => paper.sections.some((section) => section.subjectId === subject.id)) ||
      subject.id === 'physics' ||
      subject.id === 'chemistry' ||
      subject.id === 'mathematics' ||
      subject.id === 'biology',
  )
  const subjectFilterName = subjectKey ? subjects.find((subject) => subject.id === subjectKey)?.name ?? subjectKey : ''

  function clearFilters() {
    setSubjectKey('')
    setClassLevel('all')
    setTrack('all')
  }

  const scopeLabel = subjectFilterName
    ? `${subjectFilterName}${classLevel !== 'all' ? ` · Class ${classLevel}` : ''}${track !== 'all' ? ` · ${track}` : ''}`
    : classLevel !== 'all' || track !== 'all'
      ? `${classLevel !== 'all' ? `Class ${classLevel}` : 'All classes'}${track !== 'all' ? ` · ${track}` : ''}`
      : `${GOAL_LABELS[profile.goal]} record · all papers`

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">Readings</p>
          <h1 className="page-title">Performance</h1>
          <p className="page-sub">
            Paper scores, subject balance, accuracy and error patterns. Every reading below is computed from the papers
            that pass these filters; nothing is projected or guessed.
          </p>
        </div>
        <div className="page-head-actions">
          <Link to="/papers/new" className="btn btn--primary">
            Log a paper
          </Link>
        </div>
      </div>

      {papers.length === 0 ? (
        <div className="empty-state">
          <strong>No readings yet</strong>
          <span>
            Performance charts appear after your first paper. Marks alone draw the score line; question counts add
            accuracy, attempt rate and time per question; chapter results add chapter readings.
          </span>
          <Link to="/papers/new" className="btn btn--primary">
            Log your first paper
          </Link>
        </div>
      ) : (
        <div className="stack">
          <section className="panel" aria-labelledby="filters-title">
            <div className="panel-head" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="panel-title" id="filters-title">
                  <Filter size={17} aria-hidden="true" style={{ display: 'inline', marginRight: 7, verticalAlign: '-2px' }} />
                  Read from
                </h2>
                <p className="panel-sub">
                  Showing {pluralize(ordered.length, 'paper')} · {scopeLabel}
                </p>
              </div>
              {hasFilters && (
                <button type="button" className="btn btn--sm btn--ghost" onClick={clearFilters}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Clear filters
                </button>
              )}
            </div>

            <div className="syllabus-toolbar" style={{ marginBottom: 12 }}>
              <div className="field" style={{ flex: '1 1 100%' }}>
                <span className="label" id="subject-filter-label">
                  Subject
                </span>
                <div className="chip-row" role="group" aria-labelledby="subject-filter-label">
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={subjectKey === ''}
                    onClick={() => setSubjectKey('')}
                  >
                    All subjects
                  </button>
                  {subjectOptions.map((subject) => (
                    <button
                      key={subject.id}
                      type="button"
                      className="chip"
                      aria-pressed={subjectKey === subject.id}
                      onClick={() => setSubjectKey(subject.id)}
                    >
                      <span className="chip-dot" style={{ background: subject.color }} aria-hidden="true" />
                      {subject.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="label" id="class-filter-label">
                  Class
                </span>
                <div className="class-switch" role="radiogroup" aria-labelledby="class-filter-label">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={classLevel === 'all'}
                    onClick={() => setClassLevel('all')}
                  >
                    All
                  </button>
                  {CLASS_LEVELS.map((level) => (
                    <button
                      key={level}
                      type="button"
                      role="radio"
                      aria-checked={classLevel === level}
                      onClick={() => setClassLevel(level)}
                    >
                      Class {level}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field" style={{ minWidth: 190 }}>
                <label className="label" htmlFor="track-filter">
                  Exam track
                </label>
                <select
                  id="track-filter"
                  className="select"
                  value={track}
                  onChange={(event) => setTrack(event.target.value as ExamTrack | 'all')}
                >
                  <option value="all">All tracks</option>
                  {EXAM_TRACKS.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="hint">
              {subjectKey
                ? 'With a subject selected, each paper is scored from that subject’s sections only, and chapter, mistake and accuracy readings follow the same filter.'
                : 'Choose a subject to read that subject alone. Biology sections (Botany and Zoology) are combined under Biology.'}
            </p>
          </section>

          {ordered.length === 0 ? (
            <div className="empty-state">
              <strong>No papers match these filters</strong>
              <span>
                None of your {pluralize(papers.length, 'logged paper')} fit {scopeLabel}. Widen the filters to see
                readings again.
              </span>
              <button type="button" className="btn btn--primary" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid-2">
                <ChartFrame
                  title={subjectFilterName ? `${subjectFilterName} score trail` : 'Score trail'}
                  subtitle={
                    subjectFilterName
                      ? `Each point is this subject’s share of its maximum marks on one paper (${pluralize(ordered.length, 'paper')}).`
                      : `Each point is one paper’s share of its maximum marks (${pluralize(ordered.length, 'paper')}).`
                  }
                  legend={
                    ordered.length > 1 ? (
                      <>
                        <span className="legend-item">
                          <span className="legend-line" style={legendDotStyle('#7AA7FF')} />
                          {subjectFilterName ? subjectFilterName : 'Paper score'}
                        </span>
                        <span className="legend-item">
                          <span className="legend-line legend-line--dashed" style={legendDotStyle('#F4D35E')} />
                          3-paper average
                        </span>
                      </>
                    ) : undefined
                  }
                  table={{
                    columns: ['Date', 'Paper', 'Score', '3-paper average'],
                    rows: [...scoreSeries].reverse().map((point) => [
                      point.label,
                      point.title,
                      `${point.pct.toFixed(1)}%`,
                      `${point.rolling.toFixed(1)}%`,
                    ]),
                  }}
                >
                  <ScoreChart data={scoreSeries} showRolling={ordered.length > 1} />
                </ChartFrame>

                <section className="panel" aria-labelledby="insights-title">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title" id="insights-title">
                        What the papers say
                      </h2>
                      <p className="panel-sub">
                        Rule-based readings from {pluralize(ordered.length, 'paper')}. Sparse records get fewer
                        statements, not louder ones.
                      </p>
                    </div>
                  </div>
                  {report.insights.length === 0 ? (
                    <div className="chart-empty">
                      <strong>No clear pattern yet</strong>
                      <span>
                        Nothing in this selection crosses a feedback rule. Log more papers or add question counts and
                        chapter results to give the rules something to read.
                      </span>
                    </div>
                  ) : (
                    <div className="insight-list">
                      {report.insights.map((insight) => (
                        <article className="insight" key={insight.id} data-tone={insight.tone}>
                          <div className="insight-head">
                            <h3 className="insight-title">{insight.title}</h3>
                          </div>
                          <p className="insight-body">{insight.body}</p>
                          {insight.evidence && <p className="insight-evidence">Evidence: {insight.evidence}</p>}
                          {insight.action && (
                            <p className="insight-body" style={{ marginTop: 8 }}>
                              <strong style={{ color: 'var(--chalk)' }}>Next move:</strong> {insight.action}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {!subjectKey && subjectProgression.series.length > 1 && (
                <ChartFrame
                  title="Subject progression"
                  subtitle="Each line follows one subject across the papers that tested it. Gaps mean the paper had no section for that subject."
                  legend={
                    <>
                      {subjectProgression.series.map((entry) => (
                        <span className="legend-item" key={entry.key}>
                          <span className="legend-line" style={legendDotStyle(entry.color)} />
                          {entry.label}
                        </span>
                      ))}
                    </>
                  }
                  table={{
                    columns: ['Date', 'Paper', ...subjectProgression.series.map((entry) => entry.label)],
                    rows: [...subjectProgression.data].reverse().map((point) => [
                      point.label,
                      point.title,
                      ...subjectProgression.series.map((entry) => {
                        const value = point[entry.key]
                        return typeof value === 'number' ? `${value.toFixed(1)}%` : '—'
                      }),
                    ]),
                  }}
                >
                  <SubjectProgressionChart series={subjectProgression.series} data={subjectProgression.data} />
                </ChartFrame>
              )}

              <div className="grid-2">
                <section className="panel" aria-labelledby="subject-averages-title">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title" id="subject-averages-title">
                        Subject averages
                      </h2>
                      <p className="panel-sub">
                        All marks from this selection, pooled by subject. Bars are scaled to 100%.
                      </p>
                    </div>
                  </div>
                  <div className="bar-list">
                    {subjectStats.map((stat) => (
                      <div className="bar-row" key={stat.key}>
                        <div className="bar-row-head">
                          <span className="bar-row-name">
                            <span className="chip-dot" style={{ background: stat.color }} aria-hidden="true" />
                            {stat.label}
                          </span>
                          <span className="bar-row-val">
                            {formatPct(stat.pct, 1)}
                            <small>
                              {formatMarks(stat.marksObtained)}/{formatMarks(stat.maxMarks)} · {pluralize(stat.testCount, 'paper')}
                            </small>
                          </span>
                        </div>
                        <div
                          className="bar-track"
                          role="img"
                          aria-label={`${stat.label}: ${formatPct(stat.pct, 1)} across ${pluralize(stat.testCount, 'paper')}`}
                        >
                          <div className="bar-fill" style={{ width: `${stat.pct * 100}%`, background: stat.color }} />
                        </div>
                        <div className="bar-row-sub">
                          {stat.accuracy !== undefined
                            ? `${formatPct(stat.accuracy)} accuracy on attempted questions`
                            : 'No question counts in these sections yet'}
                        </div>
                      </div>
                    ))}
                  </div>
                  {subjectStats.length === 1 && (
                    <p className="chart-note">
                      Only {subjectStats[0]?.label} is in this selection, so there is no subject gap to compare. Clear
                      the subject filter to compare all subjects.
                    </p>
                  )}
                </section>

                <section className="panel" aria-labelledby="mistakes-title">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title" id="mistakes-title">
                        Mistake causes
                      </h2>
                      <p className="panel-sub">Errors you logged on these papers, grouped by cause.</p>
                    </div>
                  </div>
                  {mistakeTotal === 0 ? (
                    <div className="chart-empty">
                      <strong>No mistakes logged</strong>
                      <span>
                        Count errors by cause when you log or edit a paper. Five short numbers per section reveal
                        whether marks leak through concepts, silly slips, calculations, guesses or time.
                      </span>
                      <Link to="/papers" className="btn btn--sm" style={{ marginTop: 6 }}>
                        Open papers
                      </Link>
                    </div>
                  ) : (
                    <>
                      <div
                        className="stacked-bar"
                        role="img"
                        aria-label={`Mistake causes across ${pluralize(ordered.length, 'paper')}: ${getMistakeEntries(mistakeTotals)
                          .filter((entry) => entry.count > 0)
                          .map((entry) => `${MISTAKE_LABELS[entry.key]} ${entry.count}`)
                          .join(', ')}`}
                        style={{ height: 12, marginBottom: 12 }}
                      >
                        {getMistakeEntries(mistakeTotals)
                          .filter((entry) => entry.count > 0)
                          .map((entry) => (
                            <div
                              key={entry.key}
                              className="stacked-seg"
                              style={{ width: `${(entry.count / mistakeTotal) * 100}%`, background: MISTAKE_COLORS[entry.key] }}
                            />
                          ))}
                      </div>
                      <div className="inline-legend" style={{ marginBottom: 16 }}>
                        {getMistakeEntries(mistakeTotals)
                          .filter((entry) => entry.count > 0)
                          .map((entry) => (
                            <span key={entry.key}>
                              <i style={{ background: MISTAKE_COLORS[entry.key] }} aria-hidden="true" />
                              {MISTAKE_LABELS[entry.key]} {entry.count}
                            </span>
                          ))}
                      </div>
                      <div className="bar-list">
                        {getMistakeEntries(mistakeTotals).map((entry) => (
                          <div className="bar-row" key={entry.key}>
                            <div className="bar-row-head">
                              <span className="bar-row-name">{MISTAKE_LABELS[entry.key]}</span>
                              <span className="bar-row-val">
                                {entry.count}
                                <small>{mistakeTotal > 0 ? formatPct(entry.count / mistakeTotal) : '0%'}</small>
                              </span>
                            </div>
                            <div
                              className="bar-track"
                              role="img"
                              aria-label={`${MISTAKE_LABELS[entry.key]}: ${entry.count} of ${mistakeTotal} logged mistakes`}
                            >
                              <div
                                className={entry.count === 0 ? 'bar-fill bar-fill--empty' : 'bar-fill'}
                                style={{ width: `${(entry.count / maxMistake) * 100}%`, background: MISTAKE_COLORS[entry.key] }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="chart-note">
                        {pluralize(mistakeTotal, 'mistake')} logged across {pluralize(ordered.length, 'paper')}. Bars are
                        scaled to the largest cause; the strip above shows each cause’s share of all errors.
                      </p>
                    </>
                  )}
                </section>
              </div>

              <div className="grid-2">
                <ChartFrame
                  title="Accuracy vs attempt rate"
                  subtitle="Each point is one paper with question counts. Top-right is fast and accurate; bottom-right is rushing."
                  note="Dashed guides mark a 70% attempt rate and 75% accuracy. Accuracy is correct ÷ attempted; attempt rate is attempted ÷ total questions. Papers without all three counts are left out."
                  legend={
                    <span className="legend-item">
                      <span className="legend-dot" style={{ background: '#F4D35E' }} />
                      One paper
                    </span>
                  }
                  table={{
                    columns: ['Date', 'Paper', 'Accuracy', 'Attempt rate', 'Attempted', 'Correct'],
                    rows: [...accuracySeries].reverse().map((point) => [
                      point.label,
                      point.title,
                      `${point.accuracy.toFixed(1)}%`,
                      `${point.attemptRate.toFixed(1)}%`,
                      `${point.attempted} of ${point.questions}`,
                      `${point.correct}`,
                    ]),
                  }}
                >
                  {accuracySeries.length === 0 ? (
                    <div className="chart-empty">
                      <strong>No question counts in this selection</strong>
                      <span>
                        Add total questions, attempted and correct to a paper’s sections, and it will appear here as a
                        point. Marks alone cannot show accuracy.
                      </span>
                    </div>
                  ) : (
                    <>
                      <AccuracyScatter data={accuracySeries} />
                      {accuracySeries.length < 3 && (
                        <p className="chart-note" style={{ marginTop: 8 }}>
                          {accuracySeries.length === 1
                            ? 'One point is a position, not a pattern. Two more papers will show whether accuracy or attempt rate is moving.'
                            : 'Two points show a direction; three or more make the pattern easier to trust.'}
                        </p>
                      )}
                    </>
                  )}
                </ChartFrame>

                <section className="panel" aria-labelledby="time-title">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title" id="time-title">
                        Time per question
                      </h2>
                      <p className="panel-sub">
                        Paper duration divided by questions attempted. Shorter is not always better: pair it with
                        accuracy above.
                      </p>
                    </div>
                  </div>
                  {timeSeries.length === 0 ? (
                    <div className="chart-empty">
                      <strong>No timing data in this selection</strong>
                      <span>
                        Add the paper’s duration in minutes, plus total, attempted and correct question counts, when you
                        log or edit a paper.
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="time-list">
                        {[...timeSeries]
                          .reverse()
                          .slice(0, 8)
                          .map((point) => {
                            const maxSeconds = Math.max(1, ...timeSeries.map((entry) => entry.seconds))
                            return (
                              <div className="time-row" key={point.id}>
                                <span className="time-label" title={point.date}>
                                  {point.label}
                                </span>
                                <div
                                  className="time-track"
                                  role="img"
                                  aria-label={`${point.title}: ${formatSeconds(point.seconds)} per question`}
                                >
                                  <div
                                    className="time-fill"
                                    style={{ width: `${Math.max(4, (point.seconds / maxSeconds) * 100)}%` }}
                                  />
                                </div>
                                <span className="time-val">{formatSeconds(point.seconds)}</span>
                              </div>
                            )
                          })}
                      </div>
                      <p className="chart-note">
                        Newest first, up to eight papers. {pluralize(timeSeries.length, 'paper')} in this selection
                        {timeSeries.length > 8 ? ', showing the latest eight' : ''}.
                        {subjectKey
                          ? ' Duration is recorded for the whole paper, so with a subject filter these figures are upper estimates.'
                          : ''}
                      </p>
                    </>
                  )}
                </section>
              </div>

              <section className="panel panel--flush" aria-labelledby="chapter-performance-title">
                <div className="panel-pad" style={{ paddingBottom: 10 }}>
                  <div className="panel-head" style={{ marginBottom: 0 }}>
                    <div>
                      <h2 className="panel-title" id="chapter-performance-title">
                        Chapter performance
                      </h2>
                      <p className="panel-sub">
                        Pooled chapter results from this selection, weakest first. Scores below 50% (or below 40% on
                        the latest check) feed automatic re-learning.
                      </p>
                    </div>
                  </div>
                </div>
                {chapterStats.length === 0 ? (
                  <div className="panel-pad" style={{ paddingTop: 0 }}>
                    <div className="chart-empty">
                      <strong>No chapter results in this selection</strong>
                      <span>
                        Add chapter scores to a paper and Margin ranks the topics here. That is also what makes
                        re-learning suggestions name a specific chapter.
                      </span>
                      <Link to="/papers" className="btn btn--sm" style={{ marginTop: 6 }}>
                        Open papers
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Chapter</th>
                          <th scope="col">Checks</th>
                          <th scope="col" className="align-right">
                            Marks
                          </th>
                          <th scope="col" className="align-right">
                            Pooled score
                          </th>
                          <th scope="col" className="align-right">
                            Latest
                          </th>
                          <th scope="col">Main logged cause</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chapterStats.map((stat) => {
                          const causes = getMistakeEntries(stat.mistakes)
                            .filter((entry) => entry.count > 0)
                            .sort((a, b) => b.count - a.count)
                          const topCause = causes[0]
                          return (
                            <tr key={stat.chapterId}>
                              <td>
                                <span className="cell-strong">{stat.title}</span>
                                <div className="ruled-meta">
                                  <span className="chip-dot" style={{ background: stat.subjectColor }} aria-hidden="true" />{' '}
                                  {stat.subjectName} · Class {stat.classLevel}
                                </div>
                              </td>
                              <td>{stat.checks}</td>
                              <td className="align-right">
                                {formatMarks(stat.marksObtained)}/{formatMarks(stat.maxMarks)}
                              </td>
                              <td className="align-right">
                                <span
                                  className={
                                    stat.pct < 0.5
                                      ? 'score-pill score-pill--low'
                                      : stat.pct < 0.75
                                        ? 'score-pill score-pill--mid'
                                        : 'score-pill score-pill--high'
                                  }
                                >
                                  {formatPct(stat.pct, 1)}
                                </span>
                              </td>
                              <td className="align-right">{formatPct(stat.lastPct, 1)}</td>
                              <td>
                                {topCause ? (
                                  <>
                                    {MISTAKE_LABELS[topCause.key]}
                                    {topCause.count > 1 ? ` ×${topCause.count}` : ''}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div className="lead-note" data-tone="info">
                <div className="lead-kicker">
                  <PenLine size={14} aria-hidden="true" />
                  How these readings are made
                </div>
                <p className="lead-body" style={{ marginTop: 0 }}>
                  Scores are marks obtained ÷ maximum marks. Averages pool raw marks by subject, so a 30-mark weekly
                  paper and a 300-mark mock both count in proportion to their maximum. The score trail and its
                  three-paper average treat every paper equally, which is why they are read as percentages. Trend
                  feedback compares the latest paper with the average of up to three before it.
                </p>
                <p className="evidence">
                  <strong>Honest limits</strong>A small record is noisy. Margin only states a pattern when its rules
                  are met, and names the evidence beside every note.
                </p>
              </div>

              <div className="row-wrap">
                <Link to="/syllabus" className="btn">
                  Open syllabus
                </Link>
                <Link to="/papers" className="btn btn--ghost">
                  All papers
                </Link>
                {report.focus.length > 0 && (
                  <span className="hint" style={{ margin: 0 }}>
                    <CircleAlert size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    Your weekly focus list is on Today.
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
