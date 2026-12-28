export type ClassLevel = 11 | 12
export const CLASS_LEVELS: ClassLevel[] = [11, 12]

export type Goal = 'NEET' | 'JEE' | 'BOTH'

export type ExamKey = 'cbse' | 'neet' | 'jee'

export type ExamTrack = 'School / CBSE' | 'NEET' | 'JEE Main' | 'JEE Advanced'
export const EXAM_TRACKS: ExamTrack[] = ['School / CBSE', 'NEET', 'JEE Main', 'JEE Advanced']

export type PaperType =
  | 'Weekly paper'
  | 'Unit test'
  | 'Monthly test'
  | 'School exam'
  | 'Mock exam'
  | 'Other'
export const PAPER_TYPES: PaperType[] = [
  'Weekly paper',
  'Unit test',
  'Monthly test',
  'School exam',
  'Mock exam',
  'Other',
]

export type Coverage = 'not_started' | 'learning' | 'completed'
export type Retention = 'unrated' | 'relearn' | 'revise' | 'solid'
export type RetentionSource = 'auto' | 'manual'
export type BioPart = 'Botany' | 'Zoology'
export const BIO_PARTS: BioPart[] = ['Botany', 'Zoology']

export type MistakeKey = 'concept' | 'silly' | 'calculation' | 'guess' | 'time'
export const MISTAKE_KEYS: MistakeKey[] = ['concept', 'silly', 'calculation', 'guess', 'time']
export const MISTAKE_LABELS: Record<MistakeKey, string> = {
  concept: 'Concept gap',
  silly: 'Silly mistake',
  calculation: 'Calculation slip',
  guess: 'Guesswork',
  time: 'Ran out of time',
}
export const MISTAKE_SHORT: Record<MistakeKey, string> = {
  concept: 'Concept',
  silly: 'Silly',
  calculation: 'Calculation',
  guess: 'Guess',
  time: 'Time',
}

export interface Profile {
  name: string
  goal: Goal
  activeClass: ClassLevel
  targetDate: string
  onboarded: boolean
}

export interface Subject {
  id: string
  name: string
  short: string
  color: string
  group: 'PCM' | 'PCB' | 'Other'
  custom?: boolean
}

export interface Chapter {
  id: string
  classLevel: ClassLevel
  subjectId: string
  unit: string
  title: string
  order: number
  exams: ExamKey[]
  parts?: BioPart[]
  custom?: boolean
}

export type MistakeCounts = Record<MistakeKey, number>

export interface ChapterResult {
  id: string
  chapterId: string
  marksObtained: number
  maxMarks: number
  mistake?: MistakeKey
  note?: string
}

export interface PaperSection {
  id: string
  subjectId: string
  part?: BioPart
  maxMarks: number
  marksObtained: number
  totalQuestions?: number
  attempted?: number
  correct?: number
  mistakes: MistakeCounts
  chapterResults: ChapterResult[]
}

export interface Paper {
  id: string
  title: string
  date: string
  classLevel: ClassLevel
  paperType: PaperType
  track: ExamTrack
  durationMin?: number
  sections: PaperSection[]
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface ChapterProgress {
  chapterId: string
  coverage: Coverage
  /** True when coverage was moved to "learning" only because a paper referenced the chapter. */
  coverageAuto: boolean
  retention: Retention
  retentionSource: RetentionSource
  revisionCount: number
  lastStudiedAt?: string
  completedAt?: string
  lastRevisedAt?: string
  nextRevisionAt?: string
  note?: string
}

export interface AppSettings {
  id: 'app'
  profile: Profile
  customSubjects: Subject[]
  /** Action ids completed, keyed by the ISO date of the week's Monday. */
  focusCompletions: Record<string, string[]>
  sampleData: boolean
  lastBackupAt?: string
}

export const DEFAULT_PROFILE: Profile = {
  name: '',
  goal: 'BOTH',
  activeClass: 12,
  targetDate: '',
  onboarded: false,
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  profile: DEFAULT_PROFILE,
  customSubjects: [],
  focusCompletions: {},
  sampleData: false,
}
