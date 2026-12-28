import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { FIXED_SUBJECTS, SEED_CHAPTERS, SUBJECT_COLOR_POOL } from '../data/curriculum'
import { buildSampleData } from '../data/sample'
import { backupFilename, createBackup, type BackupData } from '../lib/backup'
import { clearAllData, clearActivityData, db, loadSnapshot, putSettings, replaceAllData } from '../lib/db'
import { startOfWeekISO, toISODate, todayISO } from '../lib/dates'
import { uid } from '../lib/ids'
import {
  applyCoverageChange,
  applyManualRetention,
  applyTestAutoRetention,
  defaultProgress,
  markChapterRevised,
  normalizeProgressMap,
  resetChapterToAuto,
} from '../lib/progress'
import { sortChapters } from '../lib/subjects'
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  type AppSettings,
  type Chapter,
  type ChapterProgress,
  type ClassLevel,
  type Coverage,
  type ExamKey,
  type Goal,
  type Paper,
  type Profile,
  type Retention,
  type Subject,
} from '../types'

export interface OnboardingInput {
  name: string
  goal: Goal
  activeClass: ClassLevel
  targetDate: string
  withSample: boolean
}

export type AddResult<T> = { ok: true; value: T } | { ok: false; error: string }

export interface AppContextValue {
  ready: boolean
  loadError: string | null
  settings: AppSettings
  profile: Profile
  papers: Paper[]
  progress: Record<string, ChapterProgress>
  customChapters: Chapter[]
  subjects: Subject[]
  chapters: Chapter[]
  completeOnboarding: (input: OnboardingInput) => Promise<void>
  updateProfile: (patch: Partial<Profile>) => Promise<void>
  savePaper: (paper: Paper) => Promise<void>
  deletePaper: (paperId: string) => Promise<void>
  setCoverage: (chapterId: string, coverage: Coverage) => Promise<ChapterProgress>
  setRetention: (chapterId: string, retention: Exclude<Retention, 'unrated'>) => Promise<ChapterProgress>
  resetRetention: (chapterId: string) => Promise<ChapterProgress>
  markRevised: (chapterId: string) => Promise<ChapterProgress>
  setSolid: (chapterId: string) => Promise<ChapterProgress>
  setChapterNote: (chapterId: string, note: string) => Promise<ChapterProgress>
  addCustomSubject: (name: string) => Promise<AddResult<Subject>>
  addCustomChapter: (input: { title: string; unit: string; subjectId: string; classLevel: ClassLevel }) => Promise<AddResult<Chapter>>
  toggleFocusAction: (actionId: string) => Promise<void>
  exportBackup: () => Promise<void>
  importBackup: (data: BackupData) => Promise<void>
  clearSampleData: () => Promise<void>
  resetEverything: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

function examsForNewChapter(subjectId: string): ExamKey[] {
  if (subjectId === 'physics' || subjectId === 'chemistry') return ['cbse', 'neet', 'jee']
  if (subjectId === 'mathematics') return ['cbse', 'jee']
  if (subjectId === 'biology') return ['cbse', 'neet']
  return ['cbse']
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [papers, setPapers] = useState<Paper[]>([])
  const [progress, setProgress] = useState<Record<string, ChapterProgress>>({})
  const [customChapters, setCustomChapters] = useState<Chapter[]>([])

  useEffect(() => {
    let cancelled = false
    loadSnapshot()
      .then((snapshot) => {
        if (cancelled) return
        if (snapshot.settings) {
          setSettings({
            ...DEFAULT_SETTINGS,
            ...snapshot.settings,
            profile: { ...DEFAULT_PROFILE, ...snapshot.settings.profile },
          })
          setPapers(snapshot.papers)
          setProgress(normalizeProgressMap(Object.fromEntries(snapshot.progress.map((entry) => [entry.chapterId, entry]))))
          setCustomChapters(snapshot.customChapters)
        }
        setReady(true)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        console.error('Could not open the local database.', error)
        setLoadError('Margin could not open its local database. Check that your browser allows site storage, then reload the page.')
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const subjects = useMemo<Subject[]>(() => [...FIXED_SUBJECTS, ...settings.customSubjects], [settings.customSubjects])
  const chapters = useMemo<Chapter[]>(
    () => sortChapters([...SEED_CHAPTERS, ...customChapters], subjects),
    [customChapters, subjects],
  )
  const profile = settings.profile

  async function persistProgress(next: Record<string, ChapterProgress>): Promise<void> {
    await db.transaction('rw', db.progress, async () => {
      await db.progress.clear()
      await db.progress.bulkPut(Object.values(next))
    })
    setProgress(next)
  }

  async function persistSettings(next: AppSettings): Promise<void> {
    await putSettings(next)
    setSettings(next)
  }

  async function completeOnboarding(input: OnboardingInput): Promise<void> {
    if (input.withSample) {
      const sample = buildSampleData(todayISO())
      const nextSettings: AppSettings = {
        ...sample.settings,
        profile: {
          name: input.name.trim(),
          goal: input.goal,
          activeClass: input.activeClass,
          targetDate: input.targetDate,
          onboarded: true,
        },
      }
      await replaceAllData({
        settings: nextSettings,
        papers: sample.papers,
        progress: sample.progress,
        customChapters: sample.customChapters,
      })
      setSettings(nextSettings)
      setPapers(sample.papers)
      setProgress(sample.progress)
      setCustomChapters(sample.customChapters)
      return
    }

    const nextSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      profile: {
        name: input.name.trim(),
        goal: input.goal,
        activeClass: input.activeClass,
        targetDate: input.targetDate,
        onboarded: true,
      },
    }
    await replaceAllData({ settings: nextSettings, papers: [], progress: {}, customChapters: [] })
    setSettings(nextSettings)
    setPapers([])
    setProgress({})
    setCustomChapters([])
  }

  async function updateProfile(patch: Partial<Profile>): Promise<void> {
    await persistSettings({ ...settings, profile: { ...settings.profile, ...patch } })
  }

  async function savePaper(paper: Paper): Promise<void> {
    const exists = papers.some((entry) => entry.id === paper.id)
    const nextPapers = exists ? papers.map((entry) => (entry.id === paper.id ? paper : entry)) : [...papers, paper]
    const nextProgress = applyTestAutoRetention(progress, nextPapers, chapters, subjects, todayISO())
    await db.transaction('rw', db.papers, db.progress, async () => {
      await db.papers.put(paper)
      await db.progress.clear()
      await db.progress.bulkPut(Object.values(nextProgress))
    })
    setPapers(nextPapers)
    setProgress(nextProgress)
  }

  async function deletePaper(paperId: string): Promise<void> {
    const nextPapers = papers.filter((entry) => entry.id !== paperId)
    const nextProgress = applyTestAutoRetention(progress, nextPapers, chapters, subjects, todayISO())
    await db.transaction('rw', db.papers, db.progress, async () => {
      await db.papers.delete(paperId)
      await db.progress.clear()
      await db.progress.bulkPut(Object.values(nextProgress))
    })
    setPapers(nextPapers)
    setProgress(nextProgress)
  }

  function currentProgress(chapterId: string): ChapterProgress {
    return progress[chapterId] ?? defaultProgress(chapterId)
  }

  async function setCoverage(chapterId: string, coverage: Coverage): Promise<ChapterProgress> {
    const next = applyCoverageChange(currentProgress(chapterId), coverage, todayISO())
    await persistProgress({ ...progress, [chapterId]: next })
    return next
  }

  async function setRetention(chapterId: string, retention: Exclude<Retention, 'unrated'>): Promise<ChapterProgress> {
    const next = applyManualRetention(currentProgress(chapterId), retention, todayISO())
    await persistProgress({ ...progress, [chapterId]: next })
    return next
  }

  async function resetRetention(chapterId: string): Promise<ChapterProgress> {
    const nextMap = resetChapterToAuto(progress, chapterId, papers, chapters, subjects, todayISO())
    await persistProgress(nextMap)
    return nextMap[chapterId] ?? currentProgress(chapterId)
  }

  async function markRevised(chapterId: string): Promise<ChapterProgress> {
    const next = markChapterRevised(currentProgress(chapterId), todayISO())
    await persistProgress({ ...progress, [chapterId]: next })
    return next
  }

  async function setSolid(chapterId: string): Promise<ChapterProgress> {
    return setRetention(chapterId, 'solid')
  }

  async function setChapterNote(chapterId: string, note: string): Promise<ChapterProgress> {
    const base = currentProgress(chapterId)
    const trimmed = note.trim()
    const { note: _oldNote, ...rest } = base
    const next: ChapterProgress = trimmed ? { ...rest, note: trimmed } : rest
    await persistProgress({ ...progress, [chapterId]: next })
    return next
  }

  async function addCustomSubject(name: string): Promise<AddResult<Subject>> {
    const trimmed = name.trim().replace(/\s+/g, ' ')
    if (trimmed.length < 2) return { ok: false, error: 'Enter a subject name with at least two characters.' }
    if (subjects.some((subject) => subject.name.toLowerCase() === trimmed.toLowerCase())) {
      return { ok: false, error: `${trimmed} is already in your subject list.` }
    }
    const customCount = settings.customSubjects.length
    const subject: Subject = {
      id: uid('subject'),
      name: trimmed,
      short: trimmed.slice(0, 4),
      color: SUBJECT_COLOR_POOL[customCount % SUBJECT_COLOR_POOL.length] ?? '#C7A6FF',
      group: 'Other',
      custom: true,
    }
    const nextSettings = { ...settings, customSubjects: [...settings.customSubjects, subject] }
    await persistSettings(nextSettings)
    return { ok: true, value: subject }
  }

  async function addCustomChapter(input: {
    title: string
    unit: string
    subjectId: string
    classLevel: ClassLevel
  }): Promise<AddResult<Chapter>> {
    const title = input.title.trim().replace(/\s+/g, ' ')
    const unit = input.unit.trim().replace(/\s+/g, ' ') || 'Additional chapters'
    if (title.length < 2) return { ok: false, error: 'Enter a chapter title with at least two characters.' }
    if (!subjects.some((subject) => subject.id === input.subjectId)) {
      return { ok: false, error: 'Choose a subject for this chapter.' }
    }
    if (
      chapters.some(
        (chapter) =>
          chapter.classLevel === input.classLevel &&
          chapter.subjectId === input.subjectId &&
          chapter.title.toLowerCase() === title.toLowerCase(),
      )
    ) {
      return { ok: false, error: 'That chapter is already in this subject and class.' }
    }
    const chapter: Chapter = {
      id: uid('chapter'),
      classLevel: input.classLevel,
      subjectId: input.subjectId,
      unit,
      title,
      order: 1000 + customChapters.length,
      exams: examsForNewChapter(input.subjectId),
      custom: true,
    }
    const nextProgress = { ...progress, [chapter.id]: defaultProgress(chapter.id) }
    await db.transaction('rw', db.customChapters, db.progress, async () => {
      await db.customChapters.put(chapter)
      await db.progress.put(nextProgress[chapter.id] as ChapterProgress)
    })
    setCustomChapters([...customChapters, chapter])
    setProgress(nextProgress)
    return { ok: true, value: chapter }
  }

  async function toggleFocusAction(actionId: string): Promise<void> {
    const week = startOfWeekISO(todayISO())
    const current = settings.focusCompletions[week] ?? []
    const nextList = current.includes(actionId) ? current.filter((id) => id !== actionId) : [...current, actionId]
    await persistSettings({
      ...settings,
      focusCompletions: { ...settings.focusCompletions, [week]: nextList },
    })
  }

  async function exportBackup(): Promise<void> {
    const exportedAt = new Date().toISOString()
    const backup = createBackup({ settings, papers, progress, customChapters, exportedAt })
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = backupFilename(toISODate(new Date()))
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    await persistSettings({ ...settings, lastBackupAt: exportedAt })
  }

  async function importBackup(data: BackupData): Promise<void> {
    const nextSettings: AppSettings = {
      id: 'app',
      profile: { ...DEFAULT_PROFILE, ...data.profile, onboarded: true },
      customSubjects: data.customSubjects,
      focusCompletions: data.focusCompletions,
      sampleData: false,
    }
    const importedChapters = [...SEED_CHAPTERS, ...data.customChapters]
    const importedSubjects = [...FIXED_SUBJECTS, ...data.customSubjects]
    const normalized = normalizeProgressMap(
      Object.fromEntries(data.progress.map((entry) => [entry.chapterId, entry])),
    )
    const recomputed = applyTestAutoRetention(
      normalized,
      data.papers,
      sortChapters(importedChapters, importedSubjects),
      importedSubjects,
      todayISO(),
    )
    await replaceAllData({
      settings: nextSettings,
      papers: data.papers,
      progress: recomputed,
      customChapters: data.customChapters,
    })
    setSettings(nextSettings)
    setPapers(data.papers)
    setProgress(recomputed)
    setCustomChapters(data.customChapters)
  }

  async function clearSampleData(): Promise<void> {
    const nextSettings: AppSettings = { ...settings, sampleData: false, focusCompletions: {} }
    await clearActivityData(nextSettings)
    setSettings(nextSettings)
    setPapers([])
    setProgress({})
    setCustomChapters([])
  }

  async function resetEverything(): Promise<void> {
    await clearAllData()
    setSettings(DEFAULT_SETTINGS)
    setPapers([])
    setProgress({})
    setCustomChapters([])
  }

  const value: AppContextValue = {
    ready,
    loadError,
    settings,
    profile,
    papers,
    progress,
    customChapters,
    subjects,
    chapters,
    completeOnboarding,
    updateProfile,
    savePaper,
    deletePaper,
    setCoverage,
    setRetention,
    resetRetention,
    markRevised,
    setSolid,
    setChapterNote,
    addCustomSubject,
    addCustomChapter,
    toggleFocusAction,
    exportBackup,
    importBackup,
    clearSampleData,
    resetEverything,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
