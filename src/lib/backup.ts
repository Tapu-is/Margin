import { z } from 'zod'
import { isISODate } from './dates'
import type { AppSettings, Chapter, ChapterProgress, Paper, Profile } from '../types'

export const BACKUP_VERSION = 1

const classLevelSchema = z.union([z.literal(11), z.literal(12)])
const goalSchema = z.enum(['NEET', 'JEE', 'BOTH'])
const coverageSchema = z.enum(['not_started', 'learning', 'completed'])
const retentionSchema = z.enum(['unrated', 'relearn', 'revise', 'solid'])
const retentionSourceSchema = z.enum(['auto', 'manual'])
const mistakeKeySchema = z.enum(['concept', 'silly', 'calculation', 'guess', 'time'])
const paperTypeSchema = z.enum(['Weekly paper', 'Unit test', 'Monthly test', 'School exam', 'Mock exam', 'Other'])
const examTrackSchema = z.enum(['School / CBSE', 'NEET', 'JEE Main', 'JEE Advanced'])
const examKeySchema = z.enum(['cbse', 'neet', 'jee'])
const partSchema = z.enum(['Botany', 'Zoology'])

const mistakeCountsSchema = z.object({
  concept: z.number().int().min(0),
  silly: z.number().int().min(0),
  calculation: z.number().int().min(0),
  guess: z.number().int().min(0),
  time: z.number().int().min(0),
})

const subjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  short: z.string().min(1),
  color: z.string().min(1),
  group: z.enum(['PCM', 'PCB', 'Other']),
  custom: z.boolean().optional(),
})

const chapterSchema = z.object({
  id: z.string().min(1),
  classLevel: classLevelSchema,
  subjectId: z.string().min(1),
  unit: z.string().min(1),
  title: z.string().min(1),
  order: z.number().finite(),
  exams: z.array(examKeySchema),
  parts: z.array(partSchema).optional(),
  custom: z.boolean().optional(),
})

const chapterResultSchema = z.object({
  id: z.string().min(1),
  chapterId: z.string().min(1),
  marksObtained: z.number().finite().min(0),
  maxMarks: z.number().finite().positive(),
  mistake: mistakeKeySchema.optional(),
  note: z.string().optional(),
})

const sectionSchema = z
  .object({
    id: z.string().min(1),
    subjectId: z.string().min(1),
    part: partSchema.optional(),
    maxMarks: z.number().finite().positive(),
    marksObtained: z.number().finite().min(0),
    totalQuestions: z.number().int().min(1).optional(),
    attempted: z.number().int().min(0).optional(),
    correct: z.number().int().min(0).optional(),
    mistakes: mistakeCountsSchema,
    chapterResults: z.array(chapterResultSchema),
  })
  .superRefine((section, ctx) => {
    if (section.marksObtained > section.maxMarks) {
      ctx.addIssue({ code: 'custom', message: 'Marks obtained cannot exceed maximum marks.', path: ['marksObtained'] })
    }
    const hasAnyCount = [section.totalQuestions, section.attempted, section.correct].some((value) => value !== undefined)
    const hasAllCounts = [section.totalQuestions, section.attempted, section.correct].every((value) => value !== undefined)
    if (hasAnyCount && !hasAllCounts) {
      ctx.addIssue({ code: 'custom', message: 'Total, attempted and correct counts must be filled together.', path: ['totalQuestions'] })
      return
    }
    if (hasAllCounts) {
      if ((section.correct ?? 0) > (section.attempted ?? 0)) {
        ctx.addIssue({ code: 'custom', message: 'Correct cannot exceed attempted.', path: ['correct'] })
      }
      if ((section.attempted ?? 0) > (section.totalQuestions ?? 0)) {
        ctx.addIssue({ code: 'custom', message: 'Attempted cannot exceed total questions.', path: ['attempted'] })
      }
    }
    for (const result of section.chapterResults) {
      if (result.marksObtained > result.maxMarks) {
        ctx.addIssue({
          code: 'custom',
          message: 'Chapter marks cannot exceed the chapter maximum.',
          path: ['chapterResults'],
        })
      }
    }
  })

const paperSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().refine(isISODate, 'Date must use YYYY-MM-DD.'),
  classLevel: classLevelSchema,
  paperType: paperTypeSchema,
  track: examTrackSchema,
  durationMin: z.number().finite().positive().optional(),
  sections: z.array(sectionSchema).min(1),
  notes: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
})

const profileSchema = z.object({
  name: z.string(),
  goal: goalSchema,
  activeClass: classLevelSchema,
  targetDate: z.string().refine((value) => value === '' || isISODate(value), 'Target date must be empty or YYYY-MM-DD.'),
  onboarded: z.boolean(),
})

const progressSchema = z.object({
  chapterId: z.string().min(1),
  coverage: coverageSchema,
  coverageAuto: z.boolean().optional(),
  retention: retentionSchema,
  retentionSource: retentionSourceSchema,
  revisionCount: z.number().int().min(0),
  lastStudiedAt: z.string().optional(),
  completedAt: z.string().optional(),
  lastRevisedAt: z.string().optional(),
  nextRevisionAt: z.string().optional(),
  note: z.string().optional(),
})

export const backupSchema = z.object({
  schemaVersion: z.literal(BACKUP_VERSION),
  exportedAt: z.string().min(1),
  profile: profileSchema,
  customSubjects: z.array(subjectSchema),
  focusCompletions: z.record(z.string(), z.array(z.string())),
  progress: z.array(progressSchema),
  papers: z.array(paperSchema),
  customChapters: z.array(chapterSchema),
})

export type BackupData = z.infer<typeof backupSchema>

export interface BackupSnapshot {
  settings: AppSettings
  papers: Paper[]
  progress: Record<string, ChapterProgress>
  customChapters: Chapter[]
  exportedAt?: string
}

export function createBackup(snapshot: BackupSnapshot): BackupData {
  return {
    schemaVersion: BACKUP_VERSION,
    exportedAt: snapshot.exportedAt ?? new Date().toISOString(),
    profile: snapshot.settings.profile,
    customSubjects: snapshot.settings.customSubjects,
    focusCompletions: snapshot.settings.focusCompletions,
    progress: Object.values(snapshot.progress),
    papers: snapshot.papers,
    customChapters: snapshot.customChapters,
  }
}

export type ParseBackupResult =
  | { ok: true; data: BackupData }
  | { ok: false; error: string }

export function parseBackupText(text: string): ParseBackupResult {
  if (text.length > 6_000_000) {
    return { ok: false, error: 'That file is larger than 6 MB. Check that you selected a Margin backup.' }
  }
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    return { ok: false, error: 'That file is not valid JSON. Export a fresh backup and try again.' }
  }
  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const where = first?.path?.length ? `${first.path.join('.')}: ` : ''
    return {
      ok: false,
      error: `This backup could not be read. ${where}${first?.message ?? 'The format does not match a Margin backup.'}`,
    }
  }
  return { ok: true, data: parsed.data }
}

export function backupSummary(data: BackupData): {
  papers: number
  chapters: number
  customChapters: number
  customSubjects: number
  exportedAt: string
} {
  return {
    papers: data.papers.length,
    chapters: data.progress.length,
    customChapters: data.customChapters.length,
    customSubjects: data.customSubjects.length,
    exportedAt: data.exportedAt,
  }
}

export function backupFilename(today: string): string {
  return `margin-backup-${today}.json`
}

export type { Profile }
