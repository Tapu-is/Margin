import { describe, expect, it } from 'vitest'
import { FIXED_SUBJECTS, SEED_CHAPTERS } from '../data/curriculum'
import { buildSampleData } from '../data/sample'
import { makePaper, makeSection } from '../test/fixtures'
import { DEFAULT_SETTINGS, type AppSettings } from '../types'
import { BACKUP_VERSION, backupFilename, backupSummary, createBackup, parseBackupText, type BackupData } from './backup'

const TODAY = '2026-03-15'

function minimalBackup(overrides: Partial<BackupData> = {}): BackupData {
  const sample = buildSampleData(TODAY)
  return {
    schemaVersion: BACKUP_VERSION,
    exportedAt: '2026-03-15T10:00:00.000Z',
    profile: sample.settings.profile,
    customSubjects: [],
    focusCompletions: {},
    progress: Object.values(sample.progress),
    papers: sample.papers,
    customChapters: [],
    ...overrides,
  }
}

describe('createBackup and parseBackupText', () => {
  it('round-trips the sample record and keeps manual ratings', () => {
    const sample = buildSampleData(TODAY)
    const backup = createBackup({
      settings: sample.settings,
      papers: sample.papers,
      progress: sample.progress,
      customChapters: sample.customChapters,
      exportedAt: '2026-03-15T10:00:00.000Z',
    })
    expect(backup.schemaVersion).toBe(1)
    expect(backup.exportedAt).toBe('2026-03-15T10:00:00.000Z')
    expect(backup.progress).toHaveLength(SEED_CHAPTERS.length)
    const parsed = parseBackupText(JSON.stringify(backup))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.data.papers).toHaveLength(8)
    expect(parsed.data.customSubjects).toEqual([])
    expect(parsed.data.progress.find((entry) => entry.chapterId === 'bio-11-08')).toMatchObject({
      retention: 'solid',
      retentionSource: 'manual',
    })
  })

  it('defaults exportedAt when the snapshot does not provide one', () => {
    const backup = createBackup({
      settings: DEFAULT_SETTINGS,
      papers: [],
      progress: {},
      customChapters: [],
    })
    expect(Number.isNaN(new Date(backup.exportedAt).getTime())).toBe(false)
  })

  it('summarises a backup for the import confirmation', () => {
    const data = minimalBackup({
      customSubjects: [{ id: 'subject-cs', name: 'Computer Science', short: 'Comp', color: '#C7A6FF', group: 'Other', custom: true }],
      customChapters: [
        { id: 'chapter-cs-1', classLevel: 12, subjectId: 'subject-cs', unit: 'Extra', title: 'Python basics', order: 1000, exams: ['cbse'], custom: true },
      ],
    })
    expect(backupSummary(data)).toEqual({
      papers: 8,
      chapters: 106,
      customChapters: 1,
      customSubjects: 1,
      exportedAt: '2026-03-15T10:00:00.000Z',
    })
    expect(backupFilename(TODAY)).toBe('margin-backup-2026-03-15.json')
  })

  it('rejects invalid JSON, oversized files and unknown schema versions', () => {
    expect(parseBackupText('not json')).toEqual({
      ok: false,
      error: 'That file is not valid JSON. Export a fresh backup and try again.',
    })
    const oversized = parseBackupText('x'.repeat(6_000_001))
    expect(oversized.ok).toBe(false)
    if (!oversized.ok) expect(oversized.error).toContain('larger than 6 MB')

    const wrongVersion = parseBackupText(JSON.stringify({ ...minimalBackup(), schemaVersion: 2 }))
    expect(wrongVersion.ok).toBe(false)
    if (!wrongVersion.ok) expect(wrongVersion.error).toContain('schemaVersion')
  })

  it('rejects a section whose marks exceed its maximum', () => {
    const badPaper = makePaper({
      id: 'bad',
      date: '2026-03-10',
      sections: [makeSection({ id: 's', subjectId: 'physics', maxMarks: 30, marksObtained: 31 })],
    })
    const result = parseBackupText(JSON.stringify(minimalBackup({ papers: [badPaper] })))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('Marks obtained cannot exceed maximum marks.')
  })

  it('rejects partially filled question counts and impossible correct counts', () => {
    const partial = makePaper({
      id: 'partial',
      date: '2026-03-10',
      sections: [makeSection({ id: 's', subjectId: 'physics', maxMarks: 30, marksObtained: 20, totalQuestions: 10, attempted: 8 })],
    })
    const partialResult = parseBackupText(JSON.stringify(minimalBackup({ papers: [partial] })))
    expect(partialResult.ok).toBe(false)
    if (!partialResult.ok) expect(partialResult.error).toContain('must be filled together')

    const tooManyCorrect = makePaper({
      id: 'impossible',
      date: '2026-03-10',
      sections: [
        makeSection({
          id: 's',
          subjectId: 'physics',
          maxMarks: 30,
          marksObtained: 20,
          totalQuestions: 10,
          attempted: 8,
          correct: 9,
        }),
      ],
    })
    const correctResult = parseBackupText(JSON.stringify(minimalBackup({ papers: [tooManyCorrect] })))
    expect(correctResult.ok).toBe(false)
    if (!correctResult.ok) expect(correctResult.error).toContain('Correct cannot exceed attempted.')
  })

  it('rejects a chapter result that scores above its chapter maximum', () => {
    const bad = makePaper({
      id: 'bad-chapter',
      date: '2026-03-10',
      sections: [
        makeSection({
          id: 's',
          subjectId: 'chemistry',
          maxMarks: 30,
          marksObtained: 20,
          chapterResults: [{ id: 'r', chapterId: 'chem-11-06', marksObtained: 9, maxMarks: 8 }],
        }),
      ],
    })
    const result = parseBackupText(JSON.stringify(minimalBackup({ papers: [bad] })))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('Chapter marks cannot exceed the chapter maximum.')
  })

  it('accepts a hand-trimmed backup without optional fields', () => {
    const settings: AppSettings = { ...DEFAULT_SETTINGS, profile: { name: '', goal: 'JEE', activeClass: 11, targetDate: '', onboarded: true } }
    const data = createBackup({ settings, papers: [], progress: {}, customChapters: [] })
    expect(FIXED_SUBJECTS).toHaveLength(4)
    const parsed = parseBackupText(JSON.stringify(data))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.profile.goal).toBe('JEE')
      expect(parsed.data.papers).toEqual([])
    }
  })
})
