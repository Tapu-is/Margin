import { MISTAKE_KEYS, type Chapter, type ClassLevel, type ExamTrack, type MistakeCounts, type MistakeKey, type Paper, type PaperSection, type Subject } from '../types'
import { formatDate } from './dates'
import { findSubject } from './subjects'

export function emptyMistakes(): MistakeCounts {
  return { concept: 0, silly: 0, calculation: 0, guess: 0, time: 0 }
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

export function pctOf(obtained: number, max: number): number {
  if (!Number.isFinite(obtained) || !Number.isFinite(max) || max <= 0) return 0
  return clamp01(obtained / max)
}

export function sectionHasCounts(section: PaperSection): boolean {
  return (
    typeof section.totalQuestions === 'number' &&
    typeof section.attempted === 'number' &&
    typeof section.correct === 'number' &&
    section.totalQuestions > 0
  )
}

export interface TestStats {
  totalMax: number
  totalMarks: number
  pct: number
  sectionCount: number
  hasCounts: boolean
  countedSections: number
  questions?: number
  attempted?: number
  correct?: number
  accuracy?: number
  attemptRate?: number
  mistakesTotal: number
  timePerQuestion?: number
}

export function getTestStats(test: Paper): TestStats {
  let totalMax = 0
  let totalMarks = 0
  let questions = 0
  let attempted = 0
  let correct = 0
  let countedSections = 0
  let mistakesTotal = 0

  for (const section of test.sections) {
    totalMax += section.maxMarks
    totalMarks += section.marksObtained
    mistakesTotal += MISTAKE_KEYS.reduce((sum, key) => sum + (section.mistakes?.[key] ?? 0), 0)
    if (sectionHasCounts(section)) {
      countedSections += 1
      questions += section.totalQuestions ?? 0
      attempted += section.attempted ?? 0
      correct += section.correct ?? 0
    }
  }

  const hasCounts = countedSections > 0
  const accuracy = hasCounts && attempted > 0 ? clamp01(correct / attempted) : undefined
  const attemptRate = hasCounts && questions > 0 ? clamp01(attempted / questions) : undefined
  const timePerQuestion =
    test.durationMin && test.durationMin > 0 && hasCounts && attempted > 0
      ? test.durationMin / attempted
      : undefined

  return {
    totalMax,
    totalMarks,
    pct: pctOf(totalMarks, totalMax),
    sectionCount: test.sections.length,
    hasCounts,
    countedSections,
    ...(hasCounts ? { questions, attempted, correct } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}),
    ...(attemptRate !== undefined ? { attemptRate } : {}),
    mistakesTotal,
    ...(timePerQuestion !== undefined ? { timePerQuestion } : {}),
  }
}

export function getSectionPct(section: PaperSection): number {
  return pctOf(section.marksObtained, section.maxMarks)
}

export function getSectionAccuracy(section: PaperSection): number | undefined {
  if (!sectionHasCounts(section) || !section.attempted) return undefined
  return clamp01((section.correct ?? 0) / section.attempted)
}

/** Oldest first; ties broken by creation order. */
export function getOrderedTests(tests: Paper[]): Paper[] {
  return [...tests].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
    return a.id.localeCompare(b.id)
  })
}

/** Newest first; ties broken by creation order. */
export function getTestsNewestFirst(tests: Paper[]): Paper[] {
  return getOrderedTests(tests).reverse()
}

export function rollingAverage(values: number[], window = 3): number[] {
  return values.map((_, index) => {
    const start = Math.max(0, index - window + 1)
    const slice = values.slice(start, index + 1)
    return slice.reduce((sum, value) => sum + value, 0) / slice.length
  })
}

export interface TrendSummary {
  latest: Paper
  latestPct: number
  previousAverage?: number
  deltaPts?: number
  previousCount: number
  recentAverage: number
}

/** Latest paper compared with the average of up to three papers before it. */
export function getLatestTrend(tests: Paper[]): TrendSummary | undefined {
  const ordered = getOrderedTests(tests)
  if (ordered.length === 0) return undefined
  const latest = ordered[ordered.length - 1] as Paper
  const latestPct = getTestStats(latest).pct
  const previous = ordered.slice(Math.max(0, ordered.length - 4), -1)
  const previousPcts = previous.map((test) => getTestStats(test).pct)
  const previousAverage =
    previousPcts.length > 0 ? previousPcts.reduce((sum, value) => sum + value, 0) / previousPcts.length : undefined
  const recent = ordered.slice(-3)
  const recentAverage = recent.reduce((sum, test) => sum + getTestStats(test).pct, 0) / recent.length
  return {
    latest,
    latestPct,
    ...(previousAverage !== undefined
      ? { previousAverage, deltaPts: (latestPct - previousAverage) * 100 }
      : {}),
    previousCount: previous.length,
    recentAverage,
  }
}

export interface TestDelta {
  deltaPts?: number
  previousPct?: number
}

/** Each paper's percentage-point change from the average of the previous up-to-three papers. */
export function getDeltasById(tests: Paper[]): Record<string, TestDelta> {
  const ordered = getOrderedTests(tests)
  const result: Record<string, TestDelta> = {}
  ordered.forEach((test, index) => {
    const current = getTestStats(test).pct
    const previous = ordered.slice(Math.max(0, index - 3), index)
    if (previous.length === 0) {
      result[test.id] = {}
      return
    }
    const previousPct = previous.reduce((sum, paper) => sum + getTestStats(paper).pct, 0) / previous.length
    result[test.id] = { previousPct, deltaPts: (current - previousPct) * 100 }
  })
  return result
}

export interface SubjectGroupStat {
  key: string
  subjectId: string
  label: string
  color: string
  marksObtained: number
  maxMarks: number
  pct: number
  sectionCount: number
  testCount: number
  accuracy?: number
}

/**
 * Subject totals across papers. NEET-style Botany and Zoology sections are combined
 * under Biology here, so subject comparisons stay at the CBSE subject level.
 */
export function getSubjectGroupStats(tests: Paper[], subjects: Subject[]): SubjectGroupStat[] {
  interface Accumulator {
    subjectId: string
    label: string
    color: string
    marksObtained: number
    maxMarks: number
    sectionCount: number
    testIds: Set<string>
    attempted: number
    correct: number
  }
  const map = new Map<string, Accumulator>()
  for (const test of tests) {
    for (const section of test.sections) {
      const subject = findSubject(subjects, section.subjectId)
      const existing = map.get(section.subjectId) ?? {
        subjectId: section.subjectId,
        label: subject?.name ?? section.subjectId,
        color: subject?.color ?? '#7AA7FF',
        marksObtained: 0,
        maxMarks: 0,
        sectionCount: 0,
        testIds: new Set<string>(),
        attempted: 0,
        correct: 0,
      }
      existing.marksObtained += section.marksObtained
      existing.maxMarks += section.maxMarks
      existing.sectionCount += 1
      existing.testIds.add(test.id)
      if (sectionHasCounts(section)) {
        existing.attempted += section.attempted ?? 0
        existing.correct += section.correct ?? 0
      }
      map.set(section.subjectId, existing)
    }
  }

  const subjectOrder = new Map(subjects.map((subject, index) => [subject.id, index]))
  return [...map.values()]
    .map((entry) => ({
      key: entry.subjectId,
      subjectId: entry.subjectId,
      label: entry.label,
      color: entry.color,
      marksObtained: entry.marksObtained,
      maxMarks: entry.maxMarks,
      pct: pctOf(entry.marksObtained, entry.maxMarks),
      sectionCount: entry.sectionCount,
      testCount: entry.testIds.size,
      ...(entry.attempted > 0 ? { accuracy: clamp01(entry.correct / entry.attempted) } : {}),
    }))
    .sort((a, b) => {
      const orderA = subjectOrder.get(a.subjectId) ?? 999
      const orderB = subjectOrder.get(b.subjectId) ?? 999
      if (orderA !== orderB) return orderA - orderB
      return a.label.localeCompare(b.label)
    })
}

export function getMistakeTotals(tests: Paper[]): MistakeCounts {
  const totals = emptyMistakes()
  for (const test of tests) {
    for (const section of test.sections) {
      for (const key of MISTAKE_KEYS) {
        totals[key] += section.mistakes?.[key] ?? 0
      }
    }
  }
  return totals
}

export interface ChapterStat {
  chapterId: string
  title: string
  unit: string
  classLevel: ClassLevel
  subjectId: string
  subjectName: string
  subjectColor: string
  marksObtained: number
  maxMarks: number
  pct: number
  checks: number
  lastPct: number
  lastDate: string
  lastTestId: string
  conceptOnWeakResult: boolean
  mistakes: MistakeCounts
}

/** Chapter-level results, weakest first. */
export function getChapterStats(tests: Paper[], chapters: Chapter[], subjects: Subject[]): ChapterStat[] {
  const chapterMap = new Map(chapters.map((chapter) => [chapter.id, chapter]))
  const ordered = getOrderedTests(tests)
  const map = new Map<string, ChapterStat>()

  for (const test of ordered) {
    for (const section of test.sections) {
      for (const result of section.chapterResults) {
        const chapter = chapterMap.get(result.chapterId)
        if (!chapter || result.maxMarks <= 0) continue
        const subject = findSubject(subjects, chapter.subjectId)
        const pct = pctOf(result.marksObtained, result.maxMarks)
        const existing =
          map.get(chapter.id) ??
          ({
            chapterId: chapter.id,
            title: chapter.title,
            unit: chapter.unit,
            classLevel: chapter.classLevel,
            subjectId: chapter.subjectId,
            subjectName: subject?.name ?? chapter.subjectId,
            subjectColor: subject?.color ?? '#7AA7FF',
            marksObtained: 0,
            maxMarks: 0,
            pct: 0,
            checks: 0,
            lastPct: 0,
            lastDate: test.date,
            lastTestId: test.id,
            conceptOnWeakResult: false,
            mistakes: emptyMistakes(),
          } satisfies ChapterStat)
        existing.marksObtained += result.marksObtained
        existing.maxMarks += result.maxMarks
        existing.pct = pctOf(existing.marksObtained, existing.maxMarks)
        existing.checks += 1
        existing.lastPct = pct
        existing.lastDate = test.date
        existing.lastTestId = test.id
        if (result.mistake) {
          existing.mistakes[result.mistake] += 1
          if (result.mistake === 'concept' && pct < 0.6) existing.conceptOnWeakResult = true
        }
        map.set(chapter.id, existing)
      }
    }
  }

  return [...map.values()].sort((a, b) => {
    if (a.pct !== b.pct) return a.pct - b.pct
    if (a.lastDate !== b.lastDate) return a.lastDate < b.lastDate ? 1 : -1
    return a.title.localeCompare(b.title)
  })
}

export interface ScoreSeriesPoint {
  id: string
  title: string
  date: string
  label: string
  pct: number
  rolling: number
}

export function buildScoreSeries(tests: Paper[]): ScoreSeriesPoint[] {
  const ordered = getOrderedTests(tests)
  const pcts = ordered.map((test) => getTestStats(test).pct * 100)
  const rolling = rollingAverage(pcts, 3)
  return ordered.map((test, index) => ({
    id: test.id,
    title: test.title,
    date: test.date,
    label: formatDate(test.date, 'short'),
    pct: Math.round((pcts[index] ?? 0) * 10) / 10,
    rolling: Math.round((rolling[index] ?? 0) * 10) / 10,
  }))
}

export interface AccuracySeriesPoint {
  id: string
  title: string
  date: string
  label: string
  accuracy: number
  attemptRate: number
  correct: number
  attempted: number
  questions: number
}

export function buildAccuracySeries(tests: Paper[]): AccuracySeriesPoint[] {
  const ordered = getOrderedTests(tests)
  const points: AccuracySeriesPoint[] = []
  for (const test of ordered) {
    const stats = getTestStats(test)
    if (
      !stats.hasCounts ||
      stats.accuracy === undefined ||
      stats.attemptRate === undefined ||
      stats.correct === undefined ||
      stats.attempted === undefined ||
      stats.questions === undefined
    ) {
      continue
    }
    points.push({
      id: test.id,
      title: test.title,
      date: test.date,
      label: formatDate(test.date, 'short'),
      accuracy: Math.round(stats.accuracy * 1000) / 10,
      attemptRate: Math.round(stats.attemptRate * 1000) / 10,
      correct: stats.correct,
      attempted: stats.attempted,
      questions: stats.questions,
    })
  }
  return points
}

export interface TimeSeriesPoint {
  id: string
  title: string
  label: string
  date: string
  seconds: number
}

export function buildTimeSeries(tests: Paper[]): TimeSeriesPoint[] {
  const ordered = getOrderedTests(tests)
  const points: TimeSeriesPoint[] = []
  for (const test of ordered) {
    const stats = getTestStats(test)
    if (!stats.timePerQuestion) continue
    points.push({
      id: test.id,
      title: test.title,
      label: formatDate(test.date, 'short'),
      date: test.date,
      seconds: Math.round(stats.timePerQuestion * 60),
    })
  }
  return points
}

export interface SubjectProgressionSeries {
  key: string
  label: string
  color: string
  subjectId: string
}

export interface SubjectProgressionPoint {
  id: string
  label: string
  title: string
  [seriesKey: string]: string | number | null
}

/** One point per paper, with a percentage column for each subject group that appears. */
export function buildSubjectProgression(
  tests: Paper[],
  subjects: Subject[],
): { series: SubjectProgressionSeries[]; data: SubjectProgressionPoint[] } {
  const ordered = getOrderedTests(tests)
  const groups = getSubjectGroupStats(ordered, subjects)
  const series: SubjectProgressionSeries[] = groups.map((group, index) => ({
    key: `s${index}`,
    label: group.label,
    color: group.color,
    subjectId: group.subjectId,
  }))
  const lookup = new Map(groups.map((group, index) => [group.subjectId, `s${index}`]))

  const data: SubjectProgressionPoint[] = ordered.map((test) => {
    const point: SubjectProgressionPoint = {
      id: test.id,
      label: formatDate(test.date, 'short'),
      title: test.title,
    }
    for (const entry of series) point[entry.key] = null
    const totals = new Map<string, { obtained: number; max: number }>()
    for (const section of test.sections) {
      const total = totals.get(section.subjectId) ?? { obtained: 0, max: 0 }
      total.obtained += section.marksObtained
      total.max += section.maxMarks
      totals.set(section.subjectId, total)
    }
    for (const [subjectId, total] of totals) {
      const seriesKey = lookup.get(subjectId)
      if (!seriesKey) continue
      point[seriesKey] = Math.round(pctOf(total.obtained, total.max) * 1000) / 10
    }
    return point
  })

  return { series, data }
}

export interface PerformanceFilters {
  subjectKey?: string
  classLevel?: ClassLevel
  track?: ExamTrack
}

export function filterTests(tests: Paper[], filters: PerformanceFilters): Paper[] {
  return tests.filter((test) => {
    if (filters.classLevel && test.classLevel !== filters.classLevel) return false
    if (filters.track && test.track !== filters.track) return false
    if (filters.subjectKey && !test.sections.some((section) => section.subjectId === filters.subjectKey)) {
      return false
    }
    return true
  })
}

export function getMistakeEntries(totals: MistakeCounts): { key: MistakeKey; count: number }[] {
  return MISTAKE_KEYS.map((key) => ({ key, count: totals[key] }))
}
