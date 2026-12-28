import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Pencil, Plus, RotateCcw, Search, StickyNote, X } from 'lucide-react'
import { ConfirmDialog, Modal } from '../components/Dialog'
import { RevisionRow } from '../components/RevisionRow'
import { useToast } from '../components/Toast'
import { CURRICULUM_NOTE } from '../data/curriculum'
import { dueLabel, todayISO } from '../lib/dates'
import { goalRelevantSubjectIds, pluralize, RETENTION_LABELS } from '../lib/format'
import { getRevisionQueue } from '../lib/progress'
import { useApp } from '../state/AppContext'
import {
  CLASS_LEVELS,
  type Chapter,
  type ClassLevel,
  type Coverage,
  type Retention,
  type RetentionSource,
} from '../types'

type TabId = 'chapters' | 'revision'

const COVERAGE_OPTIONS: Array<{ value: Coverage; label: string; tone: string }> = [
  { value: 'not_started', label: 'Not started', tone: 'slate' },
  { value: 'learning', label: 'Learning', tone: 'amber' },
  { value: 'completed', label: 'Completed', tone: 'mint' },
]

const RETENTION_OPTIONS: Array<{ value: Exclude<Retention, 'unrated'>; label: string; tone: string }> = [
  { value: 'relearn', label: 'Re-learn', tone: 'coral' },
  { value: 'revise', label: 'Needs revision', tone: 'amber' },
  { value: 'solid', label: 'Solid', tone: 'mint' },
]

function sourceText(source: RetentionSource): string {
  return source === 'manual' ? 'set by you' : 'automatic'
}

export function Syllabus() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const tab: TabId = rawTab === 'revision' ? 'revision' : 'chapters'

  function setTab(next: TabId) {
    if (next === 'revision') setSearchParams({ tab: 'revision' })
    else setSearchParams({})
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">Chapters &amp; revision</p>
          <h1 className="page-title">Syllabus</h1>
          <p className="page-sub">
            Mark what you have covered and how well it has stuck. Weak chapter results from your papers flag
            themselves for re-learning; you can always set a rating by hand.
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Syllabus views">
        <button
          type="button"
          role="tab"
          id="tab-chapters"
          aria-selected={tab === 'chapters'}
          aria-controls="panel-chapters"
          className="tab"
          onClick={() => setTab('chapters')}
        >
          Chapters
        </button>
        <button
          type="button"
          role="tab"
          id="tab-revision"
          aria-selected={tab === 'revision'}
          aria-controls="panel-revision"
          className="tab"
          onClick={() => setTab('revision')}
        >
          Revision
        </button>
      </div>

      {tab === 'chapters' ? <ChaptersPanel /> : <RevisionPanel />}
    </>
  )
}

function ChaptersPanel() {
  const {
    chapters,
    subjects,
    progress,
    profile,
    setCoverage,
    setRetention,
    resetRetention,
    setChapterNote,
    addCustomChapter,
  } = useApp()
  const { notify } = useToast()
  const today = todayISO()

  const [subjectKey, setSubjectKey] = useState('')
  const [classLevel, setClassLevel] = useState<ClassLevel | 'all'>('all')
  const [query, setQuery] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [pendingReset, setPendingReset] = useState<Chapter | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const goalIds = goalRelevantSubjectIds(profile.goal)
  const orderedSubjects = [
    ...goalIds.map((id) => subjects.find((subject) => subject.id === id)).filter((subject) => Boolean(subject)),
    ...subjects.filter((subject) => !goalIds.includes(subject.id)),
  ].filter((subject, index, list) => Boolean(subject) && list.findIndex((entry) => entry?.id === subject?.id) === index)

  const normalizedQuery = query.trim().toLowerCase()
  const visibleChapters = chapters.filter((chapter) => {
    if (subjectKey && chapter.subjectId !== subjectKey) return false
    if (classLevel !== 'all' && chapter.classLevel !== classLevel) return false
    if (normalizedQuery) {
      const haystack = `${chapter.title} ${chapter.unit}`.toLowerCase()
      if (!haystack.includes(normalizedQuery)) return false
    }
    return true
  })

  interface ChapterGroup {
    key: string
    subjectId: string
    classLevel: ClassLevel
    unit: string
    chapters: Chapter[]
  }
  const groups: ChapterGroup[] = []
  for (const chapter of visibleChapters) {
    const key = `${chapter.subjectId}|${chapter.classLevel}|${chapter.unit}`
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.chapters.push(chapter)
    else groups.push({ key, subjectId: chapter.subjectId, classLevel: chapter.classLevel, unit: chapter.unit, chapters: [chapter] })
  }

  function handleCoverage(chapter: Chapter, coverage: Coverage) {
    const current = progress[chapter.id]
    const hasProgress =
      current &&
      (current.retention !== 'unrated' || current.revisionCount > 0 || current.coverage === 'completed')
    if (coverage === 'not_started' && hasProgress) {
      setPendingReset(chapter)
      return
    }
    void applyCoverage(chapter, coverage)
  }

  async function applyCoverage(chapter: Chapter, coverage: Coverage) {
    setBusyId(chapter.id)
    try {
      await setCoverage(chapter.id, coverage)
      if (coverage === 'not_started') notify(`“${chapter.title}” reset to not started.`)
      else if (coverage === 'completed') notify(`“${chapter.title}” marked completed. First revision scheduled.`)
      else notify(`“${chapter.title}” marked as learning.`)
    } finally {
      setBusyId(null)
      setPendingReset(null)
    }
  }

  async function applyRetention(chapter: Chapter, retention: Exclude<Retention, 'unrated'>) {
    setBusyId(chapter.id)
    try {
      await setRetention(chapter.id, retention)
      notify(`“${chapter.title}” set to ${RETENTION_LABELS[retention]} by hand. Automatic suggestions will leave it alone.`)
    } finally {
      setBusyId(null)
    }
  }

  async function handleResetRetention(chapter: Chapter) {
    setBusyId(chapter.id)
    try {
      const next = await resetRetention(chapter.id)
      notify(
        next.retention === 'unrated'
          ? `“${chapter.title}” is back on automatic. No paper result is flagging it yet.`
          : `“${chapter.title}” is back on automatic: ${RETENTION_LABELS[next.retention]}.`,
      )
    } finally {
      setBusyId(null)
    }
  }

  function startNoteEdit(chapter: Chapter) {
    setEditingNoteId(chapter.id)
    setNoteDraft(progress[chapter.id]?.note ?? '')
  }

  async function saveNote(chapter: Chapter) {
    await setChapterNote(chapter.id, noteDraft)
    setEditingNoteId(null)
    setNoteDraft('')
    notify(noteDraft.trim() ? `Note saved for “${chapter.title}”.` : `Note removed for “${chapter.title}”.`)
  }

  const subjectCount = new Set(visibleChapters.map((chapter) => chapter.subjectId)).size
  const completedVisible = visibleChapters.filter((chapter) => progress[chapter.id]?.coverage === 'completed').length
  const hasSearch = normalizedQuery !== ''

  return (
    <div
      id="panel-chapters"
      role="tabpanel"
      aria-labelledby="tab-chapters"
      className="stack"
    >
      <section className="panel" aria-labelledby="coverage-overview-title">
        <div className="panel-head">
          <div>
            <h2 className="panel-title" id="coverage-overview-title">
              Coverage for {profile.goal === 'BOTH' ? 'NEET + JEE' : profile.goal} subjects
            </h2>
            <p className="panel-sub">
              Completed chapters as a share of all CBSE chapters in Class 11 and 12. Class 11 chapters still count, even
              while you are in Class 12.
            </p>
          </div>
        </div>
        <div className="bar-list">
          {orderedSubjects.map((subject) => {
            if (!subject) return null
            const subjectChapters = chapters.filter((chapter) => chapter.subjectId === subject.id)
            const completed = subjectChapters.filter((chapter) => progress[chapter.id]?.coverage === 'completed').length
            const relearn = subjectChapters.filter((chapter) => progress[chapter.id]?.retention === 'relearn').length
            const revise = subjectChapters.filter((chapter) => progress[chapter.id]?.retention === 'revise').length
            const pct = subjectChapters.length > 0 ? completed / subjectChapters.length : 0
            const isGoal = goalIds.includes(subject.id)
            return (
              <div className="bar-row" key={subject.id}>
                <div className="bar-row-head">
                  <span className="bar-row-name">
                    <span className="chip-dot" style={{ background: subject.color }} aria-hidden="true" />
                    {subject.name}
                    {!isGoal && <span className="tag tag--plain">outside goal</span>}
                  </span>
                  <span className="bar-row-val">
                    {Math.round(pct * 100)}%
                    <small>
                      {completed}/{subjectChapters.length} completed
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
                    style={{ width: `${pct * 100}%`, background: subject.color }}
                  />
                </div>
                <div className="bar-row-sub">
                  {subjectChapters.length === 0
                    ? 'No chapters yet'
                    : completed === subjectChapters.length
                      ? 'Every chapter marked completed'
                      : `${subjectChapters.length - completed} open`}
                  {relearn > 0 ? ` · ${relearn} to re-learn` : ''}
                  {revise > 0 ? ` · ${revise} for revision` : ''}
                  {subjectKey !== subject.id && (
                    <>
                      {' · '}
                      <button type="button" className="link-btn" onClick={() => setSubjectKey(subject.id)}>
                        Show chapters
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section aria-label="Chapter checklist">
        <div className="section-head">
          <div>
            <h2 className="section-title" id="chapter-list-title">
              Chapter checklist
            </h2>
            <p className="section-sub">
              {pluralize(visibleChapters.length, 'chapter')} shown · {completedVisible} completed
              {visibleChapters.length > 0 ? ` · ${pluralize(subjectCount, 'subject')}` : ''}
            </p>
          </div>
          <button type="button" className="btn btn--sm" onClick={() => setAddOpen(true)}>
            <Plus size={15} aria-hidden="true" />
            Add custom chapter
          </button>
        </div>

        <div className="syllabus-legend">
          <span>
            <strong>Coverage</strong> records how far you have studied: not started → learning → completed.
          </span>
          <span>
            <strong>Retention</strong> records how well it stuck. Marking a chapter completed schedules a first revision
            three days later.
          </span>
          <span>
            <strong>Automatic</strong> ratings come from your paper results. A rating you set by hand stays put until
            you reset it to automatic.
          </span>
        </div>

        <div className="panel" style={{ marginTop: 16 }}>
          <div className="syllabus-toolbar" style={{ marginBottom: 14 }}>
            <div className="field" style={{ flex: '1 1 100%' }}>
              <span className="label" id="syllabus-subject-label">
                Subject
              </span>
              <div className="chip-row" role="group" aria-labelledby="syllabus-subject-label">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={subjectKey === ''}
                  onClick={() => setSubjectKey('')}
                >
                  All subjects
                  <span className="num" aria-hidden="true">
                    {chapters.length}
                  </span>
                </button>
                {orderedSubjects.map((subject) => {
                  if (!subject) return null
                  const count = chapters.filter((chapter) => chapter.subjectId === subject.id).length
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      className="chip"
                      aria-pressed={subjectKey === subject.id}
                      onClick={() => setSubjectKey(subject.id)}
                    >
                      <span className="chip-dot" style={{ background: subject.color }} aria-hidden="true" />
                      {subject.name}
                      <span className="num" aria-hidden="true">
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="field">
              <span className="label" id="syllabus-class-label">
                Class
              </span>
              <div className="class-switch" role="radiogroup" aria-labelledby="syllabus-class-label">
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

            <div className="field" style={{ flex: '1 1 220px', maxWidth: 320 }}>
              <label className="label" htmlFor="chapter-search">
                Search chapters
              </label>
              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  aria-hidden="true"
                  style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--slate)' }}
                />
                <input
                  id="chapter-search"
                  type="search"
                  className="input"
                  style={{ paddingLeft: 34 }}
                  placeholder="Chapter or unit name"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            </div>
          </div>

          {(subjectKey !== '' || classLevel !== 'all' || hasSearch) && (
            <div className="row-wrap" style={{ marginBottom: 10 }}>
              <span className="hint" style={{ margin: 0 }}>
                Filtered view. Coverage bars above always count every chapter.
              </span>
              <button
                type="button"
                className="btn btn--sm btn--ghost"
                onClick={() => {
                  setSubjectKey('')
                  setClassLevel('all')
                  setQuery('')
                }}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Reset filters
              </button>
            </div>
          )}

          {visibleChapters.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 8 }}>
              <strong>No chapters match</strong>
              <span>
                {hasSearch
                  ? `Nothing in this view matches “${query.trim()}”. Try a shorter word, or add it as a custom chapter.`
                  : 'No chapters exist for this subject and class yet. Add a custom chapter to get started.'}
              </span>
              <button type="button" className="btn btn--sm" onClick={() => setAddOpen(true)}>
                <Plus size={15} aria-hidden="true" />
                Add custom chapter
              </button>
            </div>
          ) : (
            <div>
              {groups.map((group, index) => {
                const subject = subjects.find((entry) => entry.id === group.subjectId)
                const previous = index > 0 ? groups[index - 1] : undefined
                const showSubject = subjectKey === '' && previous?.subjectId !== group.subjectId
                const showClass = (subjectKey === '' || classLevel === 'all') && (showSubject || previous?.classLevel !== group.classLevel || previous?.subjectId !== group.subjectId)
                return (
                  <div key={group.key}>
                    {showSubject && (
                      <div className="section-head" style={{ marginTop: index === 0 ? 8 : 34, marginBottom: 6 }}>
                        <div>
                          <h3 className="section-title" style={{ fontSize: 22 }}>
                            <span className="chip-dot" style={{ background: subject?.color ?? '#7AA7FF', marginRight: 8 }} aria-hidden="true" />
                            {subject?.name ?? group.subjectId}
                          </h3>
                        </div>
                      </div>
                    )}
                    {showClass && (
                      <p className="eyebrow" style={{ marginTop: showSubject ? 16 : 26, marginBottom: 2 }}>
                        Class {group.classLevel}
                      </p>
                    )}
                    <div className="unit-block" style={{ marginTop: showClass ? 14 : 22 }}>
                      <div className="unit-head">
                        <span className="unit-name">{group.unit}</span>
                        <span className="unit-line" aria-hidden="true" />
                      </div>
                      {group.chapters.map((chapter) => {
                        const entry = progress[chapter.id]
                        const coverage: Coverage = entry?.coverage ?? 'not_started'
                        const retention: Retention = entry?.retention ?? 'unrated'
                        const busy = busyId === chapter.id
                        const isEditing = editingNoteId === chapter.id
                        return (
                          <div className="chapter-row" key={chapter.id}>
                            <div className="chapter-main">
                              <div className={coverage === 'completed' ? 'chapter-title chapter-title--done' : 'chapter-title'}>
                                {chapter.title}
                              </div>
                              <div className="chapter-meta">
                                <span>Class {chapter.classLevel}</span>
                                {chapter.custom && <span className="tag tag--cobalt">Custom</span>}
                                {chapter.parts && chapter.parts.length > 0 && (
                                  <span>{chapter.parts.join(' & ')}</span>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>
                                  {coverage === 'not_started' && 'Not started'}
                                  {coverage === 'learning' && (entry?.coverageAuto ? 'Learning · auto from paper' : 'Learning')}
                                  {coverage === 'completed' && 'Completed'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {RETENTION_LABELS[retention]}
                                  {retention !== 'unrated' ? ` (${sourceText(entry?.retentionSource ?? 'auto')})` : ''}
                                </span>
                                {entry?.nextRevisionAt && (retention === 'relearn' || retention === 'revise') && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{dueLabel(entry.nextRevisionAt, today)}</span>
                                  </>
                                )}
                                {entry && entry.revisionCount > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{pluralize(entry.revisionCount, 'revision')} done</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="chapter-controls">
                              <div className="omr-group" role="radiogroup" aria-label={`Coverage for ${chapter.title}`}>
                                {COVERAGE_OPTIONS.map((option) => (
                                  <button
                                    key={option.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={coverage === option.value}
                                    aria-label={`${option.label} (coverage)`}
                                    className="omr-option"
                                    data-tone={option.tone}
                                    disabled={busy}
                                    onClick={() => handleCoverage(chapter, option.value)}
                                  >
                                    <span className="omr-target" aria-hidden="true" />
                                    {option.label}
                                  </button>
                                ))}
                              </div>
                              <div className="omr-group" role="radiogroup" aria-label={`Retention for ${chapter.title}`}>
                                {RETENTION_OPTIONS.map((option) => (
                                  <button
                                    key={option.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={retention === option.value}
                                    aria-label={`${option.label} (retention)`}
                                    className="omr-option"
                                    data-tone={option.tone}
                                    disabled={busy}
                                    onClick={() => void applyRetention(chapter, option.value)}
                                  >
                                    <span className="omr-target" aria-hidden="true" />
                                    {option.label}
                                  </button>
                                ))}
                              </div>
                              {entry?.retentionSource === 'manual' && (
                                <button
                                  type="button"
                                  className="link-btn"
                                  disabled={busy}
                                  onClick={() => void handleResetRetention(chapter)}
                                >
                                  <RotateCcw size={12} aria-hidden="true" />
                                  Reset to auto
                                </button>
                              )}
                            </div>

                            <div className="chapter-extra">
                              {isEditing ? (
                                <div className="chapter-note-form">
                                  <label className="sr-only" htmlFor={`note-${chapter.id}`}>
                                    Note for {chapter.title}
                                  </label>
                                  <textarea
                                    id={`note-${chapter.id}`}
                                    className="textarea"
                                    value={noteDraft}
                                    maxLength={280}
                                    placeholder="One line to remember: what was shaky, what to check first…"
                                    onChange={(event) => setNoteDraft(event.target.value)}
                                  />
                                  <button type="button" className="btn btn--sm" onClick={() => void saveNote(chapter)}>
                                    <Check size={14} aria-hidden="true" />
                                    Save note
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--sm btn--ghost btn--icon"
                                    aria-label="Cancel note edit"
                                    onClick={() => {
                                      setEditingNoteId(null)
                                      setNoteDraft('')
                                    }}
                                  >
                                    <X size={15} aria-hidden="true" />
                                  </button>
                                </div>
                              ) : entry?.note ? (
                                <>
                                  <p className="chapter-note">
                                    <StickyNote size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5 }} />
                                    {entry.note}
                                  </p>
                                  <button
                                    type="button"
                                    className="link-btn"
                                    onClick={() => startNoteEdit(chapter)}
                                    aria-label={`Edit note for ${chapter.title}`}
                                  >
                                    <Pencil size={12} aria-hidden="true" />
                                    Edit note
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="link-btn"
                                  onClick={() => startNoteEdit(chapter)}
                                  aria-label={`Add note for ${chapter.title}`}
                                >
                                  <Plus size={12} aria-hidden="true" />
                                  Add note
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <p className="chart-note">
          {CURRICULUM_NOTE} Chapters marked “Custom” were added by you and are included in backups.
        </p>
      </section>

      <ConfirmDialog
        open={pendingReset !== null}
        title="Reset this chapter?"
        confirmLabel="Reset to not started"
        onClose={() => setPendingReset(null)}
        onConfirm={() => {
          if (pendingReset) void applyCoverage(pendingReset, 'not_started')
        }}
      >
        <p>
          <strong>“{pendingReset?.title}”</strong> will go back to Not started. Its retention rating, revision count and
          scheduled revision dates are cleared. Papers that tested this chapter stay in your record, so automatic
          suggestions will flag it again if the results are weak.
        </p>
        <p style={{ marginTop: 10 }}>Your note is kept.</p>
      </ConfirmDialog>

      {addOpen && (
        <AddChapterDialog
          open={addOpen}
          onClose={() => setAddOpen(false)}
          defaultSubjectId={subjectKey || 'physics'}
          defaultClassLevel={classLevel === 'all' ? profile.activeClass : classLevel}
          onAdd={addCustomChapter}
          onAdded={(chapter) => {
            setAddOpen(false)
            setSubjectKey(chapter.subjectId)
            setClassLevel(chapter.classLevel)
            setQuery('')
            notify(
              `“${chapter.title}” added to ${subjects.find((subject) => subject.id === chapter.subjectId)?.name ?? 'your syllabus'}.`,
            )
          }}
        />
      )}
    </div>
  )
}

function AddChapterDialog({
  open,
  onClose,
  defaultSubjectId,
  defaultClassLevel,
  onAdd,
  onAdded,
}: {
  open: boolean
  onClose: () => void
  defaultSubjectId: string
  defaultClassLevel: ClassLevel
  onAdd: (input: { title: string; unit: string; subjectId: string; classLevel: ClassLevel }) => Promise<
    { ok: true; value: Chapter } | { ok: false; error: string }
  >
  onAdded: (chapter: Chapter) => void
}) {
  const { subjects, chapters } = useApp()
  const [title, setTitle] = useState('')
  const [unit, setUnit] = useState('')
  const [subjectId, setSubjectId] = useState(defaultSubjectId)
  const [classLevel, setClassLevel] = useState<ClassLevel>(defaultClassLevel)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    const result = await onAdd({ title, unit, subjectId, classLevel })
    if (!result.ok) {
      setError(result.error)
      setSaving(false)
      return
    }
    onAdded(result.value)
  }

  const existingCount = chapters.filter(
    (chapter) => chapter.subjectId === subjectId && chapter.classLevel === classLevel,
  ).length

  return (
    <Modal
      open={open}
      onClose={() => {
        if (saving) return
        onClose()
      }}
      title="Add a custom chapter"
      footer={
        <>
          <button type="button" className="btn" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="custom-chapter-form" className="btn btn--primary" disabled={saving}>
            {saving ? 'Adding…' : 'Add chapter'}
          </button>
        </>
      }
    >
      <form id="custom-chapter-form" className="stack" onSubmit={handleSubmit} noValidate>
        <p className="hint" style={{ marginTop: 0 }}>
          Use this for school-specific or extra chapters that are not in the CBSE/NCERT list. You can pick any subject
          you have, including custom subjects added in Settings.
        </p>
        <div className="field">
          <label className="label" htmlFor="custom-chapter-title">
            Chapter title
          </label>
          <input
            id="custom-chapter-title"
            className="input"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setError(null)
            }}
            placeholder="e.g. School workbook unit 4"
            maxLength={90}
            autoFocus
          />
        </div>
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="custom-chapter-subject">
              Subject
            </label>
            <select
              id="custom-chapter-subject"
              className="select"
              value={subjectId}
              onChange={(event) => {
                setSubjectId(event.target.value)
                setError(null)
              }}
            >
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="custom-chapter-class">
              Class
            </label>
            <select
              id="custom-chapter-class"
              className="select"
              value={classLevel}
              onChange={(event) => setClassLevel(Number(event.target.value) as ClassLevel)}
            >
              {CLASS_LEVELS.map((level) => (
                <option key={level} value={level}>
                  Class {level}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="custom-chapter-unit">
            Unit <span className="optional">(optional)</span>
          </label>
          <input
            id="custom-chapter-unit"
            className="input"
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
            placeholder="e.g. Additional chapters"
            maxLength={70}
          />
          <p className="hint">
            Chapters are grouped by unit on this page. Leave blank to file it under “Additional chapters”. This
            subject currently has {pluralize(existingCount, 'chapter')} in Class {classLevel}.
          </p>
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}

function RevisionPanel() {
  const { progress, chapters, subjects } = useApp()
  const today = todayISO()
  const queue = getRevisionQueue(progress, chapters, today)
  const relearn = queue.items.filter((item) => item.progress.retention === 'relearn').length
  const revise = queue.items.filter((item) => item.progress.retention === 'revise').length
  const solid = Object.values(progress).filter((entry) => entry.retention === 'solid').length

  const buckets: Array<{ key: 'overdue' | 'today' | 'soon' | 'later'; title: string; hint: string; items: typeof queue.items }> = [
    { key: 'overdue', title: 'Overdue', hint: 'Clear these first.', items: queue.overdue },
    { key: 'today', title: 'Due today', hint: 'A short recall pass is enough for each.', items: queue.today },
    { key: 'soon', title: 'Next 7 days', hint: 'Coming up this week.', items: queue.soon },
    { key: 'later', title: 'Later', hint: 'Scheduled more than a week out.', items: queue.later },
  ]

  return (
    <div id="panel-revision" role="tabpanel" aria-labelledby="tab-revision" className="stack">
      <div className="stat-strip">
        <div className="stat">
          <div className="stat-label">In the queue</div>
          <div className="stat-value">{queue.items.length}</div>
          <div className="stat-meta">{pluralize(relearn, 'chapter')} to re-learn · {pluralize(revise, 'chapter')} for revision</div>
        </div>
        <div className="stat">
          <div className="stat-label">Overdue</div>
          <div className="stat-value" style={queue.overdue.length > 0 ? { color: '#ff9c9c' } : undefined}>
            {queue.overdue.length}
          </div>
          <div className="stat-meta">
            {queue.overdue.length === 0 ? 'Nothing has slipped past its date' : 'Earlier than today'}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Due today</div>
          <div className="stat-value" style={queue.today.length > 0 ? { color: 'var(--amber)' } : undefined}>
            {queue.today.length}
          </div>
          <div className="stat-meta">Ready for a recall pass now</div>
        </div>
        <div className="stat">
          <div className="stat-label">Marked solid</div>
          <div className="stat-value">{solid}</div>
          <div className="stat-meta">No revision due while solid</div>
        </div>
      </div>

      {queue.items.length === 0 ? (
        <div className="empty-state">
          <strong>Nothing is scheduled for revision</strong>
          <span>
            Open the Chapters tab and mark a chapter Completed, or let a weak paper result flag a chapter for
            re-learning. Its first revision date is set automatically.
          </span>
          <Link to="/syllabus" className="btn btn--primary">
            Go to chapters
          </Link>
        </div>
      ) : (
        buckets.map((bucket) =>
          bucket.items.length === 0 ? null : (
            <section className="panel" key={bucket.key} aria-labelledby={`revision-${bucket.key}`}>
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id={`revision-${bucket.key}`}>
                    {bucket.title}
                  </h2>
                  <p className="panel-sub">{bucket.hint}</p>
                </div>
                <span className="tag">{bucket.items.length}</span>
              </div>
              <div>
                {bucket.items.map((item) => (
                  <RevisionRow key={item.chapter.id} item={item} />
                ))}
              </div>
            </section>
          ),
        )
      )}

      <section className="panel" aria-labelledby="revision-rules-title">
        <div className="panel-head">
          <div>
            <h2 className="panel-title" id="revision-rules-title">
              How dates are set
            </h2>
            <p className="panel-sub">Plain, fixed spacing. No guessing algorithm.</p>
          </div>
        </div>
        <dl className="rule-def">
          <dt>First date</dt>
          <dd>
            A chapter marked Completed, Re-learn or Needs revision gets its first revision date automatically: 1 day
            later for Re-learn, 3 days later for Completed or Needs revision. You can also set a rating by hand; the
            same spacing applies.
          </dd>
          <dt>After each pass</dt>
          <dd>
            Press “Revised today” when you have done an active recall pass. The next date moves out along a growing
            schedule: 3, 7, 14, 30, then 60 days between passes.
          </dd>
          <dt>Solid</dt>
          <dd>
            “Mark solid” takes a chapter out of the queue when you no longer need scheduled checks. Automatic results
            can rate it again after a later paper, unless you set Solid by hand; a manual rating is never overwritten.
          </dd>
          <dt>Weak results</dt>
          <dd>
            A chapter scoring under 50% across its paper results, under 40% on its latest check, or showing a concept
            error with a score under 65% is moved to Re-learn. Under 75% becomes Needs revision. At 75% or above on at
            least two checks it becomes Solid. One good check schedules Needs revision.
          </dd>
          <dt>Switching goals</dt>
          <dd>
            Changing your goal in Settings only changes which subjects the dashboard and coverage bars highlight. Every
            chapter, paper and revision date you have recorded is kept, including subjects outside the new goal.
          </dd>
        </dl>
        <p className="chart-note">
          {pluralize(chapters.length, 'chapter')} across {pluralize(subjects.length, 'subject')} are tracked in this
          browser.
        </p>
      </section>
    </div>
  )
}
