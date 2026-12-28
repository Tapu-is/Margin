import { describe, expect, it } from 'vitest'
import { addDays } from '../lib/dates'
import { createBackup, parseBackupText } from '../lib/backup'
import { getOrderedTests, getTestStats } from '../lib/metrics'
import { REVISION_INTERVALS } from '../lib/progress'
import { SEED_CHAPTERS } from './curriculum'
import { buildSampleData } from './sample'

const TODAY = '2026-03-15'
const sample = buildSampleData(TODAY)
const seedIds = new Set(SEED_CHAPTERS.map((chapter) => chapter.id))

describe('buildSampleData', () => {
  it('builds eight dated papers and a profile with a target ninety days out', () => {
    expect(sample.papers).toHaveLength(8)
    expect(new Set(sample.papers.map((paper) => paper.id)).size).toBe(8)
    expect(sample.settings.sampleData).toBe(true)
    expect(sample.settings.profile).toMatchObject({
      name: '',
      goal: 'BOTH',
      activeClass: 12,
      targetDate: addDays(TODAY, 90),
      onboarded: true,
    })
    expect(sample.customChapters).toEqual([])
    expect(sample.settings.customSubjects).toEqual([])
  })

  it('dates papers relative to the supplied day', () => {
    const ordered = getOrderedTests(sample.papers)
    expect(ordered[0]?.date).toBe(addDays(TODAY, -48))
    expect(ordered[7]?.date).toBe(addDays(TODAY, -2))
    expect(ordered.map((paper) => paper.paperType)).toEqual([
      'Weekly paper',
      'Weekly paper',
      'Weekly paper',
      'Weekly paper',
      'Unit test',
      'Mock exam',
      'Weekly paper',
      'Mock exam',
    ])
  })

  it('only references real seed chapters with valid chapter scores', () => {
    for (const paper of sample.papers) {
      let total = 0
      for (const section of paper.sections) {
        expect(section.marksObtained).toBeGreaterThanOrEqual(0)
        expect(section.marksObtained).toBeLessThanOrEqual(section.maxMarks)
        total += section.marksObtained
        const prefix =
          section.subjectId === 'physics'
            ? 'phy'
            : section.subjectId === 'chemistry'
              ? 'chem'
              : section.subjectId === 'mathematics'
                ? 'math'
                : 'bio'
        for (const result of section.chapterResults) {
          expect(seedIds.has(result.chapterId)).toBe(true)
          expect(result.chapterId.startsWith(`${prefix}-`)).toBe(true)
          expect(result.marksObtained).toBeGreaterThanOrEqual(0)
          expect(result.marksObtained).toBeLessThanOrEqual(result.maxMarks)
        }
      }
      expect(getTestStats(paper).totalMarks).toBe(total)
    }
  })

  it('schedules every seed chapter and keeps two manual solid overrides', () => {
    expect(Object.keys(sample.progress)).toHaveLength(106)
    for (const chapter of SEED_CHAPTERS) {
      expect(sample.progress[chapter.id]?.chapterId).toBe(chapter.id)
    }
    const manual = Object.values(sample.progress).filter((entry) => entry.retentionSource === 'manual')
    expect(manual.map((entry) => entry.chapterId).sort()).toEqual(['bio-11-08', 'math-11-01'])
    for (const entry of manual) {
      expect(entry.retention).toBe('solid')
      expect(entry.nextRevisionAt).toBeUndefined()
    }
  })

  it('automatically flags the weak chapters for re-learning', () => {
    const relearn = Object.values(sample.progress)
      .filter((entry) => entry.retention === 'relearn' && entry.retentionSource === 'auto')
      .map((entry) => entry.chapterId)
      .sort()
    expect(relearn).toEqual([
      'bio-11-10',
      'bio-11-15',
      'chem-11-06',
      'chem-12-05',
      'math-11-10',
      'phy-11-06',
      'phy-11-11',
    ])
    expect(sample.progress['chem-11-06']).toMatchObject({
      coverage: 'learning',
      coverageAuto: true,
      retention: 'relearn',
      nextRevisionAt: addDays(TODAY, 1),
    })
    expect(sample.progress['phy-11-07']).toMatchObject({ coverage: 'completed', retention: 'revise', retentionSource: 'auto' })
  })

  it('produces a valid backup that parses cleanly', () => {
    const backup = createBackup({
      settings: sample.settings,
      papers: sample.papers,
      progress: sample.progress,
      customChapters: sample.customChapters,
      exportedAt: '2026-03-15T10:00:00.000Z',
    })
    const parsed = parseBackupText(JSON.stringify(backup))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.papers).toHaveLength(8)
      expect(parsed.data.progress).toHaveLength(106)
    }
  })

  it('uses the growing 3/7/14/30/60 revision spacing', () => {
    expect([...REVISION_INTERVALS]).toEqual([3, 7, 14, 30, 60])
  })
})
