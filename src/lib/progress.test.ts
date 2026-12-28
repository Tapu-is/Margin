import { describe, expect, it } from 'vitest'
import { FIXED_SUBJECTS } from '../data/curriculum'
import { makePaper, makeSection } from '../test/fixtures'
import type { Chapter, ChapterProgress, Paper } from '../types'
import {
  REVISION_INTERVALS,
  applyCoverageChange,
  applyManualRetention,
  applyTestAutoRetention,
  defaultProgress,
  getRevisionQueue,
  markChapterRevised,
  nextRevisionIntervalDays,
  normalizeProgress,
  recommendRetention,
  resetChapterToAuto,
} from './progress'

const chapters: Chapter[] = [
  { id: 'phy-11-01', classLevel: 11, subjectId: 'physics', unit: 'Units', title: 'Units and Measurements', order: 1, exams: ['cbse'] },
  { id: 'chem-11-06', classLevel: 11, subjectId: 'chemistry', unit: 'Equilibrium', title: 'Equilibrium', order: 6, exams: ['cbse'] },
  { id: 'bio-11-08', classLevel: 11, subjectId: 'biology', unit: 'Cell', title: 'Cell: The Unit of Life', order: 8, exams: ['cbse'] },
]

function chapterPaper(
  id: string,
  date: string,
  results: Array<{ chapterId: string; marksObtained: number; maxMarks: number; mistake?: 'concept' | 'silly' }>,
): Paper {
  return makePaper({
    id,
    date,
    sections: [
      makeSection({
        id: `${id}-s`,
        subjectId: 'chemistry',
        maxMarks: 30,
        marksObtained: 20,
        chapterResults: results.map((result, index) => ({ id: `${id}-r${index}`, ...result })),
      }),
    ],
  })
}

describe('progress defaults and normalisation', () => {
  it('starts every chapter unrated and not started', () => {
    expect(defaultProgress('x')).toEqual({
      chapterId: 'x',
      coverage: 'not_started',
      coverageAuto: false,
      retention: 'unrated',
      retentionSource: 'auto',
      revisionCount: 0,
    })
  })

  it('fills missing fields on older or hand-edited entries', () => {
    const normalized = normalizeProgress({
      chapterId: 'x',
      coverage: 'completed',
      retentionSource: 'manual',
      retention: 'solid',
    })
    expect(normalized.coverageAuto).toBe(false)
    expect(normalized.revisionCount).toBe(0)
    expect(normalized.retentionSource).toBe('manual')
  })
})

describe('coverage changes', () => {
  const today = '2026-03-10'

  it('marking learning records the study date and clears an automatic schedule', () => {
    const next = applyCoverageChange(defaultProgress('x'), 'learning', today)
    expect(next).toMatchObject({
      coverage: 'learning',
      coverageAuto: false,
      retention: 'unrated',
      retentionSource: 'auto',
      lastStudiedAt: today,
    })
    expect(next.nextRevisionAt).toBeUndefined()
  })

  it('marking completed schedules a first revision three days later', () => {
    const next = applyCoverageChange(defaultProgress('x'), 'completed', today)
    expect(next).toMatchObject({
      coverage: 'completed',
      completedAt: today,
      retention: 'revise',
      retentionSource: 'auto',
      nextRevisionAt: '2026-03-13',
    })
  })

  it('learning keeps a manual retention rating when there is one', () => {
    const manual = applyManualRetention(defaultProgress('x'), 'relearn', today)
    expect(manual).toMatchObject({ coverage: 'learning', nextRevisionAt: '2026-03-11', retentionSource: 'manual' })
    const relapsed = applyCoverageChange(manual, 'learning', '2026-03-12')
    expect(relapsed.retention).toBe('relearn')
    expect(relapsed.retentionSource).toBe('manual')
    expect(relapsed.nextRevisionAt).toBe('2026-03-11')
  })

  it('completed keeps a manual solid rating and clears its due date', () => {
    const solid = applyManualRetention(defaultProgress('x'), 'solid', today)
    const completed = applyCoverageChange(solid, 'completed', today)
    expect(completed.retention).toBe('solid')
    expect(completed.retentionSource).toBe('manual')
    expect(completed.nextRevisionAt).toBeUndefined()
  })

  it('reset to not started clears tracking but keeps the note', () => {
    const withNote: ChapterProgress = {
      ...applyCoverageChange(defaultProgress('x'), 'completed', today),
      revisionCount: 3,
      note: 'Revise examples 4 and 5',
    }
    const reset = applyCoverageChange(withNote, 'not_started', '2026-04-01')
    expect(reset).toMatchObject({
      chapterId: 'x',
      coverage: 'not_started',
      coverageAuto: false,
      retention: 'unrated',
      retentionSource: 'auto',
      revisionCount: 0,
      note: 'Revise examples 4 and 5',
    })
    expect(reset.completedAt).toBeUndefined()
    expect(reset.nextRevisionAt).toBeUndefined()
    expect(reset.lastStudiedAt).toBeUndefined()
  })
})

describe('manual retention and revision passes', () => {
  const today = '2026-03-10'

  it('a manual rating moves a fresh chapter to learning and sets the first date', () => {
    const relearn = applyManualRetention(defaultProgress('x'), 'relearn', today)
    expect(relearn).toMatchObject({
      coverage: 'learning',
      coverageAuto: false,
      retention: 'relearn',
      retentionSource: 'manual',
      nextRevisionAt: '2026-03-11',
      lastStudiedAt: today,
    })
    const revise = applyManualRetention(defaultProgress('x'), 'revise', today)
    expect(revise.nextRevisionAt).toBe('2026-03-13')
    const solid = applyManualRetention(defaultProgress('x'), 'solid', today)
    expect(solid.nextRevisionAt).toBeUndefined()
  })

  it('re-rating to solid clears a scheduled date; returning to relearn re-schedules', () => {
    const revise = applyManualRetention(defaultProgress('x'), 'revise', today)
    const solid = applyManualRetention(revise, 'solid', '2026-03-12')
    expect(solid.nextRevisionAt).toBeUndefined()
    expect(solid.retentionSource).toBe('manual')
    const relearn = applyManualRetention(solid, 'relearn', '2026-03-15')
    expect(relearn.nextRevisionAt).toBe('2026-03-16')
  })

  it('uses the 3, 7, 14, 30, 60 day growing schedule after each pass', () => {
    expect([...REVISION_INTERVALS]).toEqual([3, 7, 14, 30, 60])
    expect(nextRevisionIntervalDays(1)).toBe(3)
    expect(nextRevisionIntervalDays(2)).toBe(7)
    expect(nextRevisionIntervalDays(3)).toBe(14)
    expect(nextRevisionIntervalDays(4)).toBe(30)
    expect(nextRevisionIntervalDays(5)).toBe(60)
    expect(nextRevisionIntervalDays(9)).toBe(60)
    expect(nextRevisionIntervalDays(0)).toBe(3)

    const start = applyCoverageChange(defaultProgress('x'), 'completed', today)
    const pass1 = markChapterRevised(start, '2026-03-13')
    expect(pass1).toMatchObject({ revisionCount: 1, lastRevisedAt: '2026-03-13', nextRevisionAt: '2026-03-16' })
    const pass2 = markChapterRevised(pass1, '2026-03-16')
    expect(pass2.nextRevisionAt).toBe('2026-03-23')
    const pass3 = markChapterRevised(pass2, '2026-03-23')
    expect(pass3.nextRevisionAt).toBe('2026-04-06')
    const pass4 = markChapterRevised(pass3, '2026-04-06')
    expect(pass4.nextRevisionAt).toBe('2026-05-06')
    const pass5 = markChapterRevised(pass4, '2026-05-06')
    expect(pass5.nextRevisionAt).toBe('2026-07-05')
    const pass6 = markChapterRevised(pass5, '2026-07-05')
    expect(pass6.nextRevisionAt).toBe('2026-09-03')
  })

  it('leaves solid and unrated chapters unchanged on a revision pass', () => {
    const solid = applyManualRetention(defaultProgress('x'), 'solid', today)
    expect(markChapterRevised(solid, today)).toEqual(solid)
    const fresh = defaultProgress('x')
    expect(markChapterRevised(fresh, today)).toEqual(fresh)
  })
})

describe('recommendRetention thresholds', () => {
  const base = { pct: 0.8, lastPct: 0.8, checks: 1, conceptOnWeakResult: false }

  it('flags re-learn below 50% or below 40% on the latest check', () => {
    expect(recommendRetention({ ...base, pct: 0.49, lastPct: 0.49 })).toBe('relearn')
    expect(recommendRetention({ ...base, pct: 0.6, lastPct: 0.39 })).toBe('relearn')
  })

  it('flags re-learn for a concept error under 65%', () => {
    expect(recommendRetention({ ...base, pct: 0.64, lastPct: 0.64, conceptOnWeakResult: true })).toBe('relearn')
  })

  it('flags revision below 75%, or for any concept error', () => {
    expect(recommendRetention({ ...base, pct: 0.5, lastPct: 0.5, checks: 2 })).toBe('revise')
    expect(recommendRetention({ ...base, pct: 0.74, lastPct: 0.74, checks: 3 })).toBe('revise')
    expect(recommendRetention({ ...base, pct: 0.8, lastPct: 0.8, checks: 2, conceptOnWeakResult: true })).toBe('revise')
  })

  it('only marks solid at 75% or above with at least two checks', () => {
    expect(recommendRetention({ ...base, pct: 0.75, lastPct: 0.75, checks: 1 })).toBe('revise')
    expect(recommendRetention({ ...base, pct: 0.75, lastPct: 0.75, checks: 2 })).toBe('solid')
    expect(recommendRetention({ ...base, pct: 0.9, lastPct: 0.9, checks: 4 })).toBe('solid')
  })
})

describe('applyTestAutoRetention', () => {
  const today = '2026-03-10'

  it('moves a weak chapter to learning and re-learn, and schedules tomorrow', () => {
    const paper = chapterPaper('t1', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 3, maxMarks: 10 }])
    const next = applyTestAutoRetention({}, [paper], chapters, FIXED_SUBJECTS, today)
    expect(next['chem-11-06']).toMatchObject({
      coverage: 'learning',
      coverageAuto: true,
      retention: 'relearn',
      retentionSource: 'auto',
      nextRevisionAt: '2026-03-11',
    })
    expect(next['phy-11-01']).toMatchObject({ coverage: 'not_started', retention: 'unrated' })
  })

  it('never overwrites a manual rating', () => {
    const paper = chapterPaper('t1', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 2, maxMarks: 10 }])
    const manual = {
      'chem-11-06': applyManualRetention(
        applyCoverageChange(defaultProgress('chem-11-06'), 'completed', '2026-03-01'),
        'solid',
        '2026-03-01',
      ),
    }
    const next = applyTestAutoRetention(manual, [paper], chapters, FIXED_SUBJECTS, today)
    expect(next['chem-11-06']).toEqual(manual['chem-11-06'])
  })

  it('reverts automatic coverage and rating when the paper is removed', () => {
    const paper = chapterPaper('t1', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 3, maxMarks: 10 }])
    const withPaper = applyTestAutoRetention({}, [paper], chapters, FIXED_SUBJECTS, today)
    const withoutPaper = applyTestAutoRetention(withPaper, [], chapters, FIXED_SUBJECTS, '2026-03-11')
    expect(withoutPaper['chem-11-06']).toMatchObject({
      coverage: 'not_started',
      coverageAuto: false,
      retention: 'unrated',
      retentionSource: 'auto',
      nextRevisionAt: undefined,
    })
  })

  it('keeps manual coverage changes when a chapter has no paper results', () => {
    const completed = applyCoverageChange(defaultProgress('phy-11-01'), 'completed', '2026-03-01')
    const next = applyTestAutoRetention({ 'phy-11-01': completed }, [], chapters, FIXED_SUBJECTS, today)
    expect(next['phy-11-01']).toMatchObject({
      coverage: 'completed',
      completedAt: '2026-03-01',
      retention: 'revise',
      nextRevisionAt: '2026-03-04',
    })
  })

  it('marks two strong checks as solid and clears the due date', () => {
    const p1 = chapterPaper('t1', '2026-03-01', [{ chapterId: 'chem-11-06', marksObtained: 8, maxMarks: 10 }])
    const p2 = chapterPaper('t2', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 9, maxMarks: 10 }])
    const next = applyTestAutoRetention({}, [p1, p2], chapters, FIXED_SUBJECTS, today)
    expect(next['chem-11-06']).toMatchObject({
      retention: 'solid',
      retentionSource: 'auto',
      coverage: 'learning',
      coverageAuto: true,
    })
    expect(next['chem-11-06']?.nextRevisionAt).toBeUndefined()
  })

  it('keeps needs-revision for one good check, with a date three days out', () => {
    const p1 = chapterPaper('t1', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 8, maxMarks: 10 }])
    const next = applyTestAutoRetention({}, [p1], chapters, FIXED_SUBJECTS, today)
    expect(next['chem-11-06']).toMatchObject({ retention: 'revise', nextRevisionAt: '2026-03-13' })
  })

  it('flags a chapter with a concept error on a weak result for re-learning', () => {
    const p1 = chapterPaper('t1', '2026-03-09', [
      { chapterId: 'chem-11-06', marksObtained: 5.5, maxMarks: 10, mistake: 'concept' },
    ])
    const next = applyTestAutoRetention({}, [p1], chapters, FIXED_SUBJECTS, today)
    expect(next['chem-11-06']?.retention).toBe('relearn')
    expect(next['chem-11-06']?.nextRevisionAt).toBe('2026-03-11')
  })

  it('flags re-learn when the latest check drops below 40% despite a good earlier score', () => {
    const p1 = chapterPaper('t1', '2026-03-01', [{ chapterId: 'chem-11-06', marksObtained: 9, maxMarks: 10 }])
    const p2 = chapterPaper('t2', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 3, maxMarks: 10 }])
    const next = applyTestAutoRetention({}, [p1, p2], chapters, FIXED_SUBJECTS, today)
    expect(next['chem-11-06']?.retention).toBe('relearn')
  })
})

describe('resetChapterToAuto', () => {
  const today = '2026-03-10'

  it('recomputes the automatic rating for a manual override', () => {
    const p1 = chapterPaper('t1', '2026-03-01', [{ chapterId: 'chem-11-06', marksObtained: 8, maxMarks: 10 }])
    const p2 = chapterPaper('t2', '2026-03-09', [{ chapterId: 'chem-11-06', marksObtained: 9, maxMarks: 10 }])
    const manual = {
      'chem-11-06': applyManualRetention(
        applyCoverageChange(defaultProgress('chem-11-06'), 'completed', '2026-03-01'),
        'relearn',
        '2026-03-01',
      ),
    }
    const reset = resetChapterToAuto(manual, 'chem-11-06', [p1, p2], chapters, FIXED_SUBJECTS, today)
    expect(reset['chem-11-06']).toMatchObject({
      coverage: 'completed',
      retention: 'solid',
      retentionSource: 'auto',
    })
    expect(reset['chem-11-06']?.nextRevisionAt).toBeUndefined()
  })

  it('returns to unrated when no paper result exists', () => {
    const manual = { 'bio-11-08': applyManualRetention(defaultProgress('bio-11-08'), 'relearn', today) }
    const reset = resetChapterToAuto(manual, 'bio-11-08', [], chapters, FIXED_SUBJECTS, today)
    expect(reset['bio-11-08']).toMatchObject({ retention: 'unrated', retentionSource: 'auto' })
    expect(reset['bio-11-08']?.nextRevisionAt).toBeUndefined()
  })
})

describe('getRevisionQueue', () => {
  it('groups tracked chapters into overdue, today, soon and later', () => {
    const today = '2026-03-10'
    const progress: Record<string, ChapterProgress> = {
      'phy-11-01': { ...defaultProgress('phy-11-01'), retention: 'revise', nextRevisionAt: '2026-03-08' },
      'chem-11-06': { ...defaultProgress('chem-11-06'), retention: 'relearn', nextRevisionAt: today },
      'bio-11-08': { ...defaultProgress('bio-11-08'), retention: 'revise' },
      extra1: { ...defaultProgress('extra1'), retention: 'revise', nextRevisionAt: '2026-03-15' },
      extra2: { ...defaultProgress('extra2'), retention: 'relearn', nextRevisionAt: '2026-03-25' },
      extra3: { ...defaultProgress('extra3'), retention: 'solid', nextRevisionAt: '2026-03-01' },
      extra4: { ...defaultProgress('extra4'), retention: 'unrated' },
    }
    const queue = getRevisionQueue(
      progress,
      [
        ...chapters,
        { id: 'extra1', classLevel: 12, subjectId: 'physics', unit: 'U', title: 'Soon chapter', order: 1, exams: ['cbse'] },
        { id: 'extra2', classLevel: 12, subjectId: 'physics', unit: 'U', title: 'Later chapter', order: 2, exams: ['cbse'] },
        { id: 'extra3', classLevel: 12, subjectId: 'physics', unit: 'U', title: 'Solid chapter', order: 3, exams: ['cbse'] },
        { id: 'extra4', classLevel: 12, subjectId: 'physics', unit: 'U', title: 'Unrated chapter', order: 4, exams: ['cbse'] },
      ],
      today,
    )
    expect(queue.overdue.map((item) => item.chapter.id)).toEqual(['phy-11-01'])
    expect(queue.today.map((item) => item.chapter.id).sort()).toEqual(['bio-11-08', 'chem-11-06'])
    expect(queue.soon.map((item) => item.chapter.id)).toEqual(['extra1'])
    expect(queue.later.map((item) => item.chapter.id)).toEqual(['extra2'])
    expect(queue.items).toHaveLength(5)
    expect(queue.items[0]).toMatchObject({ chapter: { id: 'phy-11-01' }, bucket: 'overdue', days: -2 })
    const chem = queue.items.find((item) => item.chapter.id === 'chem-11-06')
    expect(chem).toMatchObject({ bucket: 'today', days: 0 })
    const bio = queue.items.find((item) => item.chapter.id === 'bio-11-08')
    expect(bio?.dueISO).toBe(today)
  })
})
