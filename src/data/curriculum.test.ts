import { describe, expect, it } from 'vitest'
import { CURRICULUM_NOTE, FIXED_SUBJECTS, SEED_CHAPTERS } from './curriculum'

describe('curriculum seed', () => {
  it('contains 106 unique CBSE senior secondary chapters', () => {
    expect(SEED_CHAPTERS).toHaveLength(106)
    const ids = new Set(SEED_CHAPTERS.map((chapter) => chapter.id))
    expect(ids.size).toBe(106)
  })

  it('uses stable subject-class chapter ids', () => {
    const prefixes: Record<string, string> = {
      physics: 'phy',
      chemistry: 'chem',
      mathematics: 'math',
      biology: 'bio',
    }
    for (const chapter of SEED_CHAPTERS) {
      expect(chapter.id).toMatch(/^(phy|chem|math|bio)-(11|12)-\d{2}$/)
      expect(chapter.id.startsWith(`${prefixes[chapter.subjectId]}-${chapter.classLevel}-`)).toBe(true)
    }
  })

  it('maps every chapter to a known subject, class and at least one exam', () => {
    const subjectIds = new Set(FIXED_SUBJECTS.map((subject) => subject.id))
    for (const chapter of SEED_CHAPTERS) {
      expect(subjectIds.has(chapter.subjectId)).toBe(true)
      expect([11, 12]).toContain(chapter.classLevel)
      expect(chapter.title.trim().length).toBeGreaterThan(0)
      expect(chapter.unit.trim().length).toBeGreaterThan(0)
      expect(chapter.exams.length).toBeGreaterThan(0)
    }
  })

  it('covers all four subjects in both Class 11 and Class 12', () => {
    for (const subject of FIXED_SUBJECTS) {
      for (const classLevel of [11, 12] as const) {
        const count = SEED_CHAPTERS.filter(
          (chapter) => chapter.subjectId === subject.id && chapter.classLevel === classLevel,
        ).length
        expect(count).toBeGreaterThanOrEqual(9)
      }
    }
  })

  it('tags Biology chapters as Botany, Zoology or both, and leaves other subjects untagged', () => {
    for (const chapter of SEED_CHAPTERS) {
      if (chapter.subjectId === 'biology') {
        expect(chapter.parts?.length).toBeGreaterThan(0)
        for (const part of chapter.parts ?? []) expect(['Botany', 'Zoology']).toContain(part)
      } else {
        expect(chapter.parts).toBeUndefined()
      }
    }
  })

  it('keeps the chapter order unique within each subject and class', () => {
    const keys = SEED_CHAPTERS.map((chapter) => `${chapter.subjectId}-${chapter.classLevel}-${chapter.order}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('publishes a curriculum caveat', () => {
    expect(CURRICULUM_NOTE).toContain('CBSE/NCERT')
  })
})
