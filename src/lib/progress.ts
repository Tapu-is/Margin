import type {
  Chapter,
  ChapterProgress,
  Coverage,
  Paper,
  Retention,
  Subject,
} from '../types'
import { addDays, daysBetween, todayISO } from './dates'
import { getChapterStats, type ChapterStat } from './metrics'

/**
 * Days until the next revision after each successful revision pass.
 * The first revision is scheduled separately (1 day after a re-learn, 3 days after
 * a chapter is completed or rated "needs revision"), then the gap grows each pass.
 */
export const REVISION_INTERVALS = [3, 7, 14, 30, 60] as const
const FIRST_REVISION_OFFSET: Record<'relearn' | 'revise', number> = { relearn: 1, revise: 3 }

export function defaultProgress(chapterId: string): ChapterProgress {
  return {
    chapterId,
    coverage: 'not_started',
    coverageAuto: false,
    retention: 'unrated',
    retentionSource: 'auto',
    revisionCount: 0,
  }
}

/** Fills in fields that older backups or hand-edited JSON may leave out. */
export function normalizeProgress(input: Partial<ChapterProgress> & { chapterId: string }): ChapterProgress {
  const base = defaultProgress(input.chapterId)
  return {
    ...base,
    ...input,
    coverage: input.coverage ?? base.coverage,
    coverageAuto: Boolean(input.coverageAuto),
    retention: input.retention ?? base.retention,
    retentionSource: input.retentionSource ?? base.retentionSource,
    revisionCount: Number.isFinite(input.revisionCount) ? Number(input.revisionCount) : 0,
  }
}

export function normalizeProgressMap(
  input: Record<string, Partial<ChapterProgress> & { chapterId: string }>,
): Record<string, ChapterProgress> {
  const map: Record<string, ChapterProgress> = {}
  for (const [chapterId, progress] of Object.entries(input)) {
    map[chapterId] = normalizeProgress({ ...progress, chapterId })
  }
  return map
}

function offsetForRetention(retention: 'relearn' | 'revise'): number {
  return FIRST_REVISION_OFFSET[retention]
}

export function nextRevisionIntervalDays(revisionCountAfterPass: number): number {
  const index = Math.max(0, Math.min(REVISION_INTERVALS.length - 1, revisionCountAfterPass - 1))
  return REVISION_INTERVALS[index] ?? 60
}

/**
 * Manual coverage change.
 * - Not started resets the chapter's tracking but keeps its note.
 * - Learning clears an automatic revision schedule unless you have set one manually.
 * - Completed schedules a first revision when none exists yet.
 */
export function applyCoverageChange(progress: ChapterProgress, coverage: Coverage, today: string = todayISO()): ChapterProgress {
  const base = normalizeProgress(progress)

  if (coverage === 'not_started') {
    const { lastStudiedAt: _lastStudiedAt, completedAt: _completedAt, lastRevisedAt: _lastRevisedAt, nextRevisionAt: _nextRevisionAt, ...rest } = base
    return {
      ...rest,
      coverage: 'not_started',
      coverageAuto: false,
      retention: 'unrated',
      retentionSource: 'auto',
      revisionCount: 0,
    }
  }

  if (coverage === 'learning') {
    const keepManual = base.retentionSource === 'manual' && base.retention !== 'unrated'
    const retention: Retention = keepManual ? base.retention : 'unrated'
    const { completedAt: _completedAt, ...rest } = base
    return {
      ...rest,
      coverage: 'learning',
      coverageAuto: false,
      lastStudiedAt: today,
      retention,
      retentionSource: keepManual ? 'manual' : 'auto',
      ...(retention === 'solid' || retention === 'unrated' ? { nextRevisionAt: undefined } : {}),
      ...(retention === 'relearn' || retention === 'revise'
        ? { nextRevisionAt: base.nextRevisionAt ?? addDays(today, offsetForRetention(retention)) }
        : {}),
    }
  }

  // Completed
  const completedAt = base.completedAt ?? today
  if (base.retention === 'unrated') {
    return {
      ...base,
      coverage: 'completed',
      coverageAuto: false,
      completedAt,
      lastStudiedAt: today,
      retention: 'revise',
      retentionSource: 'auto',
      nextRevisionAt: addDays(today, 3),
    }
  }
  if (base.retention === 'solid') {
    return {
      ...base,
      coverage: 'completed',
      coverageAuto: false,
      completedAt,
      lastStudiedAt: today,
      nextRevisionAt: undefined,
    }
  }
  return {
    ...base,
    coverage: 'completed',
    coverageAuto: false,
    completedAt,
    lastStudiedAt: today,
    nextRevisionAt: base.nextRevisionAt ?? addDays(today, offsetForRetention(base.retention)),
  }
}

/** Manual override of retention. Marking a chapter at least "learning" if it was not started. */
export function applyManualRetention(
  progress: ChapterProgress,
  retention: Exclude<Retention, 'unrated'>,
  today: string = todayISO(),
): ChapterProgress {
  const base = normalizeProgress(progress)
  const wasStarted = base.coverage !== 'not_started'
  let nextRevisionAt: string | undefined
  if (retention === 'solid') {
    nextRevisionAt = undefined
  } else if (base.retention === retention && base.nextRevisionAt) {
    nextRevisionAt = base.nextRevisionAt
  } else {
    nextRevisionAt = addDays(today, offsetForRetention(retention))
  }
  return {
    ...base,
    coverage: wasStarted ? base.coverage : 'learning',
    coverageAuto: false,
    ...(wasStarted || base.lastStudiedAt ? {} : { lastStudiedAt: today }),
    retention,
    retentionSource: 'manual',
    nextRevisionAt,
  }
}

/** Records a revision pass and schedules the next one. Solid chapters are left alone. */
export function markChapterRevised(progress: ChapterProgress, today: string = todayISO()): ChapterProgress {
  const base = normalizeProgress(progress)
  if (base.retention !== 'relearn' && base.retention !== 'revise') return base
  const revisionCount = base.revisionCount + 1
  return {
    ...base,
    revisionCount,
    lastRevisedAt: today,
    nextRevisionAt: addDays(today, nextRevisionIntervalDays(revisionCount)),
  }
}

/** The retention suggestion from a chapter's paper history. */
export function recommendRetention(
  stat: Pick<ChapterStat, 'pct' | 'lastPct' | 'checks' | 'conceptOnWeakResult'>,
): Exclude<Retention, 'unrated'> {
  if (stat.pct < 0.5 || stat.lastPct < 0.4) return 'relearn'
  if (stat.conceptOnWeakResult && stat.pct < 0.65) return 'relearn'
  if (stat.pct < 0.75 || stat.conceptOnWeakResult) return 'revise'
  if (stat.checks >= 2) return 'solid'
  return 'revise'
}

/**
 * Recomputes all automatic chapter states from the full paper history.
 * Manual retention overrides are never touched. Replacing the whole result means
 * deleting or editing a paper cannot leave stale automatic states behind.
 */
export function applyTestAutoRetention(
  progressMap: Record<string, ChapterProgress>,
  tests: Paper[],
  chapters: Chapter[],
  subjects: Subject[],
  today: string = todayISO(),
): Record<string, ChapterProgress> {
  const stats = getChapterStats(tests, chapters, subjects)
  const byChapter = new Map(stats.map((stat) => [stat.chapterId, stat]))
  const result: Record<string, ChapterProgress> = {}

  for (const chapter of chapters) {
    const base = normalizeProgress(progressMap[chapter.id] ?? defaultProgress(chapter.id))
    if (base.retentionSource === 'manual') {
      result[chapter.id] = base
      continue
    }

    const stat = byChapter.get(chapter.id)
    if (stat) {
      const retention = recommendRetention(stat)
      const coverage = base.coverage === 'not_started' ? 'learning' : base.coverage
      const coverageAuto = base.coverage === 'not_started' ? true : base.coverageAuto
      let nextRevisionAt: string | undefined
      if (retention === 'solid') {
        nextRevisionAt = undefined
      } else if (base.retention === retention && base.nextRevisionAt) {
        nextRevisionAt = base.nextRevisionAt
      } else {
        nextRevisionAt = addDays(today, offsetForRetention(retention))
      }
      result[chapter.id] = {
        ...base,
        coverage,
        coverageAuto,
        retention,
        retentionSource: 'auto',
        nextRevisionAt,
      }
      continue
    }

    // No paper results for this chapter.
    if (base.coverageAuto && base.coverage === 'learning') {
      result[chapter.id] = {
        ...base,
        coverage: 'not_started',
        coverageAuto: false,
        retention: 'unrated',
        retentionSource: 'auto',
        nextRevisionAt: undefined,
      }
      continue
    }

    if (base.coverage === 'completed') {
      result[chapter.id] = {
        ...base,
        retention: 'revise',
        retentionSource: 'auto',
        nextRevisionAt: base.nextRevisionAt ?? addDays(today, 3),
      }
      continue
    }

    result[chapter.id] = {
      ...base,
      coverage: base.coverage,
      retention: 'unrated',
      retentionSource: 'auto',
      nextRevisionAt: undefined,
    }
  }

  return result
}

/** Switches one chapter back to automatic retention and recomputes it. */
export function resetChapterToAuto(
  progressMap: Record<string, ChapterProgress>,
  chapterId: string,
  tests: Paper[],
  chapters: Chapter[],
  subjects: Subject[],
  today: string = todayISO(),
): Record<string, ChapterProgress> {
  const existing = normalizeProgress(progressMap[chapterId] ?? defaultProgress(chapterId))
  const withAuto = { ...progressMap, [chapterId]: { ...existing, retentionSource: 'auto' as const } }
  return applyTestAutoRetention(withAuto, tests, chapters, subjects, today)
}

export function isRevisionTracked(progress: ChapterProgress): boolean {
  return progress.retention === 'relearn' || progress.retention === 'revise'
}

export type QueueBucket = 'overdue' | 'today' | 'soon' | 'later'

export interface RevisionQueueItem {
  chapter: Chapter
  progress: ChapterProgress
  dueISO: string
  bucket: QueueBucket
  days: number
}

export interface RevisionQueue {
  overdue: RevisionQueueItem[]
  today: RevisionQueueItem[]
  soon: RevisionQueueItem[]
  later: RevisionQueueItem[]
  items: RevisionQueueItem[]
}

/**
 * Chapters you have flagged for re-learning or revision, grouped by due date.
 * A tracked chapter without a date is treated as due today.
 */
export function getRevisionQueue(
  progressMap: Record<string, ChapterProgress>,
  chapters: Chapter[],
  today: string = todayISO(),
): RevisionQueue {
  const items: RevisionQueueItem[] = []
  for (const chapter of chapters) {
    const progress = progressMap[chapter.id]
    if (!progress || !isRevisionTracked(progress)) continue
    const dueISO = progress.nextRevisionAt ?? today
    const days = daysBetween(today, dueISO)
    const bucket: QueueBucket = days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 7 ? 'soon' : 'later'
    items.push({ chapter, progress, dueISO, bucket, days })
  }
  items.sort((a, b) => {
    if (a.dueISO !== b.dueISO) return a.dueISO < b.dueISO ? -1 : 1
    if (a.chapter.classLevel !== b.chapter.classLevel) return a.chapter.classLevel - b.chapter.classLevel
    return a.chapter.title.localeCompare(b.chapter.title)
  })
  return {
    overdue: items.filter((item) => item.bucket === 'overdue'),
    today: items.filter((item) => item.bucket === 'today'),
    soon: items.filter((item) => item.bucket === 'soon'),
    later: items.filter((item) => item.bucket === 'later'),
    items,
  }
}
