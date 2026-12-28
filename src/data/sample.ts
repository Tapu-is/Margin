import type {
  AppSettings,
  BioPart,
  Chapter,
  ChapterProgress,
  ChapterResult,
  MistakeCounts,
  Paper,
  PaperSection,
  PaperType,
  ExamTrack,
  MistakeKey,
  Subject,
} from '../types'
import { SEED_CHAPTERS } from './curriculum'
import { addDays, todayISO } from '../lib/dates'
import { emptyMistakes } from '../lib/metrics'
import {
  applyCoverageChange,
  applyManualRetention,
  applyTestAutoRetention,
  defaultProgress,
} from '../lib/progress'

function mistakes(partial: Partial<MistakeCounts>): MistakeCounts {
  return { ...emptyMistakes(), ...partial }
}

interface SectionInput {
  id: string
  subjectId: string
  part?: BioPart
  maxMarks: number
  marksObtained: number
  totalQuestions?: number
  attempted?: number
  correct?: number
  mistakes?: Partial<MistakeCounts>
  chapters?: Array<{
    chapterId: string
    marksObtained: number
    maxMarks: number
    mistake?: MistakeKey
  }>
}

function section(input: SectionInput): PaperSection {
  const chapterResults: ChapterResult[] = (input.chapters ?? []).map((entry, index) => ({
    id: `${input.id}-c${index + 1}`,
    chapterId: entry.chapterId,
    marksObtained: entry.marksObtained,
    maxMarks: entry.maxMarks,
    ...(entry.mistake ? { mistake: entry.mistake } : {}),
  }))
  return {
    id: input.id,
    subjectId: input.subjectId,
    ...(input.part ? { part: input.part } : {}),
    maxMarks: input.maxMarks,
    marksObtained: input.marksObtained,
    ...(input.totalQuestions !== undefined ? { totalQuestions: input.totalQuestions } : {}),
    ...(input.attempted !== undefined ? { attempted: input.attempted } : {}),
    ...(input.correct !== undefined ? { correct: input.correct } : {}),
    mistakes: mistakes(input.mistakes ?? {}),
    chapterResults,
  }
}

interface PaperInput {
  n: number
  title: string
  daysAgo: number
  classLevel: 11 | 12
  paperType: PaperType
  track: ExamTrack
  durationMin?: number
  sections: PaperSection[]
  notes?: string
}

function paper(input: PaperInput, today: string): Paper {
  const date = addDays(today, -input.daysAgo)
  const stamp = `${date}T09:00:00.000Z`
  return {
    id: `sample-paper-${String(input.n).padStart(2, '0')}`,
    title: input.title,
    date,
    classLevel: input.classLevel,
    paperType: input.paperType,
    track: input.track,
    ...(input.durationMin ? { durationMin: input.durationMin } : {}),
    sections: input.sections,
    ...(input.notes ? { notes: input.notes } : {}),
    createdAt: stamp,
    updatedAt: stamp,
  }
}

const COMPLETED_CHAPTERS: Array<{ chapterId: string; daysAgo: number; manualSolid?: boolean }> = [
  { chapterId: 'bio-11-01', daysAgo: 1 },
  { chapterId: 'bio-11-02', daysAgo: 4 },
  { chapterId: 'chem-11-03', daysAgo: 9 },
  { chapterId: 'chem-11-04', daysAgo: 6 },
  { chapterId: 'math-11-03', daysAgo: 8 },
  { chapterId: 'phy-11-07', daysAgo: 7 },
  { chapterId: 'phy-11-09', daysAgo: 3 },
  { chapterId: 'chem-11-05', daysAgo: 2 },
  { chapterId: 'math-11-05', daysAgo: 1 },
  { chapterId: 'bio-12-03', daysAgo: 1 },
  { chapterId: 'phy-12-04', daysAgo: 0 },
  { chapterId: 'math-11-04', daysAgo: 0 },
  { chapterId: 'phy-11-08', daysAgo: 0 },
  { chapterId: 'bio-12-05', daysAgo: 0 },
  { chapterId: 'math-11-06', daysAgo: 0 },
  { chapterId: 'chem-11-07', daysAgo: 2 },
  { chapterId: 'bio-11-08', daysAgo: 0, manualSolid: true },
  { chapterId: 'math-11-01', daysAgo: 0, manualSolid: true },
]

export interface SampleData {
  settings: AppSettings
  papers: Paper[]
  progress: Record<string, ChapterProgress>
  customChapters: Chapter[]
}

/**
 * A realistic eight-paper record with a target 90 days away.
 * Dates are relative to today so the sample never goes stale.
 */
export function buildSampleData(today: string = todayISO()): SampleData {
  const tests: Paper[] = [
    paper(
      {
        n: 1,
        title: 'Weekly paper 1: Units and Motion',
        daysAgo: 48,
        classLevel: 11,
        paperType: 'Weekly paper',
        track: 'School / CBSE',
        durationMin: 45,
        sections: [
          section({
            id: 'sample-p01-s1',
            subjectId: 'physics',
            maxMarks: 30,
            marksObtained: 24,
            totalQuestions: 10,
            attempted: 9,
            correct: 8,
            mistakes: { silly: 1 },
            chapters: [
              { chapterId: 'phy-11-01', marksObtained: 12, maxMarks: 14 },
              { chapterId: 'phy-11-02', marksObtained: 8, maxMarks: 10 },
              { chapterId: 'phy-11-03', marksObtained: 4, maxMarks: 6 },
            ],
          }),
        ],
      },
      today,
    ),
    paper(
      {
        n: 2,
        title: 'Weekly paper 2: Atomic Structure',
        daysAgo: 41,
        classLevel: 11,
        paperType: 'Weekly paper',
        track: 'School / CBSE',
        durationMin: 40,
        sections: [
          section({
            id: 'sample-p02-s1',
            subjectId: 'chemistry',
            maxMarks: 30,
            marksObtained: 21,
            totalQuestions: 10,
            attempted: 10,
            correct: 7,
            mistakes: { concept: 2, silly: 1 },
            chapters: [
              { chapterId: 'chem-11-01', marksObtained: 11, maxMarks: 15 },
              { chapterId: 'chem-11-02', marksObtained: 10, maxMarks: 15, mistake: 'concept' },
            ],
          }),
        ],
      },
      today,
    ),
    paper(
      {
        n: 3,
        title: 'Weekly paper 3: Sets and Functions',
        daysAgo: 34,
        classLevel: 11,
        paperType: 'Weekly paper',
        track: 'School / CBSE',
        durationMin: 40,
        sections: [
          section({
            id: 'sample-p03-s1',
            subjectId: 'mathematics',
            maxMarks: 30,
            marksObtained: 26,
            totalQuestions: 10,
            attempted: 10,
            correct: 9,
            mistakes: { silly: 1 },
            chapters: [
              { chapterId: 'math-11-01', marksObtained: 14, maxMarks: 15 },
              { chapterId: 'math-11-02', marksObtained: 12, maxMarks: 15 },
            ],
          }),
        ],
      },
      today,
    ),
    paper(
      {
        n: 4,
        title: 'Weekly paper 4: Cell and Biomolecules',
        daysAgo: 27,
        classLevel: 11,
        paperType: 'Weekly paper',
        track: 'School / CBSE',
        durationMin: 35,
        sections: [
          section({
            id: 'sample-p04-s1',
            subjectId: 'biology',
            maxMarks: 30,
            marksObtained: 27,
            totalQuestions: 10,
            attempted: 10,
            correct: 9,
            mistakes: { silly: 1 },
            chapters: [
              { chapterId: 'bio-11-08', marksObtained: 15, maxMarks: 16 },
              { chapterId: 'bio-11-09', marksObtained: 12, maxMarks: 14 },
            ],
          }),
        ],
      },
      today,
    ),
    paper(
      {
        n: 5,
        title: 'Unit test: Laws of Motion and Energy',
        daysAgo: 20,
        classLevel: 11,
        paperType: 'Unit test',
        track: 'School / CBSE',
        durationMin: 45,
        sections: [
          section({
            id: 'sample-p05-s1',
            subjectId: 'physics',
            maxMarks: 30,
            marksObtained: 19,
            totalQuestions: 10,
            attempted: 9,
            correct: 6,
            mistakes: { concept: 2, calculation: 1 },
            chapters: [
              { chapterId: 'phy-11-04', marksObtained: 10, maxMarks: 15, mistake: 'concept' },
              { chapterId: 'phy-11-05', marksObtained: 9, maxMarks: 15, mistake: 'calculation' },
            ],
          }),
        ],
      },
      today,
    ),
    paper(
      {
        n: 6,
        title: 'NEET full mock 1',
        daysAgo: 13,
        classLevel: 12,
        paperType: 'Mock exam',
        track: 'NEET',
        durationMin: 200,
        sections: [
          section({
            id: 'sample-p06-s1',
            subjectId: 'physics',
            maxMarks: 180,
            marksObtained: 122,
            totalQuestions: 45,
            attempted: 40,
            correct: 27,
            mistakes: { concept: 5, silly: 3, calculation: 3, guess: 1, time: 1 },
            chapters: [
              { chapterId: 'phy-11-06', marksObtained: 4, maxMarks: 10, mistake: 'concept' },
              { chapterId: 'phy-11-11', marksObtained: 3, maxMarks: 10, mistake: 'concept' },
              { chapterId: 'phy-12-03', marksObtained: 8, maxMarks: 10 },
            ],
          }),
          section({
            id: 'sample-p06-s2',
            subjectId: 'chemistry',
            maxMarks: 180,
            marksObtained: 140,
            totalQuestions: 45,
            attempted: 42,
            correct: 32,
            mistakes: { concept: 4, silly: 3, calculation: 2, time: 1 },
            chapters: [
              { chapterId: 'chem-11-06', marksObtained: 5, maxMarks: 10, mistake: 'concept' },
              { chapterId: 'chem-12-03', marksObtained: 6, maxMarks: 10, mistake: 'silly' },
              { chapterId: 'chem-12-01', marksObtained: 8, maxMarks: 10 },
            ],
          }),
          section({
            id: 'sample-p06-s3',
            subjectId: 'biology',
            part: 'Botany',
            maxMarks: 180,
            marksObtained: 128,
            totalQuestions: 45,
            attempted: 41,
            correct: 33,
            mistakes: { concept: 3, silly: 3, guess: 1 },
            chapters: [
              { chapterId: 'bio-11-10', marksObtained: 5, maxMarks: 10, mistake: 'concept' },
              { chapterId: 'bio-12-01', marksObtained: 8, maxMarks: 10 },
              { chapterId: 'bio-12-04', marksObtained: 9, maxMarks: 10 },
            ],
          }),
          section({
            id: 'sample-p06-s4',
            subjectId: 'biology',
            part: 'Zoology',
            maxMarks: 180,
            marksObtained: 132,
            totalQuestions: 45,
            attempted: 41,
            correct: 34,
            mistakes: { concept: 3, silly: 2, time: 1 },
            chapters: [
              { chapterId: 'bio-11-15', marksObtained: 5, maxMarks: 10, mistake: 'concept' },
              { chapterId: 'bio-12-02', marksObtained: 8, maxMarks: 10 },
              { chapterId: 'bio-12-07', marksObtained: 7, maxMarks: 10 },
            ],
          }),
        ],
        notes: 'First full-length mock. Felt short of time in Physics and Zoology.',
      },
      today,
    ),
    paper(
      {
        n: 7,
        title: 'Weekly paper 5: Equilibrium retest',
        daysAgo: 8,
        classLevel: 11,
        paperType: 'Weekly paper',
        track: 'School / CBSE',
        durationMin: 35,
        sections: [
          section({
            id: 'sample-p07-s1',
            subjectId: 'chemistry',
            maxMarks: 25,
            marksObtained: 14,
            totalQuestions: 10,
            attempted: 10,
            correct: 6,
            mistakes: { concept: 3, silly: 1 },
            chapters: [{ chapterId: 'chem-11-06', marksObtained: 14, maxMarks: 25, mistake: 'concept' }],
          }),
        ],
      },
      today,
    ),
    paper(
      {
        n: 8,
        title: 'JEE Main full mock 1',
        daysAgo: 2,
        classLevel: 12,
        paperType: 'Mock exam',
        track: 'JEE Main',
        durationMin: 180,
        sections: [
          section({
            id: 'sample-p08-s1',
            subjectId: 'physics',
            maxMarks: 100,
            marksObtained: 62,
            totalQuestions: 25,
            attempted: 22,
            correct: 14,
            mistakes: { concept: 4, silly: 2, calculation: 2, guess: 1 },
            chapters: [
              { chapterId: 'phy-11-11', marksObtained: 2, maxMarks: 8, mistake: 'concept' },
              { chapterId: 'phy-12-02', marksObtained: 5, maxMarks: 8, mistake: 'calculation' },
              { chapterId: 'phy-12-10', marksObtained: 4, maxMarks: 6, mistake: 'silly' },
            ],
          }),
          section({
            id: 'sample-p08-s2',
            subjectId: 'chemistry',
            maxMarks: 100,
            marksObtained: 67,
            totalQuestions: 25,
            attempted: 22,
            correct: 15,
            mistakes: { concept: 3, silly: 2, calculation: 1, guess: 1 },
            chapters: [
              { chapterId: 'chem-11-06', marksObtained: 4, maxMarks: 8, mistake: 'concept' },
              { chapterId: 'chem-12-05', marksObtained: 4, maxMarks: 8, mistake: 'concept' },
              { chapterId: 'chem-12-07', marksObtained: 5, maxMarks: 6 },
            ],
          }),
          section({
            id: 'sample-p08-s3',
            subjectId: 'mathematics',
            maxMarks: 100,
            marksObtained: 76,
            totalQuestions: 25,
            attempted: 22,
            correct: 18,
            mistakes: { silly: 2, calculation: 1, time: 1 },
            chapters: [
              { chapterId: 'math-11-10', marksObtained: 3, maxMarks: 8, mistake: 'concept' },
              { chapterId: 'math-12-07', marksObtained: 6, maxMarks: 8, mistake: 'silly' },
              { chapterId: 'math-12-13', marksObtained: 5, maxMarks: 6 },
            ],
          }),
        ],
        notes: 'Chemistry section felt better, but Equilibrium and coordination compounds are still shaky.',
      },
      today,
    ),
  ]

  let progress: Record<string, ChapterProgress> = {}
  for (const chapter of SEED_CHAPTERS) {
    progress[chapter.id] = defaultProgress(chapter.id)
  }

  // Completed chapters are seeded first so the automatic pass keeps their dates.
  for (const entry of COMPLETED_CHAPTERS) {
    const existing = progress[entry.chapterId]
    if (!existing) continue
    const completedOn = addDays(today, -entry.daysAgo)
    let next = applyCoverageChange(existing, 'completed', completedOn)
    if (entry.manualSolid) next = applyManualRetention(next, 'solid', completedOn)
    progress[entry.chapterId] = next
  }

  const subjects: Subject[] = [
    { id: 'physics', name: 'Physics', short: 'Phy', color: '#7AA7FF', group: 'PCM' },
    { id: 'chemistry', name: 'Chemistry', short: 'Chem', color: '#F2A65A', group: 'PCM' },
    { id: 'mathematics', name: 'Mathematics', short: 'Math', color: '#62C9A8', group: 'PCM' },
    { id: 'biology', name: 'Biology', short: 'Bio', color: '#F08CA6', group: 'PCB' },
  ]
  progress = applyTestAutoRetention(progress, tests, SEED_CHAPTERS, subjects, today)

  const settings: AppSettings = {
    id: 'app',
    profile: {
      name: '',
      goal: 'BOTH',
      activeClass: 12,
      targetDate: addDays(today, 90),
      onboarded: true,
    },
    customSubjects: [],
    focusCompletions: {},
    sampleData: true,
  }

  return { settings, papers: tests, progress, customChapters: [] }
}
