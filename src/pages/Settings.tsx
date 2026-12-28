import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, Database, Download, LockKeyhole, Plus, RotateCcw, ShieldCheck, Smartphone, Upload } from 'lucide-react'
import { ConfirmDialog } from '../components/Dialog'
import { useToast } from '../components/Toast'
import { todayISO } from '../lib/dates'
import { GOAL_DESCRIPTIONS, GOAL_LABELS } from '../lib/format'
import { backupSummary, parseBackupText, type BackupData } from '../lib/backup'
import { useApp } from '../state/AppContext'
import { CLASS_LEVELS, type ClassLevel, type Goal } from '../types'

const GOALS: Goal[] = ['NEET', 'JEE', 'BOTH']

function formatTimestamp(iso: string | undefined): string {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown'
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function Settings() {
  const { profile } = useApp()
  // Remount the draft form whenever the saved profile changes (save, import, reset).
  const draftKey = `${profile.name}|${profile.goal}|${profile.activeClass}|${profile.targetDate}`
  return <SettingsContent key={draftKey} />
}

function SettingsContent() {
  const {
    settings,
    profile,
    subjects,
    chapters,
    papers,
    customChapters,
    updateProfile,
    exportBackup,
    importBackup,
    clearSampleData,
    resetEverything,
    addCustomSubject,
    addCustomChapter,
  } = useApp()
  const { notify } = useToast()
  const today = todayISO()

  // ── Profile ────────────────────────────────────────────────
  const [name, setName] = useState(profile.name)
  const [goal, setGoal] = useState<Goal>(profile.goal)
  const [activeClass, setActiveClass] = useState<ClassLevel>(profile.activeClass)
  const [targetDate, setTargetDate] = useState(profile.targetDate)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  const profileDirty =
    name.trim() !== profile.name || goal !== profile.goal || activeClass !== profile.activeClass || targetDate !== profile.targetDate

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingProfile) return
    if (targetDate && (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || targetDate < today)) {
      setProfileError('Choose today or a later date for your target, or leave it blank.')
      return
    }
    setProfileError(null)
    setSavingProfile(true)
    try {
      await updateProfile({
        name: name.trim().slice(0, 40),
        goal,
        activeClass,
        targetDate,
      })
      notify('Profile saved. Goal changes never remove papers, chapters or notes.')
    } catch (cause) {
      console.error(cause)
      setProfileError('Margin could not save your profile in this browser. Check that site storage is allowed, then try again.')
    } finally {
      setSavingProfile(false)
    }
  }

  function resetProfileDraft() {
    setName(profile.name)
    setGoal(profile.goal)
    setActiveClass(profile.activeClass)
    setTargetDate(profile.targetDate)
    setProfileError(null)
  }

  // ── Custom subject & chapter ───────────────────────────────
  const [subjectName, setSubjectName] = useState('')
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const [addingSubject, setAddingSubject] = useState(false)

  async function handleAddSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (addingSubject) return
    setAddingSubject(true)
    const result = await addCustomSubject(subjectName)
    if (!result.ok) {
      setSubjectError(result.error)
      setAddingSubject(false)
      return
    }
    setSubjectError(null)
    setSubjectName('')
    setAddingSubject(false)
    notify(`“${result.value.name}” added. You can now add chapters and log paper sections for it.`)
  }

  const [chapterTitle, setChapterTitle] = useState('')
  const [chapterUnit, setChapterUnit] = useState('')
  const [chapterSubject, setChapterSubject] = useState('physics')
  const [chapterClass, setChapterClass] = useState<ClassLevel>(12)
  const [chapterError, setChapterError] = useState<string | null>(null)
  const [addingChapter, setAddingChapter] = useState(false)

  async function handleAddChapter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (addingChapter) return
    setAddingChapter(true)
    const result = await addCustomChapter({
      title: chapterTitle,
      unit: chapterUnit,
      subjectId: chapterSubject,
      classLevel: chapterClass,
    })
    if (!result.ok) {
      setChapterError(result.error)
      setAddingChapter(false)
      return
    }
    setChapterError(null)
    setChapterTitle('')
    setChapterUnit('')
    setAddingChapter(false)
    notify(`“${result.value.title}” added to your syllabus.`)
  }

  // ── Backups & data ─────────────────────────────────────────
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [pendingImport, setPendingImport] = useState<BackupData | null>(null)
  const [confirmClearSample, setConfirmClearSample] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [exporting, setExporting] = useState(false)

  async function handleExport() {
    if (exporting) return
    setExporting(true)
    try {
      await exportBackup()
      notify('Backup downloaded. Keep the JSON file somewhere you can find it.')
    } catch (cause) {
      console.error(cause)
      notify('The backup could not be downloaded. Check your browser’s download settings and try again.', 'error')
    } finally {
      setExporting(false)
    }
  }

  async function handleFileChosen(file: File | undefined) {
    if (!file) return
    setImportError(null)
    if (file.size > 6_000_000) {
      setImportError('That file is larger than 6 MB. Check that you selected a Margin backup.')
      return
    }
    try {
      const text = await file.text()
      const parsed = parseBackupText(text)
      if (!parsed.ok) {
        setImportError(parsed.error)
        return
      }
      setPendingImport(parsed.data)
    } catch (cause) {
      console.error(cause)
      setImportError('That file could not be read. Try exporting a fresh backup and importing that file.')
    }
  }

  async function confirmImport() {
    if (!pendingImport) return
    try {
      await importBackup(pendingImport)
      setPendingImport(null)
      setImportError(null)
      notify('Backup restored. Your papers, chapters and settings have been replaced.')
    } catch (cause) {
      console.error(cause)
      setPendingImport(null)
      setImportError('The backup could not be saved in this browser. Check that site storage is allowed, then try again.')
    }
  }

  async function handleClearSample() {
    await clearSampleData()
    setConfirmClearSample(false)
    notify('Sample data cleared. Your own record starts empty.')
  }

  async function handleReset() {
    await resetEverything()
    setConfirmReset(false)
    notify('Everything erased from this browser. Margin is back at the start.')
  }

  const importSummaryData = pendingImport ? backupSummary(pendingImport) : null
  const importExportDate = pendingImport
    ? formatTimestamp(pendingImport.exportedAt)
    : ''
  const customChapterCount = customChapters.length
  const customSubjectCount = settings.customSubjects.length
  const hasSamplePapers = settings.sampleData

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">Your record</p>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">
            Your exam goal, custom subjects, backups and the rules Margin uses. Everything here applies to this browser
            only.
          </p>
        </div>
      </div>

      <div className="stack">
        <div className="settings-grid">
          <section className="panel" aria-labelledby="profile-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="profile-title">
                  Your exam goal
                </h2>
                <p className="panel-sub">
                  Changes what the dashboard and coverage bars highlight. No paper, chapter, rating or note is ever
                  deleted when you switch.
                </p>
              </div>
            </div>

            <form className="stack" onSubmit={handleProfileSubmit} noValidate>
              <div className="field">
                <label className="label" htmlFor="set-name">
                  Name <span className="optional">(optional)</span>
                </label>
                <input
                  id="set-name"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Aarav"
                  maxLength={40}
                  autoComplete="off"
                />
              </div>

              <fieldset className="field fieldset">
                <legend className="label">Preparing for</legend>
                <div className="choice-grid">
                  {GOALS.map((option) => (
                    <label className="choice-card" key={option} data-checked={goal === option}>
                      <input
                        type="radio"
                        name="set-goal"
                        value={option}
                        checked={goal === option}
                        onChange={() => setGoal(option)}
                        className="sr-only"
                      />
                      <span className="choice-card-top">
                        <span className="choice-name">{GOAL_LABELS[option]}</span>
                        <span className="omr-target" aria-hidden="true" />
                      </span>
                      <span className="choice-desc">{GOAL_DESCRIPTIONS[option]}</span>
                    </label>
                  ))}
                </div>
                <p className="hint">
                  {profile.goal !== goal
                    ? `Switching from ${GOAL_LABELS[profile.goal]} to ${GOAL_LABELS[goal]} only changes what is highlighted. All records stay.`
                    : 'Switching later never deletes papers, chapters, ratings or notes.'}
                </p>
              </fieldset>

              <div className="form-grid">
                <fieldset className="field fieldset">
                  <legend className="label">Current class</legend>
                  <div className="segmented">
                    {CLASS_LEVELS.map((level) => (
                      <label key={level}>
                        <input
                          type="radio"
                          name="set-class"
                          checked={activeClass === level}
                          onChange={() => setActiveClass(level)}
                        />
                        <span>Class {level}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="field">
                  <label className="label" htmlFor="set-target">
                    Target exam date <span className="optional">(optional)</span>
                  </label>
                  <input
                    id="set-target"
                    type="date"
                    className="input"
                    value={targetDate}
                    min={today}
                    onChange={(event) => {
                      setTargetDate(event.target.value)
                      setProfileError(null)
                    }}
                    aria-invalid={Boolean(profileError)}
                  />
                </div>
              </div>
              <p className="hint" style={{ marginTop: -6 }}>
                The target date is used only to compare your syllabus pace with the weeks left. Leave it blank to skip
                pace notes.
              </p>

              {profileError && (
                <p className="error-text" role="alert">
                  {profileError}
                </p>
              )}

              <div className="form-actions" style={{ marginTop: 0 }}>
                {profileDirty && (
                  <button type="button" className="btn btn--ghost" onClick={resetProfileDraft} disabled={savingProfile}>
                    Undo changes
                  </button>
                )}
                <button type="submit" className="btn btn--primary" disabled={!profileDirty || savingProfile}>
                  {savingProfile ? 'Saving…' : profileDirty ? 'Save profile' : 'Profile saved'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel" aria-labelledby="data-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="data-title">
                  Backup &amp; data
                </h2>
                <p className="panel-sub">
                  Your record lives in this browser. Clear the browser data or change device without a backup and the
                  record is gone.
                </p>
              </div>
            </div>

            <div>
              <div className="data-action">
                <div className="data-action-text">
                  <b>Export a backup</b>
                  <span>
                    Downloads one JSON file with your profile, {papers.length === 1 ? '1 paper' : `${papers.length} papers`},
                    chapter progress, custom subjects and focus ticks. Last backup: {formatTimestamp(settings.lastBackupAt)}.
                  </span>
                </div>
                <button type="button" className="btn" onClick={() => void handleExport()} disabled={exporting}>
                  <Download size={16} aria-hidden="true" />
                  {exporting ? 'Preparing…' : 'Export JSON'}
                </button>
              </div>

              <div className="data-action">
                <div className="data-action-text">
                  <b>Import a backup</b>
                  <span>
                    Restores a Margin backup file. Importing replaces everything currently in this browser; it does not
                    merge. You will see a summary before anything changes.
                  </span>
                </div>
                <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={16} aria-hidden="true" />
                  Choose backup file
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    void handleFileChosen(file)
                  }}
                />
              </div>

              {importError && (
                <p className="error-text" role="alert" style={{ marginTop: 12 }}>
                  {importError}
                </p>
              )}

              {hasSamplePapers && (
                <div className="data-action">
                  <div className="data-action-text">
                    <b>Clear sample data</b>
                    <span>
                      Removes the eight example papers, sample chapter progress and sample ticks. Your profile stays.
                    </span>
                  </div>
                  <button type="button" className="btn" onClick={() => setConfirmClearSample(true)}>
                    Clear sample data
                  </button>
                </div>
              )}

              <div className="data-action">
                <div className="data-action-text">
                  <b>Erase everything</b>
                  <span>
                    Deletes every paper, chapter rating, note and custom item from this browser, and returns to the
                    welcome screen. Export a backup first if you might want the record back.
                  </span>
                </div>
                <button type="button" className="btn btn--danger" onClick={() => setConfirmReset(true)}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Erase everything
                </button>
              </div>
            </div>

            <p className="privacy-line" style={{ marginTop: 18 }}>
              <ShieldCheck size={16} aria-hidden="true" style={{ color: 'var(--mint)' }} />
              <span>
                No account, no server, no analytics. There are no network requests carrying your record; the only way
                data leaves this browser is a backup file you export yourself.
              </span>
            </p>
          </section>
        </div>

        <section className="panel" aria-labelledby="custom-title">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" id="custom-title">
                Subjects &amp; chapters
              </h2>
              <p className="panel-sub">
                The CBSE/NCERT chapter map is built in. Add your own subjects or chapters when your school covers
                something extra. Custom items are included in backups.
              </p>
            </div>
            <span className="tag">
              {customSubjectCount} custom {customSubjectCount === 1 ? 'subject' : 'subjects'} · {customChapterCount} custom{' '}
              {customChapterCount === 1 ? 'chapter' : 'chapters'}
            </span>
          </div>

          <div className="grid-2">
            <div>
              <h3 className="subsection-title" style={{ marginTop: 0 }}>
                Add a custom subject
              </h3>
              <form className="stack-sm" onSubmit={handleAddSubject} noValidate>
                <div className="field">
                  <label className="label" htmlFor="custom-subject-name">
                    Subject name
                  </label>
                  <input
                    id="custom-subject-name"
                    className="input"
                    value={subjectName}
                    onChange={(event) => {
                      setSubjectName(event.target.value)
                      setSubjectError(null)
                    }}
                    placeholder="e.g. Computer Science"
                    maxLength={40}
                  />
                  <p className="hint">
                    Use it for papers, chapter results and syllabus tracking. Class 11–12 CBSE subjects are already
                    built in.
                  </p>
                </div>
                {subjectError && (
                  <p className="error-text" role="alert">
                    {subjectError}
                  </p>
                )}
                <div>
                  <button type="submit" className="btn btn--sm" disabled={addingSubject}>
                    <Plus size={15} aria-hidden="true" />
                    {addingSubject ? 'Adding…' : 'Add subject'}
                  </button>
                </div>
              </form>

              {settings.customSubjects.length > 0 ? (
                <div className="ruled-list" style={{ marginTop: 18 }}>
                  {settings.customSubjects.map((subject) => {
                    const count = chapters.filter((chapter) => chapter.subjectId === subject.id).length
                    return (
                      <div className="ruled-row" key={subject.id}>
                        <div>
                          <div className="ruled-title">
                            <span
                              className="chip-dot"
                              style={{ background: subject.color, marginRight: 8 }}
                              aria-hidden="true"
                            />
                            {subject.name}
                          </div>
                          <div className="ruled-meta">
                            {count === 0 ? 'No chapters yet — add one on the right.' : `${count} ${count === 1 ? 'chapter' : 'chapters'}`}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="hint" style={{ marginTop: 14 }}>
                  No custom subjects yet.
                </p>
              )}
            </div>

            <div>
              <h3 className="subsection-title" style={{ marginTop: 0 }}>
                Add a custom chapter
              </h3>
              <form className="stack-sm" onSubmit={handleAddChapter} noValidate>
                <div className="field">
                  <label className="label" htmlFor="custom-chapter-title-settings">
                    Chapter title
                  </label>
                  <input
                    id="custom-chapter-title-settings"
                    className="input"
                    value={chapterTitle}
                    onChange={(event) => {
                      setChapterTitle(event.target.value)
                      setChapterError(null)
                    }}
                    placeholder="e.g. School workbook unit 4"
                    maxLength={90}
                  />
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label className="label" htmlFor="custom-chapter-subject-settings">
                      Subject
                    </label>
                    <select
                      id="custom-chapter-subject-settings"
                      className="select"
                      value={chapterSubject}
                      onChange={(event) => {
                        setChapterSubject(event.target.value)
                        setChapterError(null)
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
                    <label className="label" htmlFor="custom-chapter-class-settings">
                      Class
                    </label>
                    <select
                      id="custom-chapter-class-settings"
                      className="select"
                      value={chapterClass}
                      onChange={(event) => setChapterClass(Number(event.target.value) as ClassLevel)}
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
                  <label className="label" htmlFor="custom-chapter-unit-settings">
                    Unit <span className="optional">(optional)</span>
                  </label>
                  <input
                    id="custom-chapter-unit-settings"
                    className="input"
                    value={chapterUnit}
                    onChange={(event) => setChapterUnit(event.target.value)}
                    placeholder="e.g. Additional chapters"
                    maxLength={70}
                  />
                </div>
                {chapterError && (
                  <p className="error-text" role="alert">
                    {chapterError}
                  </p>
                )}
                <div>
                  <button type="submit" className="btn btn--sm" disabled={addingChapter}>
                    <Plus size={15} aria-hidden="true" />
                    {addingChapter ? 'Adding…' : 'Add chapter'}
                  </button>
                </div>
              </form>

              {customChapters.length > 0 && (
                <div className="ruled-list" style={{ marginTop: 18 }}>
                  {customChapters.map((chapter) => (
                    <div className="ruled-row" key={chapter.id}>
                      <div>
                        <div className="ruled-title">{chapter.title}</div>
                        <div className="ruled-meta">
                          {subjects.find((subject) => subject.id === chapter.subjectId)?.name ?? chapter.subjectId} ·
                          Class {chapter.classLevel} · {chapter.unit}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <p className="chart-note">
            Custom chapters can be scored like any other chapter in papers. To review or edit their coverage, open{' '}
            <Link to="/syllabus" className="text-link" style={{ fontSize: 'inherit' }}>
              Syllabus
            </Link>
            .
          </p>
        </section>

        <div className="grid-2">
          <section className="panel" aria-labelledby="rules-title">
            <div className="panel-head">
              <div>
                <h2 className="panel-title" id="rules-title">
                  How Margin reads your record
                </h2>
                <p className="panel-sub">Every note is rule-based and shows its evidence. No AI, no hidden scoring.</p>
              </div>
            </div>
            <dl className="rule-def">
              <dt>Paper score</dt>
              <dd>Marks obtained ÷ maximum marks across all sections, shown as a percentage.</dd>
              <dt>Trend</dt>
              <dd>
                Your latest paper compared with the average of the up to three papers before it. Up or down by 3
                percentage points or more is treated as a move.
              </dd>
              <dt>Subject balance</dt>
              <dd>
                Marks are pooled by subject across papers. A gap of 10 points or more between the strongest and weakest
                subject raises a repair note. Botany and Zoology count together as Biology.
              </dd>
              <dt>Accuracy &amp; attempts</dt>
              <dd>
                Accuracy is correct ÷ attempted. Attempt rate is attempted ÷ total questions. Both need all three
                question counts on a paper; marks alone never produce them.
              </dd>
              <dt>Error patterns</dt>
              <dd>
                Mistake counts from your last three papers are summed. A cause leading your errors by a clear share
                raises a habit note, with one concrete action.
              </dd>
              <dt>Weak chapters</dt>
              <dd>
                Across paper results, under 50% overall, under 40% on the latest check, or a concept error with under
                65% overall flags Re-learn. Under 75% flags Needs revision. 75%+ on two or more checks is Solid. One
                good check schedules Needs revision.
              </dd>
              <dt>Revision spacing</dt>
              <dd>
                Re-learn is first revised 1 day later; Completed and Needs revision, 3 days later. After each pass the
                gap grows: 3, 7, 14, 30, then 60 days. Solid clears the due date.
              </dd>
              <dt>Syllabus pace</dt>
              <dd>
                Uses your goal subjects and target date. It compares chapters finished in the last four weeks with the
                weekly pace needed to finish the rest. It is skipped when no target date is set.
              </dd>
              <dt>Weekly focus</dt>
              <dd>
                Up to three actions, one per area first (repair, habits, schedule, data), chosen by priority. Ticks
                reset each Monday.
              </dd>
            </dl>
          </section>

          <div className="stack">
            <section className="panel" aria-labelledby="privacy-title">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id="privacy-title">
                    Private by design
                  </h2>
                  <p className="panel-sub">No login. No server. No third-party requests with your data.</p>
                </div>
              </div>
              <ul className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                <li className="row" style={{ alignItems: 'flex-start' }}>
                  <Database size={17} aria-hidden="true" style={{ color: 'var(--cobalt)', flex: 'none', marginTop: 2 }} />
                  <span style={{ fontSize: 14.5, color: '#c8d5d9' }}>
                    Papers, chapter progress and settings are stored in this browser’s IndexedDB. Nothing is uploaded.
                  </span>
                </li>
                <li className="row" style={{ alignItems: 'flex-start' }}>
                  <LockKeyhole size={17} aria-hidden="true" style={{ color: 'var(--mint)', flex: 'none', marginTop: 2 }} />
                  <span style={{ fontSize: 14.5, color: '#c8d5d9' }}>
                    On a shared device, use your own browser profile or erase your data before you leave.
                  </span>
                </li>
                <li className="row" style={{ alignItems: 'flex-start' }}>
                  <Smartphone size={17} aria-hidden="true" style={{ color: 'var(--amber)', flex: 'none', marginTop: 2 }} />
                  <span style={{ fontSize: 14.5, color: '#c8d5d9' }}>
                    Margin is an installable web app. After the first visit it opens offline; new data is saved locally
                    and survives refreshes. Add it to your home screen from your browser menu.
                  </span>
                </li>
                <li className="row" style={{ alignItems: 'flex-start' }}>
                  <CircleAlert size={17} aria-hidden="true" style={{ color: 'var(--apricot)', flex: 'none', marginTop: 2 }} />
                  <span style={{ fontSize: 14.5, color: '#c8d5d9' }}>
                    Clearing site data, using a different browser or a private window means a fresh record. Export a
                    backup after papers you care about.
                  </span>
                </li>
              </ul>
            </section>

            <section className="panel" aria-labelledby="credits-title">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title" id="credits-title">
                    Credits &amp; licences
                  </h2>
                  <p className="panel-sub">Built with open-source tools, public syllabi and shared design guidance.</p>
                </div>
              </div>
              <div className="credit-list">
                <p>
                  <b>Margin</b> is a personal study tracker for CBSE Class 11–12 students. Chapter titles follow the
                  rationalised CBSE/NCERT senior secondary syllabus; always confirm with your school’s current
                  curriculum.
                </p>
                <p>
                  Design and copy were shaped with{' '}
                  <a href="https://github.com/heydamir/unslop" target="_blank" rel="noreferrer noopener">
                    heydamir/unslop
                  </a>{' '}
                  (CC BY 4.0) and checked with{' '}
                  <a href="https://github.com/erkamyaman/unslop-anything" target="_blank" rel="noreferrer noopener">
                    erkamyaman/unslop-anything
                  </a>{' '}
                  (MIT).
                </p>
                <p>
                  Interface guidance came from the open Agent Skills <b>frontend-design</b>, <b>theme-factory</b>,{' '}
                  <b>web-artifacts-builder</b> and <b>webapp-testing</b> workflows.
                </p>
                <p>
                  Typefaces: Bricolage Grotesque and Atkinson Hyperlegible, self-hosted through Fontsource under the
                  SIL Open Font License. Built with React, Vite, Tailwind CSS, Recharts, Dexie, Zod and lucide icons.
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingImport !== null}
        title="Replace this browser’s record?"
        confirmLabel="Import and replace"
        tone="primary"
        onClose={() => setPendingImport(null)}
        onConfirm={confirmImport}
      >
        <p>
          This backup was exported on <strong>{importExportDate}</strong> and contains:
        </p>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li>
            <strong>{importSummaryData?.papers ?? 0}</strong> {(importSummaryData?.papers ?? 0) === 1 ? 'paper' : 'papers'}
          </li>
          <li>
            <strong>{importSummaryData?.chapters ?? 0}</strong> chapter progress{' '}
            {(importSummaryData?.chapters ?? 0) === 1 ? 'entry' : 'entries'}
          </li>
          <li>
            <strong>{importSummaryData?.customChapters ?? 0}</strong> custom{' '}
            {(importSummaryData?.customChapters ?? 0) === 1 ? 'chapter' : 'chapters'} and{' '}
            <strong>{importSummaryData?.customSubjects ?? 0}</strong> custom{' '}
            {(importSummaryData?.customSubjects ?? 0) === 1 ? 'subject' : 'subjects'}
          </li>
        </ul>
        <p style={{ marginTop: 10 }}>
          Everything currently in this browser ({papers.length === 1 ? '1 paper' : `${papers.length} papers`}, chapter
          ratings, notes and settings) will be replaced. This cannot be undone.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmClearSample}
        title="Clear sample data?"
        confirmLabel="Clear sample data"
        onClose={() => setConfirmClearSample(false)}
        onConfirm={handleClearSample}
      >
        <p>
          This removes the eight sample papers, their chapter results, the sample checklist progress and custom
          revision marks. Your profile and any custom subjects or chapters stay.
        </p>
        <p style={{ marginTop: 10 }}>
          Anything you logged yourself in this record is removed too, so export a backup first if you need one.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        title="Erase everything?"
        confirmLabel="Erase my record"
        onClose={() => setConfirmReset(false)}
        onConfirm={handleReset}
      >
        <p>
          This deletes <strong>all</strong> papers, chapter progress, notes, custom subjects, custom chapters and
          settings from this browser, then returns you to the welcome screen.
        </p>
        <p style={{ marginTop: 10 }}>
          It cannot be undone. Export a backup first if you might want this record back.
        </p>
      </ConfirmDialog>
    </>
  )
}
