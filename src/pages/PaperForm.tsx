import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../components/Dialog'
import { useToast } from '../components/Toast'
import { getTemplate, TEMPLATE_ORDER, type TemplateId, type TemplateSection } from '../data/templates'
import { isISODate, todayISO } from '../lib/dates'
import { uid } from '../lib/ids'
import { chapterMatchesPart } from '../lib/subjects'
import { useApp } from '../state/AppContext'
import {
  BIO_PARTS,
  CLASS_LEVELS,
  EXAM_TRACKS,
  MISTAKE_KEYS,
  MISTAKE_LABELS,
  MISTAKE_SHORT,
  PAPER_TYPES,
  type BioPart,
  type Chapter,
  type ChapterResult,
  type ClassLevel,
  type ExamTrack,
  type MistakeCounts,
  type MistakeKey,
  type Paper,
  type PaperSection,
  type PaperType,
} from '../types'

type DraftMistakes = Record<MistakeKey, string>

interface DraftChapterResult {
  id: string
  chapterId: string
  marksObtained: string
  maxMarks: string
  mistake: '' | MistakeKey
}

interface DraftSection {
  id: string
  subjectId: string
  part: '' | BioPart
  maxMarks: string
  marksObtained: string
  totalQuestions: string
  attempted: string
  correct: string
  mistakes: DraftMistakes
  chapterResults: DraftChapterResult[]
}

function blankMistakes(): DraftMistakes {
  return { concept: '', silly: '', calculation: '', guess: '', time: '' }
}

function draftSectionFromTemplate(section: TemplateSection): DraftSection {
  return {
    id: uid('sec'),
    subjectId: section.subjectId,
    part: section.part ?? '',
    maxMarks: section.maxMarks > 0 ? String(section.maxMarks) : '',
    marksObtained: '',
    totalQuestions: section.totalQuestions ? String(section.totalQuestions) : '',
    attempted: '',
    correct: '',
    mistakes: blankMistakes(),
    chapterResults: [],
  }
}

function draftSectionFromPaper(section: PaperSection): DraftSection {
  return {
    id: section.id,
    subjectId: section.subjectId,
    part: section.part ?? '',
    maxMarks: String(section.maxMarks),
    marksObtained: String(section.marksObtained),
    totalQuestions: section.totalQuestions !== undefined ? String(section.totalQuestions) : '',
    attempted: section.attempted !== undefined ? String(section.attempted) : '',
    correct: section.correct !== undefined ? String(section.correct) : '',
    mistakes: {
      concept: String(section.mistakes.concept),
      silly: String(section.mistakes.silly),
      calculation: String(section.mistakes.calculation),
      guess: String(section.mistakes.guess),
      time: String(section.mistakes.time),
    },
    chapterResults: section.chapterResults.map((result) => ({
      id: result.id,
      chapterId: result.chapterId,
      marksObtained: String(result.marksObtained),
      maxMarks: String(result.maxMarks),
      mistake: result.mistake ?? '',
    })),
  }
}

function newDraftSection(subjectId: string): DraftSection {
  return {
    id: uid('sec'),
    subjectId,
    part: '',
    maxMarks: '',
    marksObtained: '',
    totalQuestions: '',
    attempted: '',
    correct: '',
    mistakes: blankMistakes(),
    chapterResults: [],
  }
}

function parseDecimal(value: string): number | null {
  const trimmed = value.trim()
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function parseWhole(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="error-text" role="alert">
      {message}
    </p>
  )
}

export function PaperFormRoute() {
  const { id } = useParams<{ id: string }>()
  return <PaperForm key={id ?? 'new'} paperId={id} />
}

export function PaperForm({ paperId }: { paperId?: string }) {
  const navigate = useNavigate()
  const { papers, chapters, subjects, profile, savePaper } = useApp()
  const { notify } = useToast()

  const existing = paperId ? papers.find((paper) => paper.id === paperId) : undefined
  const weeklyTemplate = getTemplate('weekly')

  const [templateId, setTemplateId] = useState<TemplateId | null>(() => (paperId ? null : 'weekly'))
  const [title, setTitle] = useState(() => existing?.title ?? weeklyTemplate?.titleSuggestion ?? '')
  const [date, setDate] = useState(() => existing?.date ?? todayISO())
  const [classLevel, setClassLevel] = useState<ClassLevel>(() => existing?.classLevel ?? profile.activeClass)
  const [paperType, setPaperType] = useState<PaperType>(() => existing?.paperType ?? 'Weekly paper')
  const [track, setTrack] = useState<ExamTrack>(() => existing?.track ?? 'School / CBSE')
  const [durationMin, setDurationMin] = useState(() =>
    existing?.durationMin !== undefined ? String(existing.durationMin) : '',
  )
  const [notes, setNotes] = useState(() => existing?.notes ?? '')
  const [sections, setSections] = useState<DraftSection[]>(() => {
    if (existing) return existing.sections.map(draftSectionFromPaper)
    if (weeklyTemplate) return weeklyTemplate.sections.map(draftSectionFromTemplate)
    return [newDraftSection('physics')]
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pendingTemplate, setPendingTemplate] = useState<TemplateId | null>(null)
  const [saving, setSaving] = useState(false)

  if (paperId && !existing) {
    return (
      <>
        <div className="page-head">
          <div className="page-head-main">
            <p className="eyebrow">Paper record</p>
            <h1 className="page-title">Paper not found</h1>
          </div>
        </div>
        <div className="empty-state">
          <strong>There is no paper to edit at this address</strong>
          <span>It may have been deleted, or the link may be from a different browser.</span>
          <Link to="/papers" className="btn btn--primary">
            Back to all papers
          </Link>
        </div>
      </>
    )
  }

  const error = (key: string): string | undefined => errors[key]

  function clearError(key: string) {
    setErrors((previous) => {
      if (!(key in previous)) return previous
      const next = { ...previous }
      delete next[key]
      return next
    })
  }

  function clearSectionErrors(sectionId: string, rowId?: string) {
    setErrors((previous) => {
      const next: Record<string, string> = {}
      let changed = false
      for (const [key, value] of Object.entries(previous)) {
        const sectionMatch = key.startsWith(`s-${sectionId}`) || (rowId !== undefined && key.startsWith(`c-${rowId}`))
        if (sectionMatch) changed = true
        else next[key] = value
      }
      return changed ? next : previous
    })
  }

  function updateSection(id: string, patch: Partial<DraftSection>) {
    setSections((previous) => previous.map((section) => (section.id === id ? { ...section, ...patch } : section)))
    clearSectionErrors(id)
  }

  function updateMistake(section: DraftSection, key: MistakeKey, value: string) {
    setSections((previous) =>
      previous.map((entry) =>
        entry.id === section.id ? { ...entry, mistakes: { ...entry.mistakes, [key]: value } } : entry,
      ),
    )
    clearError(`s-${section.id}-m-${key}`)
  }

  function chaptersForSection(section: Pick<DraftSection, 'subjectId' | 'part'>): Chapter[] {
    return chapters.filter(
      (chapter) => chapter.subjectId === section.subjectId && chapterMatchesPart(chapter, section.part || undefined),
    )
  }

  function changeSubject(section: DraftSection, subjectId: string) {
    const nextPart: '' | BioPart = subjectId === 'biology' ? section.part : ''
    const allowed = chaptersForSection({ subjectId, part: nextPart })
    const allowedIds = new Set(allowed.map((chapter) => chapter.id))
    updateSection(section.id, {
      subjectId,
      part: nextPart,
      chapterResults: section.chapterResults.filter((row) => allowedIds.has(row.chapterId)),
    })
  }

  function changePart(section: DraftSection, part: '' | BioPart) {
    const allowed = chaptersForSection({ subjectId: section.subjectId, part })
    const allowedIds = new Set(allowed.map((chapter) => chapter.id))
    updateSection(section.id, {
      part,
      chapterResults: section.chapterResults.filter((row) => allowedIds.has(row.chapterId)),
    })
  }

  function addSection() {
    setSections((previous) => [...previous, newDraftSection('physics')])
  }

  function removeSection(id: string) {
    setSections((previous) => (previous.length > 1 ? previous.filter((section) => section.id !== id) : previous))
  }

  function addChapterResult(sectionId: string) {
    setSections((previous) =>
      previous.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              chapterResults: [
                ...section.chapterResults,
                { id: uid('cr'), chapterId: '', marksObtained: '', maxMarks: '', mistake: '' },
              ],
            }
          : section,
      ),
    )
  }

  function updateChapterResult(sectionId: string, rowId: string, patch: Partial<DraftChapterResult>) {
    setSections((previous) =>
      previous.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              chapterResults: section.chapterResults.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
            }
          : section,
      ),
    )
    clearSectionErrors(sectionId, rowId)
  }

  function removeChapterResult(sectionId: string, rowId: string) {
    setSections((previous) =>
      previous.map((section) =>
        section.id === sectionId
          ? { ...section, chapterResults: section.chapterResults.filter((row) => row.id !== rowId) }
          : section,
      ),
    )
    clearSectionErrors(sectionId, rowId)
  }

  function applyTemplate(id: TemplateId) {
    const template = getTemplate(id)
    if (!template) return
    setTemplateId(id)
    setTitle(template.titleSuggestion)
    setPaperType(template.paperType)
    setTrack(template.track)
    setSections(template.sections.map(draftSectionFromTemplate))
    setErrors({})
    setFormError(null)
  }

  const hasEnteredData = sections.some(
    (section) =>
      [section.marksObtained, section.totalQuestions, section.attempted, section.correct].some(
        (value) => value.trim() !== '',
      ) ||
      MISTAKE_KEYS.some((key) => section.mistakes[key].trim() !== '') ||
      section.chapterResults.length > 0,
  )

  function requestTemplate(id: TemplateId) {
    if (!paperId && templateId === id) return
    if (hasEnteredData) {
      setPendingTemplate(id)
      return
    }
    applyTemplate(id)
  }

  const liveMax = sections.reduce((sum, section) => sum + (parseDecimal(section.maxMarks) ?? 0), 0)
  const liveMarks = sections.reduce((sum, section) => sum + (parseDecimal(section.marksObtained) ?? 0), 0)
  const livePct = liveMax > 0 ? Math.max(0, Math.min(1, liveMarks / liveMax)) : undefined

  function validate(): { paper?: Paper; errors: Record<string, string>; summary?: string } {
    const nextErrors: Record<string, string> = {}
    const cleanTitle = title.trim()
    if (!cleanTitle) nextErrors.title = 'Give the paper a title, for example “Weekly paper: Thermodynamics”.'
    if (!isISODate(date)) nextErrors.date = 'Choose the date you wrote the paper.'

    let duration: number | undefined
    if (durationMin.trim() !== '') {
      const value = Number(durationMin)
      if (!Number.isFinite(value) || value <= 0 || value > 1440) {
        nextErrors.duration = 'Enter the duration in minutes, between 1 and 1440.'
      } else {
        duration = Math.round(value * 100) / 100
      }
    }

    if (sections.length === 0) nextErrors.form = 'Add at least one section.'

    const builtSections: PaperSection[] = []

    for (const section of sections) {
      const prefix = `s-${section.id}`
      if (!subjects.some((subject) => subject.id === section.subjectId)) {
        nextErrors[`${prefix}-subject`] = 'Choose a subject.'
      }

      const maxMarks = parseDecimal(section.maxMarks)
      const marksObtained = parseDecimal(section.marksObtained)
      if (maxMarks === null || maxMarks <= 0) nextErrors[`${prefix}-max`] = 'Maximum marks must be above 0.'
      if (marksObtained === null) nextErrors[`${prefix}-marks`] = 'Enter the marks obtained (0 or more).'
      else if (marksObtained < 0) nextErrors[`${prefix}-marks`] = 'Marks obtained cannot be negative.'
      else if (maxMarks !== null && marksObtained > maxMarks) {
        nextErrors[`${prefix}-marks`] = 'Marks obtained cannot exceed maximum marks.'
      }

      // Counts are optional, but all three are needed before accuracy can be computed.
      const countValues = [section.totalQuestions, section.attempted, section.correct]
      const anyCount = countValues.some((value) => value.trim() !== '')
      let totalQuestions: number | undefined
      let attempted: number | undefined
      let correct: number | undefined
      if (anyCount) {
        if (!countValues.every((value) => value.trim() !== '')) {
          nextErrors[`${prefix}-counts`] = 'Fill total questions, attempted and correct together, or leave all three blank.'
        } else {
          const totalValue = parseWhole(section.totalQuestions)
          const attemptedValue = parseWhole(section.attempted)
          const correctValue = parseWhole(section.correct)
          if (totalValue === null || totalValue <= 0) {
            nextErrors[`${prefix}-total`] = 'Total questions must be a whole number above 0.'
          }
          if (attemptedValue === null) {
            nextErrors[`${prefix}-attempted`] = 'Attempted must be a whole number, 0 or more.'
          } else if (totalValue !== null && attemptedValue > totalValue) {
            nextErrors[`${prefix}-attempted`] = 'Attempted cannot be more than total questions.'
          }
          if (correctValue === null) {
            nextErrors[`${prefix}-correct`] = 'Correct must be a whole number, 0 or more.'
          } else if (attemptedValue !== null && correctValue > attemptedValue) {
            nextErrors[`${prefix}-correct`] = 'Correct cannot be more than attempted.'
          }
          const countKeys = [`${prefix}-total`, `${prefix}-attempted`, `${prefix}-correct`]
          if (
            totalValue !== null &&
            attemptedValue !== null &&
            correctValue !== null &&
            totalValue > 0 &&
            attemptedValue <= totalValue &&
            correctValue <= attemptedValue &&
            countKeys.every((key) => !nextErrors[key])
          ) {
            totalQuestions = totalValue
            attempted = attemptedValue
            correct = correctValue
          }
        }
      }

      const mistakeCounts: MistakeCounts = { concept: 0, silly: 0, calculation: 0, guess: 0, time: 0 }
      for (const key of MISTAKE_KEYS) {
        const raw = section.mistakes[key].trim()
        if (raw === '') continue
        const value = parseWhole(raw)
        if (value === null) nextErrors[`${prefix}-m-${key}`] = 'Mistake counts must be whole numbers, 0 or more.'
        else mistakeCounts[key] = value
      }

      const chapterResults: ChapterResult[] = []
      const allowedIds = new Set(chaptersForSection(section).map((chapter) => chapter.id))
      section.chapterResults.forEach((row, index) => {
        const rowPrefix = `c-${row.id}`
        const rowNumber = index + 1
        if (!row.chapterId) {
          nextErrors[`${rowPrefix}-chapter`] = `Row ${rowNumber}: choose a chapter.`
          return
        }
        if (!allowedIds.has(row.chapterId)) {
          nextErrors[`${rowPrefix}-chapter`] = `Row ${rowNumber}: choose a chapter from this section’s subject.`
          return
        }
        const rowMax = parseDecimal(row.maxMarks)
        const rowMarks = parseDecimal(row.marksObtained)
        if (rowMax === null || rowMax <= 0) {
          nextErrors[`${rowPrefix}-max`] = `Row ${rowNumber}: chapter maximum must be above 0.`
        }
        if (rowMarks === null) {
          nextErrors[`${rowPrefix}-marks`] = `Row ${rowNumber}: enter chapter marks.`
        } else if (rowMax !== null && rowMarks > rowMax) {
          nextErrors[`${rowPrefix}-marks`] = `Row ${rowNumber}: chapter marks cannot exceed its maximum.`
        }
        if (rowMax !== null && rowMax > 0 && rowMarks !== null && rowMarks >= 0 && rowMarks <= rowMax) {
          chapterResults.push({
            id: row.id,
            chapterId: row.chapterId,
            marksObtained: rowMarks,
            maxMarks: rowMax,
            ...(row.mistake ? { mistake: row.mistake } : {}),
          })
        }
      })

      if (
        maxMarks !== null &&
        maxMarks > 0 &&
        marksObtained !== null &&
        marksObtained >= 0 &&
        marksObtained <= maxMarks
      ) {
        builtSections.push({
          id: section.id,
          subjectId: section.subjectId,
          ...(section.subjectId === 'biology' && section.part ? { part: section.part } : {}),
          maxMarks,
          marksObtained,
          ...(totalQuestions !== undefined && attempted !== undefined && correct !== undefined
            ? { totalQuestions, attempted, correct }
            : {}),
          mistakes: mistakeCounts,
          chapterResults,
        })
      }
    }

    const errorKeys = Object.keys(nextErrors)
    if (errorKeys.length > 0) {
      const examples = errorKeys
        .slice(0, 2)
        .map((key) => nextErrors[key])
        .filter(Boolean)
      return {
        errors: nextErrors,
        summary: `Nothing was saved. Check ${errorKeys.length === 1 ? 'one field' : `${errorKeys.length} fields`} first: ${examples.join(' ')}`,
      }
    }

    const paper: Paper = {
      id: existing?.id ?? uid('paper'),
      title: cleanTitle,
      date,
      classLevel,
      paperType,
      track,
      ...(duration !== undefined ? { durationMin: duration } : {}),
      sections: builtSections,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    return { errors: {}, paper }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const result = validate()
    if (!result.paper) {
      setErrors(result.errors)
      setFormError(result.summary ?? 'Check the form and try again.')
      window.requestAnimationFrame(() => {
        const firstInvalid = document.querySelector<HTMLElement>('[aria-invalid="true"]')
        firstInvalid?.focus()
      })
      return
    }
    setErrors({})
    setFormError(null)
    setSaving(true)
    try {
      await savePaper(result.paper)
      notify(existing ? `“${result.paper.title}” updated.` : `“${result.paper.title}” logged. Chapter suggestions refreshed.`)
      navigate(`/papers/${result.paper.id}`)
    } catch (cause) {
      console.error(cause)
      setFormError('Margin could not save this paper in this browser. Check that site storage is allowed, then try again.')
      setSaving(false)
    }
  }

  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <Link to={existing ? `/papers/${existing.id}` : '/papers'} className="text-link">
          <ArrowLeft size={15} aria-hidden="true" />
          {existing ? 'Back to paper' : 'All papers'}
        </Link>
      </div>

      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">{existing ? 'Edit paper' : 'Paper record'}</p>
          <h1 className="page-title">{existing ? 'Edit paper' : 'Log a paper'}</h1>
          <p className="page-sub">
            Enter the marks you already have. Question counts, mistake totals and chapter results are optional; each one
            adds a little more signal.
          </p>
        </div>
        <div className="page-head-actions">
          <Link to={existing ? `/papers/${existing.id}` : '/papers'} className="btn btn--ghost">
            Cancel
          </Link>
          <button type="submit" form="paper-form" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving…' : existing ? 'Save changes' : 'Save paper'}
          </button>
        </div>
      </div>

      <form id="paper-form" onSubmit={handleSubmit} noValidate>
        <div className="stack">
          {formError && (
            <div className="error-banner" role="alert">
              <span>{formError}</span>
            </div>
          )}

          {!paperId && (
            <section className="panel" aria-labelledby="template-title">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id="template-title">
                    Start from a template
                  </h2>
                  <p className="panel-sub">
                    Templates prefill sections, maximum marks and question totals. Marks stay yours to enter and check.
                  </p>
                </div>
              </div>
              <div className="template-grid">
                {TEMPLATE_ORDER.map((id) => {
                  const template = getTemplate(id)
                  if (!template) return null
                  return (
                    <button
                      key={id}
                      type="button"
                      className="template-card"
                      aria-pressed={templateId === id}
                      onClick={() => requestTemplate(id)}
                    >
                      <span className="template-name">{template.name}</span>
                      <span className="template-desc">{template.description}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          <section className="panel" aria-labelledby="details-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="details-title">
                  Paper details
                </h2>
                <p className="panel-sub">What was written, when, and for which exam.</p>
              </div>
            </div>

            <div className="stack">
              <div className="field">
                <label className="label" htmlFor="paper-title">
                  Title
                </label>
                <input
                  id="paper-title"
                  className="input"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value)
                    clearError('title')
                  }}
                  placeholder="e.g. Weekly paper: Thermodynamics"
                  maxLength={90}
                  aria-invalid={Boolean(error('title'))}
                />
                <FieldError message={error('title')} />
              </div>

              <div className="form-grid form-grid--3">
                <div className="field">
                  <label className="label" htmlFor="paper-date">
                    Date
                  </label>
                  <input
                    id="paper-date"
                    type="date"
                    className="input"
                    value={date}
                    onChange={(event) => {
                      setDate(event.target.value)
                      clearError('date')
                    }}
                    aria-invalid={Boolean(error('date'))}
                  />
                  <FieldError message={error('date')} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="paper-class">
                    Class
                  </label>
                  <select
                    id="paper-class"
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
                <div className="field">
                  <label className="label" htmlFor="paper-duration">
                    Duration <span className="optional">(minutes, optional)</span>
                  </label>
                  <input
                    id="paper-duration"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    className="input"
                    value={durationMin}
                    onChange={(event) => {
                      setDurationMin(event.target.value)
                      clearError('duration')
                    }}
                    placeholder="e.g. 180"
                    aria-invalid={Boolean(error('duration'))}
                  />
                  <FieldError message={error('duration')} />
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="paper-type">
                    Paper type
                  </label>
                  <select
                    id="paper-type"
                    className="select"
                    value={paperType}
                    onChange={(event) => setPaperType(event.target.value as PaperType)}
                  >
                    {PAPER_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="paper-track">
                    Exam track
                  </label>
                  <select
                    id="paper-track"
                    className="select"
                    value={track}
                    onChange={(event) => setTrack(event.target.value as ExamTrack)}
                  >
                    {EXAM_TRACKS.map((entry) => (
                      <option key={entry} value={entry}>
                        {entry}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="paper-notes">
                  Notes <span className="optional">(optional)</span>
                </label>
                <textarea
                  id="paper-notes"
                  className="textarea"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="What happened in the exam? What felt slow or shaky?"
                  maxLength={1200}
                />
              </div>
            </div>
          </section>

          <section aria-labelledby="sections-title">
            <div className="section-head">
              <div>
                <h2 className="section-title" id="sections-title">
                  Sections and scores
                </h2>
                <p className="section-sub">
                  One section per subject. A NEET Biology paper usually gets two: Botany and Zoology.
                </p>
              </div>
              <button type="button" className="btn btn--sm" onClick={addSection}>
                <Plus size={15} aria-hidden="true" />
                Add section
              </button>
            </div>

            {sections.map((section, index) => {
              const prefix = `s-${section.id}`
              const subject = subjects.find((entry) => entry.id === section.subjectId)
              const availableChapters = chaptersForSection(section)
              const mistakeError = MISTAKE_KEYS.map((key) => error(`${prefix}-m-${key}`)).find(Boolean)
              const sectionLabelText = section.part || subject?.name || `Section ${index + 1}`
              return (
                <div className="section-card" key={section.id}>
                  <div className="section-card-head">
                    <span className="section-index">
                      <i aria-hidden="true">{index + 1}</i>
                      {sectionLabelText}
                    </span>
                    <button
                      type="button"
                      className="btn btn--sm btn--ghost btn--icon"
                      aria-label={`Remove section ${index + 1}: ${sectionLabelText}`}
                      onClick={() => removeSection(section.id)}
                      disabled={sections.length === 1}
                      title={sections.length === 1 ? 'A paper needs at least one section' : 'Remove this section'}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="form-grid form-grid--4">
                    <div className={section.subjectId === 'biology' ? 'field' : 'field span-2'}>
                      <label className="label" htmlFor={`${section.id}-subject`}>
                        Subject
                      </label>
                      <select
                        id={`${section.id}-subject`}
                        className="select"
                        value={section.subjectId}
                        onChange={(event) => changeSubject(section, event.target.value)}
                        aria-invalid={Boolean(error(`${prefix}-subject`))}
                      >
                        {subjects.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name}
                          </option>
                        ))}
                      </select>
                      <FieldError message={error(`${prefix}-subject`)} />
                    </div>

                    {section.subjectId === 'biology' && (
                      <div className="field">
                        <label className="label" htmlFor={`${section.id}-part`}>
                          Biology part
                        </label>
                        <select
                          id={`${section.id}-part`}
                          className="select"
                          value={section.part}
                          onChange={(event) => changePart(section, event.target.value as '' | BioPart)}
                        >
                          <option value="">Not split</option>
                          {BIO_PARTS.map((part) => (
                            <option key={part} value={part}>
                              {part}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="field">
                      <label className="label" htmlFor={`${section.id}-max`}>
                        Max marks
                      </label>
                      <input
                        id={`${section.id}-max`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        className="input"
                        value={section.maxMarks}
                        onChange={(event) => updateSection(section.id, { maxMarks: event.target.value })}
                        placeholder="e.g. 30"
                        aria-invalid={Boolean(error(`${prefix}-max`))}
                      />
                      <FieldError message={error(`${prefix}-max`)} />
                    </div>

                    <div className="field">
                      <label className="label" htmlFor={`${section.id}-marks`}>
                        Marks obtained
                      </label>
                      <input
                        id={`${section.id}-marks`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        className="input"
                        value={section.marksObtained}
                        onChange={(event) => updateSection(section.id, { marksObtained: event.target.value })}
                        placeholder="Your score"
                        aria-invalid={Boolean(error(`${prefix}-marks`))}
                      />
                      <FieldError message={error(`${prefix}-marks`)} />
                    </div>
                  </div>

                  <div className="subsection-title">Question counts (optional, all three or none)</div>
                  <div className="form-grid form-grid--3">
                    <div className="field">
                      <label className="label" htmlFor={`${section.id}-total`}>
                        Total questions
                      </label>
                      <input
                        id={`${section.id}-total`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        className="input"
                        value={section.totalQuestions}
                        onChange={(event) => updateSection(section.id, { totalQuestions: event.target.value })}
                        placeholder="e.g. 45"
                        aria-invalid={Boolean(error(`${prefix}-total`) || error(`${prefix}-counts`))}
                      />
                      <FieldError message={error(`${prefix}-total`)} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`${section.id}-attempted`}>
                        Attempted
                      </label>
                      <input
                        id={`${section.id}-attempted`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        className="input"
                        value={section.attempted}
                        onChange={(event) => updateSection(section.id, { attempted: event.target.value })}
                        placeholder="e.g. 42"
                        aria-invalid={Boolean(error(`${prefix}-attempted`) || error(`${prefix}-counts`))}
                      />
                      <FieldError message={error(`${prefix}-attempted`)} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`${section.id}-correct`}>
                        Correct
                      </label>
                      <input
                        id={`${section.id}-correct`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        className="input"
                        value={section.correct}
                        onChange={(event) => updateSection(section.id, { correct: event.target.value })}
                        placeholder="e.g. 36"
                        aria-invalid={Boolean(error(`${prefix}-correct`) || error(`${prefix}-counts`))}
                      />
                      <FieldError message={error(`${prefix}-correct`)} />
                    </div>
                  </div>
                  <FieldError message={error(`${prefix}-counts`)} />

                  <div className="subsection-title">Mistake counts (optional)</div>
                  <div className="mistakes-grid">
                    {MISTAKE_KEYS.map((key) => (
                      <label className="mistake-field" key={key}>
                        <span>{MISTAKE_SHORT[key]}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          className="input"
                          value={section.mistakes[key]}
                          onChange={(event) => updateMistake(section, key, event.target.value)}
                          placeholder="0"
                          aria-label={`${MISTAKE_LABELS[key]} count`}
                          aria-invalid={Boolean(error(`${prefix}-m-${key}`))}
                        />
                      </label>
                    ))}
                  </div>
                  <FieldError message={mistakeError} />

                  <div className="subsection-title">Chapter results (optional)</div>
                  {availableChapters.length === 0 ? (
                    <p className="hint">
                      No chapters exist for this subject yet. Add one in Settings → Subjects &amp; chapters, then come
                      back to record its score.
                    </p>
                  ) : (
                    <>
                      {section.chapterResults.length > 0 && (
                        <div className="chapter-result-row chapter-result-labels" aria-hidden="true">
                          <span>Chapter</span>
                          <span>Marks</span>
                          <span>Max</span>
                          <span>Main mistake</span>
                          <span />
                        </div>
                      )}
                      {section.chapterResults.map((row, rowIndex) => {
                        const rowPrefix = `c-${row.id}`
                        const rowErrors = [
                          error(`${rowPrefix}-chapter`),
                          error(`${rowPrefix}-marks`),
                          error(`${rowPrefix}-max`),
                        ].filter(Boolean)
                        return (
                          <div className="chapter-result-row" key={row.id}>
                            <div className="field">
                              <label className="sr-only" htmlFor={`${row.id}-chapter`}>
                                Chapter for result {rowIndex + 1}
                              </label>
                              <select
                                id={`${row.id}-chapter`}
                                className="select select--sm"
                                value={row.chapterId}
                                onChange={(event) =>
                                  updateChapterResult(section.id, row.id, { chapterId: event.target.value })
                                }
                                aria-invalid={Boolean(error(`${rowPrefix}-chapter`))}
                              >
                                <option value="">Choose chapter…</option>
                                {([11, 12] as ClassLevel[]).map((level) => {
                                  const group = availableChapters.filter((chapter) => chapter.classLevel === level)
                                  if (group.length === 0) return null
                                  return (
                                    <optgroup key={level} label={`Class ${level}`}>
                                      {group.map((chapter) => (
                                        <option key={chapter.id} value={chapter.id}>
                                          {chapter.title}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )
                                })}
                              </select>
                            </div>
                            <div className="field">
                              <label className="sr-only" htmlFor={`${row.id}-marks`}>
                                Chapter marks obtained for result {rowIndex + 1}
                              </label>
                              <input
                                id={`${row.id}-marks`}
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                className="input input--sm"
                                value={row.marksObtained}
                                onChange={(event) =>
                                  updateChapterResult(section.id, row.id, { marksObtained: event.target.value })
                                }
                                placeholder="Marks"
                                aria-invalid={Boolean(error(`${rowPrefix}-marks`))}
                              />
                            </div>
                            <div className="field">
                              <label className="sr-only" htmlFor={`${row.id}-max`}>
                                Chapter maximum marks for result {rowIndex + 1}
                              </label>
                              <input
                                id={`${row.id}-max`}
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                className="input input--sm"
                                value={row.maxMarks}
                                onChange={(event) =>
                                  updateChapterResult(section.id, row.id, { maxMarks: event.target.value })
                                }
                                placeholder="Max"
                                aria-invalid={Boolean(error(`${rowPrefix}-max`))}
                              />
                            </div>
                            <div className="field result-mistake">
                              <label className="sr-only" htmlFor={`${row.id}-mistake`}>
                                Main mistake in this chapter
                              </label>
                              <select
                                id={`${row.id}-mistake`}
                                className="select select--sm"
                                value={row.mistake}
                                onChange={(event) =>
                                  updateChapterResult(section.id, row.id, {
                                    mistake: event.target.value as '' | MistakeKey,
                                  })
                                }
                              >
                                <option value="">Mistake? (optional)</option>
                                {MISTAKE_KEYS.map((key) => (
                                  <option key={key} value={key}>
                                    {MISTAKE_LABELS[key]}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              className="btn btn--sm btn--ghost btn--icon"
                              aria-label={`Remove chapter result ${rowIndex + 1}`}
                              onClick={() => removeChapterResult(section.id, row.id)}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                            {rowErrors.length > 0 && (
                              <p className="error-text chapter-result-error" role="alert">
                                {rowErrors.join(' ')}
                              </p>
                            )}
                          </div>
                        )
                      })}
                      <div className="chapter-result-add">
                        <button
                          type="button"
                          className="btn btn--sm btn--ghost"
                          onClick={() => addChapterResult(section.id)}
                        >
                          <Plus size={15} aria-hidden="true" />
                          Add chapter result
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </section>

          <div className="form-total" aria-live="polite">
            <span>Paper total</span>
            {liveMax > 0 ? (
              <strong>
                {liveMarks} / {liveMax} marks{livePct !== undefined ? ` · ${Math.round(livePct * 100)}%` : ''}
              </strong>
            ) : (
              <strong>Add maximum marks to see the total</strong>
            )}
            <span className="muted">Totals update as you type; nothing is saved until you press Save.</span>
          </div>

          <div className="form-actions" style={{ marginTop: 0 }}>
            <Link to={existing ? `/papers/${existing.id}` : '/papers'} className="btn">
              Cancel
            </Link>
            <button type="submit" className="btn btn--primary btn--lg" disabled={saving}>
              {saving ? 'Saving…' : existing ? 'Save changes' : 'Save paper'}
            </button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={pendingTemplate !== null}
        title="Replace your current sections?"
        confirmLabel={`Use ${pendingTemplate ? getTemplate(pendingTemplate)?.name ?? 'template' : 'template'}`}
        cancelLabel="Keep what I have"
        tone="primary"
        onClose={() => setPendingTemplate(null)}
        onConfirm={() => {
          if (pendingTemplate) applyTemplate(pendingTemplate)
          setPendingTemplate(null)
        }}
      >
        <p>
          Choosing a different template replaces every section, marks, count and chapter result you have entered. The
          paper title, type and exam track are reset to the template’s defaults too.
        </p>
      </ConfirmDialog>
    </>
  )
}
