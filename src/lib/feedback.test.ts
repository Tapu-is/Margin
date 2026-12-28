import { describe, expect, it } from 'vitest'
import { FIXED_SUBJECTS, SEED_CHAPTERS } from '../data/curriculum'
import { buildSampleData } from '../data/sample'
import { makePaper, makeSection } from '../test/fixtures'
import { DEFAULT_PROFILE, type Profile } from '../types'
import { generateFeedback, getProgressSnapshot } from './feedback'

const TODAY = '2026-03-15'

function profile(overrides: Partial<Profile> = {}): Profile {
  return { ...DEFAULT_PROFILE, onboarded: true, ...overrides }
}

function physicsPaper(id: string, date: string, marksObtained: number, maxMarks = 100) {
  return makePaper({
    id,
    date,
    sections: [
      makeSection({
        id: `${id}-s`,
        subjectId: 'physics',
        maxMarks,
        marksObtained,
        totalQuestions: 20,
        attempted: 18,
        correct: 15,
      }),
    ],
  })
}

describe('generateFeedback without papers', () => {
  it('starts honestly with a data lead and three setup actions', () => {
    const report = generateFeedback({
      tests: [],
      profile: profile(),
      chapters: SEED_CHAPTERS,
      subjects: FIXED_SUBJECTS,
      progress: {},
      today: TODAY,
    })
    expect(report.hasTests).toBe(false)
    expect(report.insights).toEqual([])
    expect(report.lead).toMatchObject({ kind: 'data', tone: 'neutral', title: 'Your record starts with your first paper.', ctaPath: '/papers/new' })
    expect(report.focus.map((action) => action.id)).toEqual(['start:log', 'start:chapters', 'start:target'])
  })

  it('switches the third setup action when a target date exists', () => {
    const report = generateFeedback({
      tests: [],
      profile: profile({ targetDate: '2026-06-01' }),
      chapters: SEED_CHAPTERS,
      subjects: FIXED_SUBJECTS,
      progress: {},
      today: TODAY,
    })
    expect(report.focus.map((action) => action.id)).toEqual(['start:log', 'start:chapters', 'start:second'])
  })
})

describe('generateFeedback trend rules', () => {
  const base = {
    profile: profile(),
    chapters: [],
    subjects: FIXED_SUBJECTS,
    progress: {},
    today: TODAY,
  }

  it('treats the first paper as a baseline, not a trend', () => {
    const report = generateFeedback({ ...base, tests: [physicsPaper('p1', '2026-03-01', 72)] })
    expect(report.insights.some((insight) => insight.id === 'trend:first')).toBe(true)
    expect(report.lead.kind).toBe('trend')
    expect(report.lead.tone).toBe('neutral')
    expect(report.lead.title).toBe('First paper recorded: 72%')
    expect(report.lead.evidence).toBe('Latest: 72% from 72/100 marks.')
  })

  it('flags a drop of 3 points or more against the previous up-to-three average', () => {
    const tests = [
      physicsPaper('p1', '2026-03-01', 62),
      physicsPaper('p2', '2026-03-04', 70),
      physicsPaper('p3', '2026-03-07', 78),
      physicsPaper('p4', '2026-03-10', 55),
    ]
    const report = generateFeedback({ ...base, tests })
    expect(report.lead.kind).toBe('trend')
    expect(report.lead.tone).toBe('attention')
    expect(report.lead.title).toBe('Down 15 points from your recent average')
    expect(report.lead.evidence).toBe('Latest: 55%. Average of the previous 3 papers: 70%.')
    expect(report.focus[0]?.id).toBe('trend:down')
  })

  it('flags an improvement of 3 points or more', () => {
    const tests = [
      physicsPaper('p1', '2026-03-01', 60),
      physicsPaper('p2', '2026-03-04', 64),
      physicsPaper('p3', '2026-03-10', 76),
    ]
    const report = generateFeedback({ ...base, tests })
    expect(report.lead.title).toBe('Up 14 points from your recent average')
    expect(report.lead.tone).toBe('positive')
  })

  it('calls a move within three points steady', () => {
    const tests = [
      physicsPaper('p1', '2026-03-01', 70),
      physicsPaper('p2', '2026-03-10', 72),
    ]
    const report = generateFeedback({ ...base, tests })
    expect(report.lead.title).toBe('Holding steady at 72%')
    expect(report.lead.tone).toBe('neutral')
  })
})

describe('generateFeedback strategy and data notes', () => {
  const base = {
    profile: profile(),
    chapters: [],
    subjects: FIXED_SUBJECTS,
    progress: {},
    today: TODAY,
  }

  it('warns about high attempt rate with low accuracy', () => {
    const paper = makePaper({
      id: 'rush',
      date: '2026-03-10',
      sections: [
        makeSection({
          id: 's',
          subjectId: 'physics',
          maxMarks: 100,
          marksObtained: 50,
          totalQuestions: 20,
          attempted: 19,
          correct: 10,
        }),
      ],
    })
    const report = generateFeedback({ ...base, tests: [paper] })
    const strategy = report.insights.find((insight) => insight.id === 'strategy:accuracy')
    expect(strategy?.priority).toBe(8)
    expect(strategy?.title).toBe('You are attempting 95% of the paper, but accuracy is 53%')
    expect(strategy?.action).toContain('85% accuracy')
    // The trend baseline has lower priority (34) than the strategy warning (8).
    expect(report.lead.kind).toBe('strategy')
  })

  it('nudges a careful but slow attempter to attempt more', () => {
    const paper = makePaper({
      id: 'careful',
      date: '2026-03-10',
      sections: [
        makeSection({
          id: 's',
          subjectId: 'physics',
          maxMarks: 100,
          marksObtained: 62,
          totalQuestions: 20,
          attempted: 12,
          correct: 10,
        }),
      ],
    })
    const report = generateFeedback({ ...base, tests: [paper] })
    const strategy = report.insights.find((insight) => insight.id === 'strategy:coverage')
    expect(strategy?.title).toBe('Accuracy is 83%, but you left 8 questions unattempted')
  })

  it('adds data notes when counts and chapter results are missing', () => {
    const paper = makePaper({
      id: 'marks-only',
      date: '2026-03-10',
      sections: [makeSection({ id: 's', subjectId: 'physics', maxMarks: 30, marksObtained: 22 })],
    })
    const report = generateFeedback({ ...base, tests: [paper] })
    const ids = report.insights.map((insight) => insight.id)
    expect(ids).toContain('data:counts')
    expect(ids).toContain('data:chapters')
    expect(ids).not.toContain('strategy:accuracy')
    expect(report.insights.every((insight, index) => index === 0 || insight.priority >= (report.insights[index - 1]?.priority ?? 0))).toBe(true)
  })

  it('drops revision and pace readings in papers mode', () => {
    const sample = buildSampleData(TODAY)
    const full = generateFeedback({
      tests: sample.papers,
      profile: sample.settings.profile,
      chapters: SEED_CHAPTERS,
      subjects: FIXED_SUBJECTS,
      progress: sample.progress,
      today: TODAY,
      mode: 'full',
    })
    const papersOnly = generateFeedback({
      tests: sample.papers,
      profile: sample.settings.profile,
      chapters: SEED_CHAPTERS,
      subjects: FIXED_SUBJECTS,
      progress: sample.progress,
      today: TODAY,
      mode: 'papers',
    })
    expect(full.insights.some((insight) => insight.kind === 'revision')).toBe(true)
    expect(full.insights.some((insight) => insight.kind === 'pace')).toBe(true)
    expect(papersOnly.insights.some((insight) => insight.kind === 'revision' || insight.kind === 'pace')).toBe(false)
    expect(papersOnly.lead.kind).toBe(full.lead.kind)
  })
})

describe('generateFeedback on the sample record', () => {
  const sample = buildSampleData(TODAY)
  const report = generateFeedback({
    tests: sample.papers,
    profile: sample.settings.profile,
    chapters: SEED_CHAPTERS,
    subjects: FIXED_SUBJECTS,
    progress: sample.progress,
    today: TODAY,
  })

  it('leads with the widest subject gap in the sample record', () => {
    expect(report.hasTests).toBe(true)
    expect(report.lead.kind).toBe('subject')
    expect(report.lead.tone).toBe('attention')
    expect(report.lead.title).toBe('Physics trails Mathematics by 12 points')
    expect(report.lead.evidence).toBe('Physics: 227/340 marks (67%). Mathematics: 102/130 marks (78%).')
    expect(report.lead.ctaPath).toBe('/performance')
  })

  it('orders insights by priority and keeps focus actions unique', () => {
    const priorities = report.insights.map((insight) => insight.priority)
    expect(priorities).toEqual([...priorities].sort((a, b) => a - b))
    expect(report.focus.length).toBe(3)
    expect(new Set(report.focus.map((action) => action.id)).size).toBe(report.focus.length)
    expect(new Set(report.focus.map((action) => action.group)).size).toBe(3)
    for (const action of report.focus) {
      const source = report.insights.find((insight) => insight.actionId === action.id)
      expect(source?.action).toBe(action.text)
      expect(action.evidence).toBeTruthy()
    }
  })

  it('reports subject, mistake and chapter evidence without inventing data', () => {
    expect(report.insights.map((insight) => insight.id)).toEqual([
      'subject:physics',
      'revision:overdue',
      'errors:concept',
      'chapter:phy-11-11',
      'pace:behind',
      'trend:up',
    ])
    expect(report.insights.every((insight) => Boolean(insight.evidence))).toBe(true)
    expect(report.insights.some((insight) => insight.kind === 'errors')).toBe(true)
    expect(report.focus.map((action) => action.group)).toEqual(['repair', 'schedule', 'habits'])
    expect(report.focus[0]?.id).toBe('subject:physics')
  })
})

describe('getProgressSnapshot', () => {
  it('counts only goal subjects for coverage but the whole queue for due work', () => {
    const sample = buildSampleData(TODAY)
    const snapshot = getProgressSnapshot(sample.progress, SEED_CHAPTERS, sample.settings.profile, TODAY)
    expect(snapshot.total).toBe(106)
    expect(snapshot.completed).toBe(18)
    expect(snapshot.coveragePct).toBeCloseTo(18 / 106)
    expect(snapshot.relearn).toBe(7)
    expect(snapshot.revise).toBe(37)
    expect(snapshot.overdue).toBe(5)
    expect(snapshot.dueNow).toBe(6)

    const neetOnly = getProgressSnapshot(sample.progress, SEED_CHAPTERS, { ...sample.settings.profile, goal: 'NEET' }, TODAY)
    expect(neetOnly.total).toBe(79)
    expect(neetOnly.completed).toBe(13)
    expect(neetOnly.coveragePct).toBeCloseTo(13 / 79)
    expect(neetOnly.relearn).toBe(6)
  })
})
