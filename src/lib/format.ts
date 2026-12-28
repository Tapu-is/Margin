import type { ClassLevel, Goal, MistakeKey, Retention, Subject } from '../types'

export const GOAL_LABELS: Record<Goal, string> = {
  NEET: 'NEET',
  JEE: 'JEE',
  BOTH: 'NEET + JEE',
}

export const GOAL_DESCRIPTIONS: Record<Goal, string> = {
  NEET: 'Physics, Chemistry and Biology',
  JEE: 'Physics, Chemistry and Mathematics',
  BOTH: 'Physics, Chemistry, Mathematics and Biology',
}

export const RETENTION_LABELS: Record<Retention, string> = {
  unrated: 'Not rated',
  relearn: 'Re-learn',
  revise: 'Needs revision',
  solid: 'Solid',
}

export const MISTAKE_COLORS: Record<MistakeKey, string> = {
  concept: '#FF7A7A',
  silly: '#F4D35E',
  calculation: '#7AA7FF',
  guess: '#F08CA6',
  time: '#F2A65A',
}

export const GOAL_EXAM_KEYS: Record<Goal, string[]> = {
  NEET: ['physics', 'chemistry', 'biology'],
  JEE: ['physics', 'chemistry', 'mathematics'],
  BOTH: ['physics', 'chemistry', 'mathematics', 'biology'],
}

export function goalRelevantSubjectIds(goal: Goal): string[] {
  return GOAL_EXAM_KEYS[goal]
}

export function formatPct(pct: number, digits = 0): string {
  const value = Math.max(0, Math.min(1, pct)) * 100
  return `${value.toFixed(digits)}%`
}

export function formatDelta(points: number): string {
  const rounded = Math.round(points * 10) / 10
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  return `${sign}${Math.abs(rounded).toFixed(Number.isInteger(rounded) ? 0 : 1)} pts`
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const value = Number.parseInt(full, 16)
  if (Number.isNaN(value)) return `rgba(122, 167, 255, ${alpha})`
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Compact marks display: whole numbers stay plain, decimals keep up to two places. */
export function formatMarks(value: number): string {
  if (!Number.isFinite(value)) return '0'
  if (Number.isInteger(value)) return String(value)
  return String(Math.round(value * 100) / 100)
}

/** Seconds as "48s" or "1m 40s". */
export function formatSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  if (total < 60) return `${total}s`
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}m ${String(rest).padStart(2, '0')}s`
}

export function classLabel(classLevel: ClassLevel): string {
  return `Class ${classLevel}`
}

export function greetingForHour(hour: number): string {
  if (hour < 5) return 'Still up'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  if (hour < 21) return 'Good evening'
  return 'Late-night check-in'
}

export function subjectDisplayName(subject: Subject | undefined, subjectId: string): string {
  return subject?.name ?? subjectId
}

export function scoreTone(pct: number): 'solid' | 'revise' | 'relearn' {
  if (pct >= 0.75) return 'solid'
  if (pct >= 0.5) return 'revise'
  return 'relearn'
}
