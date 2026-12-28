import { describe, expect, it } from 'vitest'
import { FIXED_SUBJECTS } from '../data/curriculum'
import { makePaper, makeSection } from '../test/fixtures'
import type { Chapter } from '../types'
import {
  buildAccuracySeries,
  buildScoreSeries,
  buildSubjectProgression,
  buildTimeSeries,
  filterTests,
  getChapterStats,
  getDeltasById,
  getLatestTrend,
  getMistakeTotals,
  getOrderedTests,
  getSubjectGroupStats,
  getTestStats,
  rollingAverage,
} from './metrics'

const chapters: Chapter[] = [
  { id: 'phy-11-01', classLevel: 11, subjectId: 'physics', unit: 'Units', title: 'Units and Measurements', order: 1, exams: ['cbse'] },
  { id: 'chem-11-06', classLevel: 11, subjectId: 'chemistry', unit: 'Equilibrium', title: 'Equilibrium', order: 6, exams: ['cbse'] },
  { id: 'bio-11-08', classLevel: 11, subjectId: 'biology', unit: 'Cell', title: 'Cell: The Unit of Life', order: 8, exams: ['cbse'] },
]

describe('getTestStats', () => {
  it('adds section marks and question counts into paper totals', () => {
    const paper = makePaper({
      id: 'p1',
      date: '2026-03-01',
      durationMin: 180,
      sections: [
        makeSection({ id: 'a', subjectId: 'physics', maxMarks: 100, marksObtained: 60, totalQuestions: 25, attempted: 20, correct: 15 }),
        makeSection({ id: 'b', subjectId: 'chemistry', maxMarks: 100, marksObtained: 70, totalQuestions: 25, attempted: 24, correct: 18 }),
      ],
    })
    const stats = getTestStats(paper)
    expect(stats.totalMax).toBe(200)
    expect(stats.totalMarks).toBe(130)
    expect(stats.pct).toBeCloseTo(0.65)
    expect(stats.questions).toBe(50)
    expect(stats.attempted).toBe(44)
    expect(stats.correct).toBe(33)
    expect(stats.accuracy).toBeCloseTo(33 / 44)
    expect(stats.attemptRate).toBeCloseTo(44 / 50)
    expect(stats.timePerQuestion).toBeCloseTo(180 / 44)
    expect(stats.hasCounts).toBe(true)
    expect(stats.countedSections).toBe(2)
  })

  it('leaves accuracy and timing undefined when counts or duration are missing', () => {
    const paper = makePaper({
      id: 'p2',
      date: '2026-03-02',
      sections: [
        makeSection({ id: 'a', subjectId: 'physics', maxMarks: 30, marksObtained: 21 }),
        makeSection({
          id: 'b',
          subjectId: 'chemistry',
          maxMarks: 30,
          marksObtained: 18,
          totalQuestions: 10,
          attempted: 0,
          correct: 0,
        }),
      ],
    })
    const stats = getTestStats(paper)
    expect(stats.pct).toBeCloseTo(39 / 60)
    expect(stats.hasCounts).toBe(true)
    expect(stats.accuracy).toBeUndefined()
    expect(stats.attemptRate).toBe(0)
    expect(stats.timePerQuestion).toBeUndefined()
  })

  it('ignores partially filled question counts', () => {
    const paper = makePaper({
      id: 'p3',
      date: '2026-03-03',
      sections: [makeSection({ id: 'a', subjectId: 'physics', maxMarks: 30, marksObtained: 10, totalQuestions: 10, attempted: 8 })],
    })
    const stats = getTestStats(paper)
    expect(stats.hasCounts).toBe(false)
    expect(stats.accuracy).toBeUndefined()
    expect(stats.attemptRate).toBeUndefined()
  })
})

describe('ordering and trends', () => {
  const papers = [
    makePaper({ id: 'd', date: '2026-03-20', sections: [makeSection({ subjectId: 'physics', maxMarks: 100, marksObtained: 45 })], createdAt: '2026-03-20T10:00:00.000Z' }),
    makePaper({ id: 'b', date: '2026-03-02', sections: [makeSection({ subjectId: 'physics', maxMarks: 100, marksObtained: 70 })], createdAt: '2026-03-02T10:00:00.000Z' }),
    makePaper({ id: 'a', date: '2026-03-02', sections: [makeSection({ subjectId: 'physics', maxMarks: 100, marksObtained: 60 })], createdAt: '2026-03-02T09:00:00.000Z' }),
    makePaper({ id: 'c', date: '2026-03-10', sections: [makeSection({ subjectId: 'physics', maxMarks: 100, marksObtained: 70 })], createdAt: '2026-03-10T10:00:00.000Z' }),
  ]

  it('orders by date, then creation time, then id', () => {
    expect(getOrderedTests(papers).map((paper) => paper.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(getOrderedTests(papers)).not.toBe(papers)
  })

  it('computes a growing-window rolling average', () => {
    expect(rollingAverage([60, 70, 80, 50], 3)).toEqual([60, 65, 70, 200 / 3])
  })

  it('compares the latest paper with the up-to-three before it', () => {
    const trend = getLatestTrend(papers)
    expect(trend?.latest.id).toBe('d')
    expect(trend?.latestPct).toBeCloseTo(0.45)
    expect(trend?.previousAverage).toBeCloseTo(2 / 3)
    expect(trend?.deltaPts).toBeCloseTo(-21.666_666, 4)
    expect(trend?.previousCount).toBe(3)

    const single = getLatestTrend([papers[1] as (typeof papers)[number]])
    expect(single?.deltaPts).toBeUndefined()
    expect(single?.previousCount).toBe(0)
  })

  it('computes per-paper deltas against prior papers', () => {
    const deltas = getDeltasById(papers)
    expect(deltas.a).toEqual({})
    expect(deltas.b?.deltaPts).toBeCloseTo(10)
    expect(deltas.c?.deltaPts).toBeCloseTo(5)
    expect(deltas.d?.deltaPts).toBeCloseTo(-21.666_666, 4)
  })

  it('builds score series with percentages and rolling averages', () => {
    const series = buildScoreSeries(papers)
    expect(series.map((point) => point.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(series[2]).toMatchObject({ pct: 70, rolling: 66.7 })
    expect(series[3]?.rolling).toBeCloseTo(61.7, 1)
  })
})

describe('subject and chapter aggregation', () => {
  const papers = [
    makePaper({
      id: 'm1',
      date: '2026-03-01',
      sections: [
        makeSection({ id: 'p', subjectId: 'physics', maxMarks: 100, marksObtained: 50, totalQuestions: 25, attempted: 20, correct: 12 }),
        makeSection({ id: 'b1', subjectId: 'biology', part: 'Botany', maxMarks: 100, marksObtained: 80, totalQuestions: 25, attempted: 24, correct: 20 }),
        makeSection({ id: 'b2', subjectId: 'biology', part: 'Zoology', maxMarks: 100, marksObtained: 60, totalQuestions: 25, attempted: 20, correct: 15 }),
      ],
    }),
    makePaper({
      id: 'm2',
      date: '2026-03-08',
      sections: [
        makeSection({ id: 'p2', subjectId: 'physics', maxMarks: 100, marksObtained: 70, totalQuestions: 25, attempted: 25, correct: 19 }),
        makeSection({ id: 'b3', subjectId: 'biology', maxMarks: 100, marksObtained: 90 }),
      ],
    }),
  ]

  it('combines Botany and Zoology under one Biology total', () => {
    const stats = getSubjectGroupStats(papers, FIXED_SUBJECTS)
    expect(stats.map((stat) => stat.subjectId)).toEqual(['physics', 'biology'])
    const biology = stats.find((stat) => stat.subjectId === 'biology')
    expect(biology).toMatchObject({ marksObtained: 230, maxMarks: 300, testCount: 2, sectionCount: 3 })
    expect(biology?.pct).toBeCloseTo(230 / 300)
    expect(biology?.accuracy).toBeCloseTo(35 / 44)
    const physics = stats.find((stat) => stat.subjectId === 'physics')
    expect(physics?.pct).toBeCloseTo(0.6)
    expect(physics?.accuracy).toBeCloseTo(31 / 45)
  })

  it('filters papers by subject, class and track without changing the source', () => {
    expect(filterTests(papers, { subjectKey: 'biology' }).map((paper) => paper.id)).toEqual(['m1', 'm2'])
    expect(filterTests(papers, { subjectKey: 'mathematics' })).toEqual([])
    expect(filterTests(papers, { classLevel: 12 })).toHaveLength(2)
    expect(filterTests(papers, { classLevel: 11 })).toEqual([])
    expect(filterTests(papers, { track: 'NEET' })).toEqual([])
    expect(filterTests(papers, { classLevel: 12, subjectKey: 'physics', track: 'School / CBSE' })).toHaveLength(2)
  })

  it('pools chapter results across papers and flags weak concept errors', () => {
    const chapterPapers = [
      makePaper({
        id: 'c1',
        date: '2026-03-01',
        sections: [
          makeSection({
            id: 's1',
            subjectId: 'chemistry',
            maxMarks: 30,
            marksObtained: 18,
            chapterResults: [
              { id: 'r1', chapterId: 'chem-11-06', marksObtained: 5, maxMarks: 10, mistake: 'concept' },
              { id: 'r2', chapterId: 'phy-11-01', marksObtained: 5, maxMarks: 10, mistake: 'silly' },
              { id: 'r3', chapterId: 'missing-chapter', marksObtained: 5, maxMarks: 10 },
            ],
          }),
        ],
      }),
      makePaper({
        id: 'c2',
        date: '2026-03-09',
        sections: [
          makeSection({
            id: 's2',
            subjectId: 'chemistry',
            maxMarks: 30,
            marksObtained: 16,
            chapterResults: [{ id: 'r4', chapterId: 'chem-11-06', marksObtained: 4, maxMarks: 10, mistake: 'silly' }],
          }),
        ],
      }),
    ]
    const stats = getChapterStats(chapterPapers, chapters, FIXED_SUBJECTS)
    expect(stats.map((stat) => stat.chapterId)).toEqual(['chem-11-06', 'phy-11-01'])
    const equilibrium = stats[0]
    expect(equilibrium).toMatchObject({ marksObtained: 9, maxMarks: 20, checks: 2, lastPct: 0.4, conceptOnWeakResult: true })
    expect(equilibrium?.mistakes).toMatchObject({ concept: 1, silly: 1 })
    expect(equilibrium?.pct).toBeCloseTo(0.45)
    const units = stats[1]
    expect(units?.conceptOnWeakResult).toBe(false)
    expect(units?.pct).toBeCloseTo(0.5)
    expect(units?.lastDate).toBe('2026-03-01')
  })
})

describe('chart series and mistake totals', () => {
  const papers = [
    makePaper({
      id: 'a',
      date: '2026-03-01',
      durationMin: 60,
      sections: [
        makeSection({ subjectId: 'physics', maxMarks: 50, marksObtained: 30, totalQuestions: 10, attempted: 8, correct: 6, mistakes: { concept: 2, silly: 1 } }),
      ],
    }),
    makePaper({
      id: 'b',
      date: '2026-03-05',
      sections: [makeSection({ subjectId: 'physics', maxMarks: 50, marksObtained: 40, mistakes: { silly: 2, time: 1 } })],
    }),
    makePaper({
      id: 'c',
      date: '2026-03-09',
      durationMin: 30,
      sections: [
        makeSection({ subjectId: 'chemistry', maxMarks: 60, marksObtained: 30, totalQuestions: 15, attempted: 10, correct: 5 }),
      ],
    }),
  ]

  it('builds the accuracy series only from papers with all counts', () => {
    const series = buildAccuracySeries(papers)
    expect(series.map((point) => point.id)).toEqual(['a', 'c'])
    expect(series[0]).toMatchObject({ accuracy: 75, attemptRate: 80, correct: 6, attempted: 8, questions: 10 })
    expect(series[1]).toMatchObject({ accuracy: 50, attemptRate: 66.7 })
  })

  it('builds the time series from papers with duration, counts and attempts', () => {
    const series = buildTimeSeries(papers)
    expect(series).toEqual([
      expect.objectContaining({ id: 'a', seconds: 450 }),
      expect.objectContaining({ id: 'c', seconds: 180 }),
    ])
  })

  it('builds subject progression with null gaps for missing subjects', () => {
    const { series, data } = buildSubjectProgression(papers, FIXED_SUBJECTS)
    expect(series.map((entry) => entry.subjectId)).toEqual(['physics', 'chemistry'])
    const physicsKey = series[0]?.key
    const chemistryKey = series[1]?.key
    expect(data).toHaveLength(3)
    expect(data[0]?.[physicsKey as string]).toBe(60)
    expect(data[0]?.[chemistryKey as string]).toBeNull()
    expect(data[1]?.[physicsKey as string]).toBe(80)
    expect(data[2]?.[chemistryKey as string]).toBe(50)
  })

  it('sums mistakes by cause', () => {
    expect(getMistakeTotals(papers)).toEqual({ concept: 2, silly: 3, calculation: 0, guess: 0, time: 1 })
    expect(getMistakeTotals([])).toEqual({ concept: 0, silly: 0, calculation: 0, guess: 0, time: 0 })
  })
})
